import { BadRequestException } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import { isIP } from 'net';

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  '169.254.169.254',
  '0.0.0.0',
  '::',
  '::1',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 0 || b === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 88 && parts[2] === 99) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && parts[2] === 100) return true;
  if (a === 203 && b === 0 && parts[2] === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('fe80:')) return true;
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (isIP(mapped) === 4) return isPrivateOrReservedIpv4(mapped);
  }

  // Webhook targets must use globally routable unicast IPv6. This blocks
  // unique-local, link-local, transition/tunnel, and documentation ranges.
  if (!lower.startsWith('2') && !lower.startsWith('3')) return true;
  const first = Number.parseInt(lower.split(':', 1)[0], 16);
  if (!Number.isFinite(first) || first < 0x2000 || first > 0x3fff) return true;
  const segments = lower.split(':');
  const second = Number.parseInt(segments[1] || '0', 16);
  if (first === 0x2001 && second <= 0x01ff) return true;
  if (first === 0x2001 && second === 0x0db8) return true;
  if (first === 0x2002 || first === 0x3fff) return true;
  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const clean = String(ip || '').replace(/^\[|\]$/g, '').trim();
  const ver = isIP(clean);
  if (ver === 4) return isPrivateOrReservedIpv4(clean);
  if (ver === 6) return isPrivateOrReservedIpv6(clean);
  return true;
}

export function validateWebhookUrl(
  rawUrl: string,
  options: { requireHttps?: boolean } | boolean = {},
): string {
  const requireHttps =
    typeof options === 'boolean'
      ? options
      : (options?.requireHttps ?? process.env.NODE_ENV === 'production');

  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 500) {
    throw new BadRequestException(
      'Webhook URL must be between 1 and 500 characters',
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException('Webhook URL must be a valid URL');
  }
  if (parsed.username || parsed.password) {
    throw new BadRequestException('Webhook URL must not embed credentials');
  }
  const protocol = parsed.protocol.toLowerCase();
  if (requireHttps) {
    if (protocol !== 'https:') {
      throw new BadRequestException(
        'Production webhooks require an https:// URL',
      );
    }
  } else if (protocol !== 'https:' && protocol !== 'http:') {
    throw new BadRequestException('Webhook URL must use http:// or https://');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    BLOCKED_HOSTS.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new BadRequestException('Webhook host is not permitted');
  }
  const ipVersion = isIP(hostname);
  if (ipVersion !== 0 && isBlockedIpAddress(hostname)) {
    throw new BadRequestException(
      'Private or reserved IP targets are not permitted',
    );
  }

  return parsed.toString();
}

export function generateWebhookSecret(): {
  secret: string;
  prefix: string;
  preview: string;
} {
  const secret = `whsec_${randomBytes(24).toString('hex')}`;
  return {
    secret,
    prefix: secret.slice(0, 14),
    preview: `${secret.slice(0, 10)}...${secret.slice(-4)}`,
  };
}

function deriveKey(masterSecret: string): Buffer {
  return createHash('sha256').update(masterSecret).digest();
}

export function getWebhookMasterSecret(): string {
  return (
    process.env.WEBHOOK_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'indnet-dev-webhook-master-key'
  );
}

export function encryptWebhookSecret(
  plaintext: string,
  masterSecret = getWebhookMasterSecret(),
): string {
  const iv = randomBytes(12);
  const key = deriveKey(masterSecret);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptWebhookSecret(
  stored: string,
  masterSecret = getWebhookMasterSecret(),
): string {
  if (!stored) return '';
  if (!stored.startsWith('v1:')) {
    // Backwards-compatible fallback if a legacy plaintext secret exists.
    return stored;
  }
  const [, ivHex, tagHex, encHex] = stored.split(':');
  if (!ivHex || !tagHex || !encHex) return '';
  const key = deriveKey(masterSecret);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(encHex, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}

export function signWebhookPayload(
  bodyString: string,
  secret: string,
  timestampSeconds = Math.floor(Date.now() / 1000),
): { header: string; timestamp: number; digest: string } {
  const digest = createHmac('sha256', secret)
    .update(`${timestampSeconds}.${bodyString}`)
    .digest('hex');
  return {
    header: `t=${timestampSeconds},v1=${digest}`,
    timestamp: timestampSeconds,
    digest,
  };
}

export function verifyWebhookSignature(
  bodyString: string,
  signatureHeader: string,
  secret: string,
): boolean {
  const parts = Object.fromEntries(
    String(signatureHeader || '')
      .split(',')
      .map((kv) => kv.trim().split('=', 2)),
  );
  const ts = Number(parts.t);
  const provided = String(parts.v1 || '');
  if (!Number.isFinite(ts) || !provided) return false;
  const expectedDigest = createHmac('sha256', secret)
    .update(`${ts}.${bodyString}`)
    .digest('hex');
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedDigest, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

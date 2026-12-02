import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import {
  decryptWebhookSecret,
  encryptWebhookSecret,
  isBlockedIpAddress,
  signWebhookPayload,
} from '../webhooks/webhook-security.util';

export interface DispatchTarget {
  url: string;
  bearerToken?: string;
}

export interface DispatchOutcome {
  ok: boolean;
  httpStatus: number | null;
  durationMs: number;
  error: string | null;
}

const MAX_BODY_BYTES = 512 * 1024;
const DNS_LOOKUP_TIMEOUT_MS = 5_000;

type PublicAddress = { address: string; family: 4 | 6 };

async function resolvePublicTarget(
  rawUrl: string,
): Promise<{ url: URL; addresses: PublicAddress[] }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('endpoint_url must be a valid absolute URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('endpoint_url must use http or https');
  }
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
    throw new Error('production integration endpoints must use HTTPS');
  }
  if (url.username || url.password) {
    throw new Error('embedded credentials are not allowed in endpoint_url');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const normalizedHost = host.endsWith('.') ? host.slice(0, -1) : host;
  if (
    !normalizedHost ||
    normalizedHost === 'localhost' ||
    normalizedHost.endsWith('.localhost') ||
    normalizedHost.endsWith('.local') ||
    normalizedHost.endsWith('.internal') ||
    normalizedHost === 'metadata.google.internal'
  ) {
    throw new Error('endpoint_url host is not permitted');
  }

  const literalFamily = isIP(host);
  let addresses: PublicAddress[];
  if (literalFamily === 4 || literalFamily === 6) {
    addresses = [{ address: host, family: literalFamily }];
  } else {
    let timer: NodeJS.Timeout | undefined;
    try {
      const records = await Promise.race([
        lookup(host, { all: true, verbatim: true }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('endpoint_url DNS lookup timed out')),
            DNS_LOOKUP_TIMEOUT_MS,
          );
          timer.unref?.();
        }),
      ]);
      addresses = records
        .filter((record) => record.family === 4 || record.family === 6)
        .map((record) => ({
          address: record.address,
          family: record.family as 4 | 6,
        }));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Reject mixed public/private DNS responses too. Selecting only the public
  // result could still let DNS answer ordering change which network is used.
  if (
    !addresses.length ||
    addresses.some((address) => isBlockedIpAddress(address.address))
  ) {
    throw new Error('endpoint_url resolves to a blocked address');
  }
  return { url, addresses };
}

/**
 * Resolve a host to a public address before connecting. DNS answers that map
 * to loopback, link-local or private ranges are rejected so a workspace cannot
 * point an integration at the internal network (SSRF guard).
 */
export async function assertPublicHttpTarget(rawUrl: string): Promise<URL> {
  return (await resolvePublicTarget(rawUrl)).url;
}

/**
 * POST a signed payload to an outbound integration endpoint with the same
 * protections as the webhook delivery worker: pinned public targets, no
 * redirects, bounded response size, bounded duration.
 */
export async function postIntegrationPayload(
  target: DispatchTarget,
  body: string,
  signatureSecret: string,
  timeoutMs = 10_000,
): Promise<DispatchOutcome> {
  let resolvedTarget: { url: URL; addresses: PublicAddress[] };
  try {
    // Resolve and validate at dispatch time, then pin the connection to that
    // address. This closes the DNS-rebinding gap between validation and POST.
    resolvedTarget = await resolvePublicTarget(target.url);
  } catch {
    return {
      ok: false,
      httpStatus: null,
      durationMs: 0,
      error: 'integration endpoint failed public-address validation',
    };
  }

  const url = resolvedTarget.url;
  const started = Date.now();
  const payload = JSON.stringify(
    body && typeof body === 'string' ? safeParse(body) : body,
  );
  if (Buffer.byteLength(payload) > MAX_BODY_BYTES) {
    return {
      ok: false,
      httpStatus: null,
      durationMs: Date.now() - started,
      error: 'integration payload exceeds the maximum allowed size',
    };
  }
  if (
    target.bearerToken &&
    (target.bearerToken.length > 4096 || /[\u0000-\u001f\u007f]/.test(target.bearerToken))
  ) {
    return {
      ok: false,
      httpStatus: null,
      durationMs: Date.now() - started,
      error: 'integration bearer token contains invalid header characters',
    };
  }
  const signature = signWebhookPayload(payload, signatureSecret);
  const isHttps = url.protocol === 'https:';
  const client = isHttps ? httpsRequest : httpRequest;
  const pinnedAddress = resolvedTarget.addresses[0];

  return new Promise<DispatchOutcome>((resolve) => {
    let settled = false;
    let req: ReturnType<typeof httpRequest> | undefined;
    let timeout: NodeJS.Timeout | undefined;
    const finish = (outcome: Omit<DispatchOutcome, 'durationMs'>) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      resolve({ ...outcome, durationMs: Date.now() - started });
    };

    const pinnedLookup = ((_hostname: string, options: any, callback: any) => {
      if (options?.all) callback(null, [pinnedAddress]);
      else callback(null, pinnedAddress.address, pinnedAddress.family);
    }) as any;

    try {
      req = client(
        url,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(payload),
            'x-indnet-signature': signature.header,
            'x-indnet-integration': 'indnetglobal',
            ...(target.bearerToken
              ? { authorization: `Bearer ${target.bearerToken}` }
              : {}),
          },
          lookup: pinnedLookup,
        },
        (res) => {
          let size = 0;
          res.on('data', (chunk: Buffer | string) => {
            size += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk);
            if (size > MAX_BODY_BYTES) {
              res.destroy(new Error('integration response exceeds the maximum allowed size'));
            }
          });
          res.on('end', () => {
            const status = res.statusCode ?? 500;
            finish({
              ok: status >= 200 && status < 300,
              httpStatus: res.statusCode ?? null,
              error: null,
            });
          });
          res.on('aborted', () =>
            finish({
              ok: false,
              httpStatus: res.statusCode ?? null,
              error: 'integration response ended before completion',
            }),
          );
          res.on('error', (err: Error) =>
            finish({
              ok: false,
              httpStatus: res.statusCode ?? null,
              error: String(err?.message || err).slice(0, 500),
            }),
          );
        },
      );
      timeout = setTimeout(
        () => req?.destroy(new Error('integration endpoint timed out')),
        Math.max(1, timeoutMs),
      );
      timeout.unref?.();
      req.on('error', (err: Error) =>
        finish({
          ok: false,
          httpStatus: null,
          error: String(err?.message || err).slice(0, 500),
        }),
      );
      req.end(payload);
    } catch (err) {
      finish({
        ok: false,
        httpStatus: null,
        error: String(err instanceof Error ? err.message : err).slice(0, 500),
      });
    }
  });
}

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return { raw: value };
  }
}

export function encryptCredentials(
  plaintext: Record<string, string>,
): { encrypted: string; preview: string } {
  const entries = Object.entries(plaintext).filter(([, v]) => v !== '');
  const json = JSON.stringify(Object.fromEntries(entries));
  const encrypted = encryptWebhookSecret(json);
  const firstValue = entries[0]?.[1] ?? '';
  return { encrypted, preview: previewOf(firstValue) };
}

export function decryptCredentials(stored: string): Record<string, string> {
  if (!stored) return {};
  try {
    const parsed = JSON.parse(decryptWebhookSecret(stored));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function previewOf(value: string): string {
  if (!value) return '';
  const visible = value.length > 8 ? `${value.slice(0, 4)}…${value.slice(-4)}` : value;
  return visible.slice(0, 23);
}

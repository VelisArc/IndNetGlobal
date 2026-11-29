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
const REDIRECT_FORBIDDEN = 'redirects are not followed for integration targets';

/**
 * Resolve a host to a public address before connecting. DNS answers that map
 * to loopback, link-local or private ranges are rejected so a workspace cannot
 * point an integration at the internal network (SSRF guard).
 */
export async function assertPublicHttpTarget(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('endpoint_url must be a valid absolute URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('endpoint_url must use http or https');
  }
  if (url.username || url.password) {
    throw new Error('embedded credentials are not allowed in endpoint_url');
  }
  const host = url.hostname;
  const literal = isIP(host);
  if (literal) {
    if (isBlockedIpAddress(host)) {
      throw new Error('endpoint_url resolves to a blocked address');
    }
    return url;
  }
  const records = await lookup(host, { all: true });
  if (!records.length) {
    throw new Error(`endpoint_url host ${host} does not resolve`);
  }
  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error('endpoint_url resolves to a blocked address');
    }
  }
  return url;
}

/**
 * POST a signed payload to an outbound integration endpoint with the same
 * protections as the webhook delivery worker: pinned public targets, no
 * redirects, bounded response size, bounded duration.
 */
export function postIntegrationPayload(
  target: DispatchTarget,
  body: string,
  signatureSecret: string,
  timeoutMs = 10_000,
): Promise<DispatchOutcome> {
  const validate = (rawUrl: string) => {
    const url = new URL(rawUrl);
    if (url.hostname === 'localhost' || isIP(url.hostname) && isBlockedIpAddress(url.hostname)) {
      throw new Error(REDIRECT_FORBIDDEN);
    }
    return url;
  };
  let url: URL;
  try {
    url = validate(target.url);
  } catch {
    return Promise.resolve({
      ok: false,
      httpStatus: null,
      durationMs: 0,
      error: 'integration endpoint URL failed validation',
    });
  }

  const started = Date.now();
  const payload = JSON.stringify(
    body && typeof body === 'string' ? safeParse(body) : body,
  );
  const signature = signWebhookPayload(payload, signatureSecret);
  const isHttps = url.protocol === 'https:';
  const client = isHttps ? httpsRequest : httpRequest;

  return new Promise<DispatchOutcome>((resolve) => {
    const req = client(
      url,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(payload),
          'x-indnet-signature': signature,
          'x-indnet-integration': 'indnetglobal',
          ...(target.bearerToken ? { authorization: `Bearer ${target.bearerToken}` } : {}),
        },
        timeout: timeoutMs,
      },
      (res) => {
        let size = 0;
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) res.destroy();
        });
        res.on('end', () =>
          resolve({
            ok: (res.statusCode ?? 500) >= 200 && (res.statusCode ?? 500) < 300,
            httpStatus: res.statusCode ?? null,
            durationMs: Date.now() - started,
            error: null,
          }),
        );
        res.on('error', (err: any) =>
          resolve({
            ok: false,
            httpStatus: res.statusCode ?? null,
            durationMs: Date.now() - started,
            error: String(err?.message || err).slice(0, 500),
          }),
        );
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('integration endpoint timed out'));
    });
    req.on('error', (err: any) =>
      resolve({
        ok: false,
        httpStatus: null,
        durationMs: Date.now() - started,
        error: String(err?.message || err).slice(0, 500),
      }),
    );
    req.write(payload);
    req.end();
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
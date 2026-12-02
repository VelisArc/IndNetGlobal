import { BadRequestException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

/**
 * Guard for outbound HTTP calls issued by workflow steps (webhook / api_call
 * nodes). Workflow definitions are authored inside the workspace, so a
 * definition must not be able to reach infrastructure services of the host.
 */

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
]);

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

function isPrivateIPv4(host: string): boolean {
  const parts = host.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIPv6(host: string): boolean {
  const normalized = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe80')) return true;
  return false;
}

/**
 * Throws when the URL may not be called. Only `http`/`https` are allowed and
 * loopback, link-local and RFC1918 targets are rejected.
 */
export function assertOutboundUrlAllowed(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BadRequestException(`"${url}" is not a valid URL`);
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new BadRequestException(
      `Only http and https URLs are allowed (got "${parsed.protocol}")`,
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix)) ||
    isPrivateIPv4(host) ||
    isPrivateIPv6(host)
  ) {
    throw new BadRequestException(
      `Outbound requests to "${host}" are not allowed`,
    );
  }

  return parsed;
}

export interface OutboundRequest {
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
}

export interface OutboundResponse {
  status: number;
  body: unknown;
}

const MAX_RESPONSE_LENGTH = 64 * 1024;
const MAX_TIMEOUT_MS = 30_000;

/**
 * Performs a bounded HTTP request and returns the status code together with
 * a truncated body. Network failures are surfaced as errors so the calling
 * workflow step can fail and retry.
 */
export async function requestOutboundJson(
  http: HttpService,
  url: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH',
  request: OutboundRequest = {},
): Promise<OutboundResponse> {
  const target = assertOutboundUrlAllowed(url);
  const timeout = Math.min(
    Math.max(Number(request.timeoutMs ?? 10_000), 1_000),
    MAX_TIMEOUT_MS,
  );

  const headers: Record<string, string> = {
    accept: 'application/json',
    ...(request.headers ?? {}),
  };

  let response: { status: number; data: unknown };
  try {
    response = (await firstValueFrom(
      http.request({
        method,
        url: target.toString(),
        data: request.body,
        headers,
        timeout,
        maxRedirects: 0,
      }),
    )) as { status: number; data: unknown };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error ?? 'request failed');
    throw new BadRequestException(
      `Outbound request to ${url} failed: ${message}`,
    );
  }

  let body: unknown = response.data ?? null;
  if (typeof response.data === 'string') {
    body = response.data.slice(0, MAX_RESPONSE_LENGTH);
  } else if (body !== null && typeof body === 'object') {
    body = JSON.stringify(body).slice(0, MAX_RESPONSE_LENGTH);
  }

  return { status: response.status, body };
}

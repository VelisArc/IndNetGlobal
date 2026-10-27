type HeaderValue = string | string[] | undefined;

type HeaderMap = Record<string, HeaderValue>;

export interface ClientAddressRequest {
  headers?: HeaderMap;
  ip?: string;
  ips?: string[];
  socket?: { remoteAddress?: string };
  connection?: { remoteAddress?: string };
}

const CLIENT_IP_HEADERS = [
  'cf-connecting-ip',
  'true-client-ip',
  'x-real-ip',
  'fastly-client-ip',
];

function readHeader(headers: HeaderMap | undefined, name: string): HeaderValue {
  if (!headers) return undefined;
  const direct = headers[name];
  if (direct !== undefined) return direct;

  const lowerName = name.toLowerCase();
  const match = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === lowerName,
  );
  return match?.[1];
}

function firstHeaderToken(value: HeaderValue): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw
    ?.split(',')
    .map((part) => part.trim())
    .find(Boolean);
}

function forwardedFor(value: HeaderValue): string | undefined {
  const first = firstHeaderToken(value);
  if (!first) return undefined;

  const forPart = first
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.toLowerCase().startsWith('for='));

  if (!forPart) return undefined;
  return forPart.slice(4).replace(/^"|"$/g, '');
}

export function normalizeClientAddress(value?: string): string | undefined {
  if (!value) return undefined;

  let address = value.trim().replace(/^"|"$/g, '');
  if (!address || address.toLowerCase() === 'unknown') return undefined;

  if (address.startsWith('[')) {
    const end = address.indexOf(']');
    if (end > 0) address = address.slice(1, end);
  }

  address = address.replace(/^::ffff:/i, '');
  address = address.replace(/%.+$/, '');

  const ipv4WithPort = address.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4WithPort) address = ipv4WithPort[1];

  return address.toLowerCase();
}

export function getClientIp(req: ClientAddressRequest): string {
  // CDN/proxy headers are attacker-controlled unless the deployment explicitly
  // terminates traffic on a trusted proxy. Express already resolves the real
  // client into `req.ip` when `trust proxy` is configured (see main.ts), so we
  // only honour raw headers when the operator opts in.
  const trustProxyHeaders = process.env.TRUST_PROXY_HEADERS === 'true';

  const candidates = [
    ...(trustProxyHeaders
      ? CLIENT_IP_HEADERS.map((header) =>
          firstHeaderToken(readHeader(req.headers, header)),
        )
      : []),
    ...(trustProxyHeaders
      ? [
          forwardedFor(readHeader(req.headers, 'forwarded')),
          firstHeaderToken(readHeader(req.headers, 'x-forwarded-for')),
        ]
      : []),
    req.ip,
    req.ips?.[0],
    req.socket?.remoteAddress,
    req.connection?.remoteAddress,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeClientAddress(candidate);
    if (normalized) return normalized;
  }

  return 'unknown-client';
}

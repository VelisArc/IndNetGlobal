import { isIP } from 'node:net';

export interface ClientAddressRequest {
  ip?: string;
  socket?: { remoteAddress?: string };
  connection?: { remoteAddress?: string };
}

export function normalizeClientAddress(value?: string): string | undefined {
  if (!value) return undefined;
  let address = value.trim().toLowerCase();
  const bracketed = address.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketed) address = bracketed[1];
  address = address.replace(/^::ffff:(?=\d+\.)/, '').replace(/%[^%]*$/, '');
  const withPort = address.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (withPort) address = withPort[1];
  if (isIP(address) === 4) return address;
  if (isIP(address) === 6) {
    return new URL('http://[' + address + ']').hostname.slice(1, -1);
  }
  return undefined;
}

export function getClientIp(req: ClientAddressRequest): string {
  // Express resolves req.ip using its trust boundary. The last trusted proxy
  // must replace forwarding headers before passing a request to Express.
  return (
    normalizeClientAddress(req.ip) ||
    normalizeClientAddress(req.socket?.remoteAddress) ||
    normalizeClientAddress(req.connection?.remoteAddress) ||
    'unknown-client'
  );
}

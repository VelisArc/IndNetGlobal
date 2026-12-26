/** Browser display policy. The backend independently enforces the PayU origin. */
export function canUseSubscriptionPayU(
  location: { protocol: string; hostname: string; port: string },
  development = false,
): boolean {
  const { protocol, hostname, port } = location;
  if (protocol === "https:" && !port && ["indnet.in", "www.indnet.in"].includes(hostname)) return true;
  return development && protocol === "http:" && ["localhost", "127.0.0.1"].includes(hostname);
}

/** Keep provider return redirects on the canonical site in production. */
export function subscriptionReturnOrigin(origin: string, production: boolean): string {
  if (!production) {
    try {
      const url = new URL(origin);
      if (url.origin === origin && canUseSubscriptionPayU(url, true)) return url.origin;
    } catch { /* use the canonical site */ }
  }
  return "https://indnet.in";
}

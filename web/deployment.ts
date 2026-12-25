// Static hosting supplies VITE_CONVEX_URL at build time. A developer's
// VITE_CONVEX_SITE_URL may still point at a different local environment.
// Always pair the public HTTP proof link with the backend that ran the trial.
export function onLoopback(host: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host);
}
function server(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && onLoopback(url.hostname))
    )
      return null;
    return url;
  } catch {
    return null;
  }
}
export function deployment(cloud: unknown, site: unknown, host: string) {
  const api = server(cloud),
    configured = server(site);
  const local = !!api && onLoopback(api.hostname);
  if (!api || (local && !onLoopback(host)))
    return {
      endpoint: undefined,
      localServer: false,
      sharedAvailable: false,
      trialBase: undefined,
    };
  let trialBase: string | undefined;
  if (api.hostname.endsWith(".convex.cloud")) {
    trialBase =
      "https://" + api.hostname.replace(/\.convex\.cloud$/, ".convex.site");
  } else if (local) {
    if (api.port === "3210") {
      const http = new URL(api.origin);
      http.port = "3211";
      trialBase = http.origin;
    } else if (configured && onLoopback(configured.hostname))
      trialBase = configured.origin;
  } else if (configured && !onLoopback(configured.hostname))
    trialBase = configured.origin;
  return {
    endpoint: api.origin,
    localServer: local,
    sharedAvailable: true,
    trialBase,
  };
}

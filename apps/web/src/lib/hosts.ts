// ADR-048: with LANDING_URL set apart from APP_URL, the public pages (the landing, pricing,
// support, privacy and terms) answer on the landing host and everything else on the app host. A request on the
// wrong one is sent to the right one, path and query kept. One host (locally, or LANDING_URL
// unset) serves everything, and so does any host that is neither.

// The public pages: `/`, `/es`, `/en`, their pricing, support, privacy and terms pages, and
// their share image.
const LANDING_PATH =
  /^\/(?:(?:es|en)(?:\/(?:(?:pricing|support|privacy|terms)(?:\/opengraph-image[\w-]*)?|opengraph-image[\w-]*))?)?\/?$/;

export const isLandingPath = (pathname: string) => LANDING_PATH.test(pathname);

export function hostRedirect(
  url: { host: string; pathname: string; search: string },
  hosts: { appUrl: string; landingUrl: string | null },
): string | null {
  if (!hosts.landingUrl || !hosts.appUrl) return null;
  const app = new URL(hosts.appUrl);
  const landing = new URL(hosts.landingUrl);
  if (app.host === landing.host) return null;
  const landingPath = isLandingPath(url.pathname);
  const target =
    url.host === landing.host && !landingPath
      ? app
      : url.host === app.host && landingPath
        ? landing
        : null;
  return target ? `${target.origin}${url.pathname}${url.search}` : null;
}

// ADR-067: with API_URL set apart, its host answers only the API (and /health, for the proxy in
// front), and no other host answers the API. A wrong host gets a 404, not a redirect: an API
// client following one would send its key to a page.
// The MCP server's RFC 9728 metadata goes with it.
const API_PATH = /^\/(?:v1|mcp|\.well-known\/oauth-protected-resource)(?:\/|$)/;

export const isApiPath = (pathname: string) => API_PATH.test(pathname);

export function apiHostRefuses(
  url: { host: string; pathname: string },
  apiUrl: string | null,
): boolean {
  if (!apiUrl) return false;
  const onApiHost = url.host === new URL(apiUrl).host;
  return onApiHost
    ? !isApiPath(url.pathname) && url.pathname !== '/health'
    : isApiPath(url.pathname);
}

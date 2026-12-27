import { describe, expect, it } from 'vitest';
import { apiHostRefuses, hostRedirect, isApiPath, isLandingPath } from './hosts';

// ADR-048.
describe('the landing and app hosts', () => {
  const hosts = { appUrl: 'https://app.comprobify.com', landingUrl: 'https://comprobify.com' };
  const at = (host: string, pathname: string, search = '') => ({ host, pathname, search });

  it('knows the public pages', () => {
    for (const path of [
      '/',
      '/es',
      '/en/',
      '/es/pricing',
      '/en/support',
      '/es/privacy',
      '/en/terms',
      '/es/opengraph-image-ds8rmm',
      '/en/pricing/opengraph-image-ptzax',
    ])
      expect(isLandingPath(path)).toBe(true);
    for (const path of ['/es/login', '/es/dashboard', '/es/pricing/x', '/es/legal/privacy', '/fr'])
      expect(isLandingPath(path)).toBe(false);
  });

  it('sends the app away from the landing host, and the public pages away from the app host', () => {
    expect(hostRedirect(at('comprobify.com', '/es/login', '?next=%2Fplan'), hosts)).toBe(
      'https://app.comprobify.com/es/login?next=%2Fplan',
    );
    expect(hostRedirect(at('app.comprobify.com', '/es/pricing'), hosts)).toBe(
      'https://comprobify.com/es/pricing',
    );
    expect(hostRedirect(at('comprobify.com', '/es/pricing'), hosts)).toBeNull();
    expect(hostRedirect(at('app.comprobify.com', '/es/dashboard'), hosts)).toBeNull();
  });

  it('serves everything on one host when the landing has none of its own', () => {
    expect(
      hostRedirect(at('localhost:3000', '/es/login'), { ...hosts, landingUrl: null }),
    ).toBeNull();
    expect(
      hostRedirect(at('app.comprobify.com', '/es'), { ...hosts, landingUrl: hosts.appUrl }),
    ).toBeNull();
    // A host that is neither (an IP, a preview) is left alone.
    expect(hostRedirect(at('10.0.0.5', '/es/login'), hosts)).toBeNull();
  });
});

// ADR-067.
describe('the API host', () => {
  const apiUrl = 'https://api.comprobify.com';

  it('answers only the API, and no other host does', () => {
    expect(apiHostRefuses({ host: 'api.comprobify.com', pathname: '/v1/documents' }, apiUrl)).toBe(
      false,
    );
    expect(apiHostRefuses({ host: 'api.comprobify.com', pathname: '/health' }, apiUrl)).toBe(false);
    expect(apiHostRefuses({ host: 'api.comprobify.com', pathname: '/es/login' }, apiUrl)).toBe(
      true,
    );
    expect(apiHostRefuses({ host: 'api.comprobify.com', pathname: '/v10' }, apiUrl)).toBe(true);
    expect(apiHostRefuses({ host: 'app.comprobify.com', pathname: '/v1/me' }, apiUrl)).toBe(true);
    expect(apiHostRefuses({ host: 'app.comprobify.com', pathname: '/es/login' }, apiUrl)).toBe(
      false,
    );
  });

  it('lets one host serve everything when the API has none of its own', () => {
    expect(apiHostRefuses({ host: 'localhost:3000', pathname: '/v1/me' }, null)).toBe(false);
    expect(isApiPath('/v1')).toBe(true);
    expect(isApiPath('/v1/openapi.json')).toBe(true);
    expect(isApiPath('/es/v1')).toBe(false);
  });

  // ADR-074: the MCP server and its RFC 9728 metadata; the OAuth server stays on the app host.
  it('takes the MCP server and its resource metadata, not the authorization server', () => {
    const on = (pathname: string) =>
      apiHostRefuses({ host: 'api.comprobify.com', pathname }, apiUrl);
    expect(on('/mcp')).toBe(false);
    expect(on('/.well-known/oauth-protected-resource/mcp')).toBe(false);
    expect(on('/.well-known/oauth-authorization-server/api/auth')).toBe(true);
    expect(on('/api/auth/oauth2/token')).toBe(true);
    expect(
      apiHostRefuses({ host: 'app.comprobify.com', pathname: '/api/auth/oauth2/token' }, apiUrl),
    ).toBe(false);
  });
});

// The docs site (ADR-051), apart from the app: Spanish at the root, English under /en/. A plain
// module, so server and client components read the same value (CLAUDE.md mistake 30).
export const DOCS_URL = 'https://docs.comprobify.com';

export const docsUrl = (locale: string): string =>
  locale === 'en' ? `${DOCS_URL}/en/` : `${DOCS_URL}/`;

// The user guide (ADR-057): in Spanish for now; English readers get a page that points to it.
export const guideUrl = (locale: string): string =>
  locale === 'en' ? `${DOCS_URL}/en/guide/` : `${DOCS_URL}/guia/`;

// The API's documentation (ADR-075): Spanish concept pages, the reference in English, one for both.
export const API_DOCS_URL = `${DOCS_URL}/api/`;

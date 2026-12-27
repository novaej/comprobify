import type { Metadata } from 'next';
import { routing } from '@/i18n/routing';

// The pages search engines may list: the public ones on the landing host (ADR-048). Every
// other page is noindex, set by the locale layout.
export const PUBLIC_PAGES = ['', '/pricing', '/support', '/privacy', '/terms'] as const;
export type PublicPage = (typeof PUBLIC_PAGES)[number];

// Each language's address of a public page, and the default for any other language.
export function languageAlternates(page: PublicPage): Record<string, string> {
  return {
    ...Object.fromEntries(routing.locales.map((locale) => [locale, `/${locale}${page}`])),
    'x-default': `/${routing.defaultLocale}${page}`,
  };
}

// Relative paths: the locale layout's metadataBase makes them full URLs on the landing host.
export function publicPageMetadata(
  locale: string,
  page: PublicPage,
  text: { title: string; description: string; absoluteTitle?: boolean },
): Metadata {
  const url = `/${locale}${page}`;
  return {
    title: text.absoluteTitle ? { absolute: text.title } : text.title,
    description: text.description,
    robots: { index: true, follow: true },
    alternates: { canonical: url, languages: languageAlternates(page) },
    openGraph: {
      title: text.title,
      description: text.description,
      type: 'website',
      siteName: 'Comprobify',
      locale,
      url,
    },
  };
}

// Where the public pages live: the landing host, or the one host when there is no landing.
export function siteOrigin(hosts: { appUrl: string; landingUrl: string | null }): URL | undefined {
  const origin = hosts.landingUrl ?? hosts.appUrl;
  return origin ? new URL(origin) : undefined;
}

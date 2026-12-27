import { loadHostEnv } from '@comprobify/config/env';
import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { languageAlternates, PUBLIC_PAGES, siteOrigin } from '@/lib/seo';
import { loadPublicLegal } from '@/server/public-legal';

// The hosts come from the runtime env, not the build's.
export const dynamic = 'force-dynamic';

// The public pages in each language, on the landing host (ADR-048).
// The legal pages answer only once published, with the operator's details set (ADR-076).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin(loadHostEnv());
  if (!origin) return [];
  const answers = {
    '/privacy': Boolean(await loadPublicLegal('PRIVACY')),
    '/terms': Boolean(await loadPublicLegal('TERMS')),
  } as Record<string, boolean>;
  const pages = PUBLIC_PAGES.filter((page) => answers[page] ?? true);
  const full = (path: string) => new URL(path, origin).toString();
  return pages.flatMap((page) => {
    const languages = Object.fromEntries(
      Object.entries(languageAlternates(page)).map(([lang, path]) => [lang, full(path)]),
    );
    return routing.locales.map((locale) => ({
      url: full(`/${locale}${page}`),
      alternates: { languages },
    }));
  });
}

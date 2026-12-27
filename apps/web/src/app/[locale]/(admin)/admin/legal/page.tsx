import { listAgreementTemplates } from '@comprobify/core';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/page-header';
import {
  StackBody,
  StackCell,
  StackHead,
  StackHeader,
  StackRow,
  StackTable,
  TableCard,
} from '@/components/stack-table';
import { ToneBadge } from '@/components/tone-badge';
import { Link } from '@/i18n/navigation';
import { legalSlug } from '@/lib/legal-markdown';
import { pageTitle } from '@/server/page-title';
import { loadPlatform } from '@/server/platform';
import { getRuntime } from '@/server/runtime';

export const generateMetadata = pageTitle('adminLegal');

// FR-ONB-8 (ADR-076): each legal text, its published version and the draft waiting to be.
export default async function AdminLegalPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { actor } = await loadPlatform(locale);
  const { db } = await getRuntime();
  const texts = await listAgreementTemplates(actor, db);
  const t = await getTranslations('adminLegal');
  const tTypes = await getTranslations('legal.types');
  const when = new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es-EC', {
    dateStyle: 'medium',
    timeZone: 'America/Guayaquil',
  });

  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title={t('title')} description={t('description')} className="mb-2" />
      <TableCard>
        <StackTable aria-label={t('title')}>
          <StackHeader>
            <StackRow className="bg-muted/40">
              <StackHead className="pl-4">{t('table.document')}</StackHead>
              <StackHead>{t('table.published')}</StackHead>
              <StackHead>{t('table.draft')}</StackHead>
            </StackRow>
          </StackHeader>
          <StackBody>
            {texts.map((text) => (
              <StackRow key={text.type}>
                <StackCell heading className="pl-4">
                  <Link
                    href={`/admin/legal/${legalSlug(text.type)}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {tTypes(text.type)}
                  </Link>
                </StackCell>
                <StackCell label={t('table.published')}>
                  {text.published ? (
                    <>
                      {t('version', { version: text.published.version })}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {when.format(text.published.publishedAt)}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t('none')}</span>
                  )}
                </StackCell>
                <StackCell label={t('table.draft')}>
                  {text.draft ? (
                    <ToneBadge tone="warning">
                      {t('draftReady', { version: text.draft.version })}
                    </ToneBadge>
                  ) : (
                    <span className="text-muted-foreground">{t('noDraft')}</span>
                  )}
                </StackCell>
              </StackRow>
            ))}
          </StackBody>
        </StackTable>
      </TableCard>
    </div>
  );
}

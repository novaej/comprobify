'use client';

import { Button } from '@comprobify/ui/components/button';
import { Input } from '@comprobify/ui/components/input';
import { TriangleAlert } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { Banner } from '@/components/banner';
import { ChoiceSelect } from '@/components/choice-select';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { SectionCard } from '@/components/section-card';
import { ToneBadge } from '@/components/tone-badge';
import { useServerAction } from '@/components/use-server-action';
import { anonymizeAction, findPartyAction, type PartySearch } from './actions';

const KINDS = ['CLIENT', 'PROVIDER'] as const;

// ADR-083: a company asked support to anonymize one of its clients or providers. Find it by
// identification, see where it is, then confirm.
export function AnonymizeCard({ realTenantId }: { realTenantId: string }) {
  const t = useTranslations('admin.anonymize');
  const tErrors = useTranslations('adminError');
  const tIdTypes = useTranslations('sri.idTypes');
  const locale = useLocale();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('CLIENT');
  const [identification, setIdentification] = useState('');
  const [search, setSearch] = useState<PartySearch & { for?: string }>({});
  const [searching, startSearch] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const anonymize = useServerAction(anonymizeAction, {
    errors: 'adminError',
    success: t('done'),
    onDone: () => {
      setConfirming(false);
      setSearch({});
      setIdentification('');
    },
  });

  const find = () =>
    startSearch(async () => {
      const value = identification.trim();
      const result = await findPartyAction({ locale, realTenantId, kind, identification: value });
      setSearch({ ...result, for: value });
    });
  const found = search.found;
  const open = found?.entries.filter((entry) => !entry.anonymized) ?? [];

  return (
    <SectionCard className="mb-4" title={t('title')} description={t('description')}>
      <form
        className="flex flex-wrap items-start gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          find();
        }}
      >
        <FormField label={t('kind')} className="w-40">
          {(a11y) => (
            <ChoiceSelect
              a11y={a11y}
              value={kind}
              onChange={(value) => {
                setKind(value as (typeof KINDS)[number]);
                setSearch({});
              }}
              options={KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))}
            />
          )}
        </FormField>
        <FormField label={t('identification')} className="w-56">
          {(a11y) => (
            <Input
              {...a11y}
              value={identification}
              onChange={(event) => setIdentification(event.target.value)}
              maxLength={20}
              autoComplete="off"
              required
            />
          )}
        </FormField>
        {/* Below the labels' row (text-sm leading-none + space-y-1.5), so an error under a field
            moves nothing. */}
        <Button type="submit" variant="outline" className="mt-5" disabled={searching}>
          {searching ? t('searching') : t('search')}
        </Button>
      </form>
      {search.error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {tErrors.has(search.error) ? tErrors(search.error) : tErrors('UNKNOWN')}
        </p>
      )}
      {found && found.entries.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">{t('none')}</p>
      )}
      {found && found.entries.length > 0 && (
        <div className="mt-4 space-y-3">
          <ul className="divide-y rounded-md border text-sm">
            {found.entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="font-medium">{entry.name}</span>
                <span className="text-muted-foreground">
                  {tIdTypes.has(entry.idType) ? tIdTypes(entry.idType) : entry.idType}
                </span>
                <ToneBadge tone={entry.testCopy ? 'info' : 'neutral'}>
                  {entry.testCopy ? t('testCopy') : t('company')}
                </ToneBadge>
                {entry.anonymized && <ToneBadge tone="neutral">{t('anonymized')}</ToneBadge>}
              </li>
            ))}
          </ul>
          {found.documents > 0 ? (
            <Banner tone="warning" icon={TriangleAlert} title={t('blockedTitle')}>
              {t('blocked', { count: found.documents })}
            </Banner>
          ) : (
            open.length > 0 && (
              <Button variant="destructive" size="sm" onClick={() => setConfirming(true)}>
                {t('anonymize')}
              </Button>
            )
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={(value) => !value && setConfirming(false)}
        title={t('confirmTitle')}
        description={t('confirmDescription')}
        detail={search.for}
        confirmLabel={t('anonymize')}
        destructive
        pending={anonymize.pending}
        error={anonymize.error}
        onConfirm={() =>
          anonymize.run({ realTenantId, kind, identification: search.for ?? identification })
        }
      />
    </SectionCard>
  );
}

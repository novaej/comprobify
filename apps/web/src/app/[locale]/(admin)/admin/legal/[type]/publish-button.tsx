'use client';

import { Button } from '@comprobify/ui/components/button';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { useServerAction } from '@/components/use-server-action';
import { publishLegalAction } from '../actions';

// Publishing can't be undone: the version is what companies accept from then on.
export function PublishButton({
  type,
  version,
  name,
}: {
  type: string;
  version: number;
  name: string;
}) {
  const t = useTranslations('adminLegal');
  const [open, setOpen] = useState(false);
  const publish = useServerAction(publishLegalAction, {
    errors: 'adminError',
    success: t('published'),
    onDone: () => setOpen(false),
  });
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        {t('publish', { version })}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) publish.clearError();
        }}
        title={t('publishTitle', { version })}
        description={t('publishDescription')}
        detail={name}
        confirmLabel={t('publish', { version })}
        pending={publish.pending}
        error={publish.error}
        onConfirm={() => publish.run({ type })}
      />
    </>
  );
}

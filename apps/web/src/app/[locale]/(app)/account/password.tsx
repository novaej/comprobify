'use client';

import { Button } from '@comprobify/ui/components/button';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ActionForm } from '@/components/action-form';
import { FormField } from '@/components/form-field';
import { PasswordInput } from '@/components/password-input';
import type { ActionState } from '@/server/actions';
import { changePasswordAction } from './actions';

// FR-USR-1: a new password, with the current one. The form empties once it's changed.
export function PasswordSettings() {
  const t = useTranslations('account');
  const [round, setRound] = useState(0);
  const action = async (state: ActionState, form: FormData) => {
    const next = await changePasswordAction(state, form);
    if (next.done) setRound((value) => value + 1);
    return next;
  };
  return (
    <ActionForm
      key={round}
      action={action}
      errors="securityError"
      success={t('passwordChanged')}
      className="space-y-3"
    >
      {(pending) => (
        <>
          <FormField label={t('currentPassword')}>
            {(props) => (
              <PasswordInput
                {...props}
                name="currentPassword"
                autoComplete="current-password"
                required
              />
            )}
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={t('newPassword')} hint={t('newPasswordHint')}>
              {(props) => (
                <PasswordInput
                  {...props}
                  name="newPassword"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                />
              )}
            </FormField>
            <FormField label={t('confirmPassword')}>
              {(props) => (
                <PasswordInput
                  {...props}
                  name="confirmPassword"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                />
              )}
            </FormField>
          </div>
          <Button type="submit" variant="outline" disabled={pending}>
            {t('changePassword')}
          </Button>
        </>
      )}
    </ActionForm>
  );
}

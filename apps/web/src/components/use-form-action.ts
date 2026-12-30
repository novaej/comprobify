'use client';

import { toast } from '@comprobify/ui/components/sonner';
import { unstable_isUnrecognizedActionError } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, type FormEvent } from 'react';
import { isStaleSideError, useStaleSideNotice } from '@/components/side-guard';
import type { ActionState } from '@/server/actions';

// React 19 resets a form after its `action` runs, so an error would wipe what the
// user typed. Submitting through onSubmit keeps the fields, files included.
export function useFormAction<State extends ActionState = ActionState>(
  action: (state: Awaited<State>, form: FormData) => State | Promise<State>,
  initial = {} as Awaited<State>,
) {
  const t = useTranslations('update');
  const staleSide = useStaleSideNotice();
  // A page from before a release calls an action the new build doesn't have. Nothing was saved:
  // offer the reload the update notice offers, never force one, so what was typed stays.
  const guarded = async (previous: Awaited<State>, form: FormData): Promise<State> => {
    try {
      return await action(previous, form);
    } catch (error) {
      // Another tab moved the session to another company or side: nothing was sent (ADR-084).
      if (isStaleSideError(error)) {
        staleSide();
        return previous;
      }
      if (!unstable_isUnrecognizedActionError(error)) throw error;
      toast(t('title'), {
        id: 'new-version',
        description: t('actionBody'),
        duration: Infinity,
        action: { label: t('reload'), onClick: () => window.location.reload() },
      });
      return previous;
    }
  };
  const [state, dispatch, pending] = useActionState<State, FormData>(guarded, initial);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Not for a form this one sits inside (a dialog in a portal bubbles to it).
    event.stopPropagation();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  };
  return { state, onSubmit, pending };
}

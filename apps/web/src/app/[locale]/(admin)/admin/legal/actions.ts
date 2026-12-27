'use server';

import { publishAgreementTemplate, type AgreementType } from '@comprobify/core';
import { revalidatePath } from 'next/cache';
import { toActionState, type ActionState } from '@/server/actions';
import { loadPlatform } from '@/server/platform';
import { forgetPublicLegal } from '@/server/public-legal';
import { getRuntime } from '@/server/runtime';

// FR-ONB-8 (ADR-076): the super admin publishes a legal text's draft. Core checks the flag.
export async function publishLegalAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = form.get('locale') === 'en' ? 'en' : 'es';
  const { actor } = await loadPlatform(locale);
  const { db } = await getRuntime();
  const raw = form.get('type');
  const type = (typeof raw === 'string' ? raw : '') as AgreementType;
  const state = await toActionState(async () => {
    await publishAgreementTemplate(actor, db, type);
  });
  if (state.done) {
    forgetPublicLegal();
    revalidatePath(`/${locale}/admin/legal`, 'layout');
  }
  return state;
}

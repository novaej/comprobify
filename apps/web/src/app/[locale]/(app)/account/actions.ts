'use server';

import { revokeMyAssistantGrant, systemClock } from '@comprobify/core';
import { revalidatePath } from 'next/cache';
import QRCode from 'qrcode';
import { toActionState, type ActionState } from '@/server/actions';
import { requestMeta } from '@/server/request';
import { getRuntime } from '@/server/runtime';
import { getSession } from '@/server/session';

export type SetupState = ActionState & {
  setup?: { qrDataUrl: string; secret: string; backupCodes: string[] };
};

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};
const refresh = (form: FormData) =>
  revalidatePath(`/${text(form, 'locale') === 'en' ? 'en' : 'es'}/account`);

// Step one (FR-USR-3): the password confirms it is the user. Returns the QR code, the
// key for typing in by hand, and the backup codes, shown once.
export async function startTwoFactorAction(_: SetupState, form: FormData): Promise<SetupState> {
  const { identity } = await getRuntime();
  const meta = await requestMeta();
  let setup: SetupState['setup'];
  const state = await toActionState(async () => {
    const { totpUri, backupCodes } = await identity.startTwoFactorSetup(
      { password: text(form, 'password') },
      meta,
    );
    setup = {
      qrDataUrl: await QRCode.toDataURL(totpUri, { margin: 1, width: 192 }),
      secret: new URL(totpUri).searchParams.get('secret') ?? '',
      backupCodes,
    };
  });
  return state.done ? { setup } : state;
}

// Step two: a code from the app turns it on. Better Auth rotates the session here.
export async function confirmTwoFactorAction(
  state: SetupState,
  form: FormData,
): Promise<SetupState> {
  const { identity } = await getRuntime();
  const meta = await requestMeta();
  const result = await toActionState(() =>
    identity.confirmTwoFactorSetup({ code: text(form, 'code') }, meta),
  );
  if (result.done) refresh(form);
  return result.done ? { done: true } : { ...result, setup: state.setup };
}

export async function disableTwoFactorAction(_: ActionState, form: FormData): Promise<ActionState> {
  const { identity } = await getRuntime();
  const meta = await requestMeta();
  const state = await toActionState(() =>
    identity.disableTwoFactor({ password: text(form, 'password') }, meta),
  );
  if (state.done) refresh(form);
  return state;
}

// FR-USR-1: the top bar, the member list and the activity log show it, so every page is refreshed.
export async function changeNameAction(_: ActionState, form: FormData): Promise<ActionState> {
  const { identity } = await getRuntime();
  const meta = await requestMeta();
  const state = await toActionState(() => identity.changeName({ name: text(form, 'name') }, meta));
  if (state.done) revalidatePath(`/${text(form, 'locale') === 'en' ? 'en' : 'es'}`, 'layout');
  return state;
}

// FR-USR-1: the current password first; the other sessions are signed out in core.
export async function changePasswordAction(_: ActionState, form: FormData): Promise<ActionState> {
  if (text(form, 'newPassword') !== text(form, 'confirmPassword'))
    return { error: 'PASSWORD_MISMATCH' };
  const { identity } = await getRuntime();
  const meta = await requestMeta();
  return toActionState(() =>
    identity.changePassword(
      { currentPassword: text(form, 'currentPassword'), newPassword: text(form, 'newPassword') },
      meta,
    ),
  );
}

// Asistentes conectados: one of the user's own grants (ADR-074).
export async function revokeMyAssistantAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const session = await getSession();
  if (session.status !== 'active') return { error: 'SESSION_EXPIRED' };
  const { db } = await getRuntime();
  const state = await toActionState(() =>
    revokeMyAssistantGrant(db, session.user.id, { id: text(form, 'id') }, systemClock),
  );
  if (state.done) refresh(form);
  return state;
}

import 'server-only';
import {
  certificateStatus,
  chooseActiveOrganization,
  DomainError,
  isDomainError,
  listOrganizations,
  recordSessionStart,
  resolveActor,
  setActiveTenant,
  systemClock,
} from '@comprobify/core';
import { headers } from 'next/headers';
import { cache } from 'react';
import { SIDE_HEADER } from '@/lib/side';
import { redirect } from '@/i18n/navigation';
import { getRuntime } from './runtime';
import { requireSession } from './session';

// On globalThis: Next bundles routes separately (CLAUDE.md mistake 22).
const holder = globalThis as { comprobifySessionsStarted?: Set<string> };
const sessionsStarted = (holder.comprobifySessionsStarted ??= new Set());

// Everything the shell and its pages need, once per request.
export const loadShell = cache(async (locale: string) => {
  const session = await requireSession(locale);
  const { db } = await getRuntime();
  const organizations = await listOrganizations(db, session.user.id);
  const active = chooseActiveOrganization(organizations, session.activeTenantId);
  // A platform account usually has no company of its own; onboarding stays a link away.
  if (!active)
    return redirect({ href: session.user.isSuperAdmin ? '/admin' : '/onboarding', locale });
  // ADR-084: an action sent from a page shown for another company or side than the session's
  // now (another tab switched). The browser stops it first; this refuses what gets past.
  const shownFor = (await headers()).get(SIDE_HEADER);
  if (shownFor && shownFor !== active.tenantId)
    throw new DomainError('SIDE_CHANGED', 'The session works on another company or side now');
  // FR-USR-3: the organization requires TOTP, so set it up before working there.
  if (active.entry.requireTwoFactor && !session.user.twoFactorEnabled) {
    return redirect({ href: '/account?twoFactorRequired=1', locale });
  }

  try {
    const actor = await resolveActor(db, {
      userId: session.user.id,
      tenantId: active.tenantId,
      clock: systemClock,
    });
    // The session keeps the company it works in, chosen here when it had none (a sign-in) or one
    // it can't use any more: its idle timeout is read from it (FR-USR-2).
    if (session.activeTenantId !== active.tenantId)
      await setActiveTenant(db.identity, {
        sessionId: session.sessionId,
        userId: session.user.id,
        tenantId: active.tenantId,
      });
    const certificate = await certificateStatus(db, actor);
    // FR-NOT-4: once per session and company, however many pages it opens. Remembered here so
    // a page doesn't pay a write to find it was done; the unique index still settles it across
    // processes and restarts (ADR-056).
    const started = `${active.tenantId}:${session.sessionId}`;
    if (!sessionsStarted.has(started)) {
      await recordSessionStart(db, {
        tenantId: active.tenantId,
        userId: session.user.id,
        sessionId: session.sessionId,
      });
      if (sessionsStarted.size >= 10_000) sessionsStarted.clear();
      sessionsStarted.add(started);
    }
    return { session, organizations, active, actor, certificate };
  } catch (error) {
    // Removed since the list was read: start over without it.
    if (isDomainError(error, 'NOT_A_MEMBER')) return redirect({ href: '/dashboard', locale });
    throw error;
  }
});

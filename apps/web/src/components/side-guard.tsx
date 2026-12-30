'use client';

import { toast } from '@comprobify/ui/components/sonner';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect } from 'react';
import { SIDE_CHANNEL, SIDE_HEADER, STALE_SIDE_ERROR } from '@/lib/side';

// `active` while a page of a company is shown; the platform area and sign-in pages have none.
type SideState = { tenantId: string; stale: boolean; installed: boolean; active: boolean };
// On globalThis: one fetch wrapper per page, whatever bundle this module is in (mistake 22).
const holder = globalThis as { comprobifySide?: SideState };

export const isStaleSideError = (error: unknown): boolean =>
  error instanceof Error && error.name === STALE_SIDE_ERROR;

// The notice a stale tab shows, from here or from the form that tried to send.
export function useStaleSideNotice() {
  const t = useTranslations('side');
  // Stable, so the guard's effect runs again only when the page's tenant changes.
  return useCallback(
    () =>
      toast(t('staleTitle'), {
        id: 'side-changed',
        description: t('staleBody'),
        duration: Infinity,
        action: { label: t('reload'), onClick: () => window.location.reload() },
      }),
    [t],
  );
}

// ADR-084: another tab of this browser moved the session to another company or side, so this
// page shows one the session is no longer on. Its server actions stop before they're sent, with
// what was typed kept, and the page offers a reload. Every action carries the tenant it was shown
// for, which the server checks too.
export function SideGuard({ tenantId }: { tenantId: string }) {
  const notice = useStaleSideNotice();
  useEffect(() => {
    const state = (holder.comprobifySide ??= {
      tenantId,
      stale: false,
      installed: false,
      active: true,
    });
    state.tenantId = tenantId;
    state.stale = false;
    state.active = true;
    if (!state.installed) {
      state.installed = true;
      const original = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const headers = new Headers(
          init?.headers ?? (input instanceof Request ? input.headers : undefined),
        );
        // Only Next's server actions; every other request goes as it was.
        if (!state.active || !headers.has('next-action')) return original(input, init);
        if (state.stale) {
          const error = new Error('The session works on another company or side now');
          error.name = STALE_SIDE_ERROR;
          return Promise.reject(error);
        }
        headers.set(SIDE_HEADER, state.tenantId);
        return original(input, { ...init, headers });
      };
    }
    if (typeof BroadcastChannel === 'undefined')
      return () => {
        state.active = false;
      };
    const channel = new BroadcastChannel(SIDE_CHANNEL);
    channel.onmessage = (event: MessageEvent<{ tenantId?: string }>) => {
      if (!event.data.tenantId || event.data.tenantId === state.tenantId) return;
      state.stale = true;
      notice();
    };
    // A tab showing a side tells the others, however it got there.
    channel.postMessage({ tenantId });
    return () => {
      state.active = false;
      channel.close();
    };
  }, [tenantId, notice]);
  return null;
}

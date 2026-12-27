import 'server-only';
import { publicAgreement, type PublicAgreementType } from '@comprobify/core';
import { getRuntime } from './runtime';

type PublicText = Awaited<ReturnType<typeof publicAgreement>>;

// Public pages a crawler may hit often. A published text is kept five minutes; one not published
// yet is asked for again each time, so it shows as soon as the super admin publishes it.
const TTL_MS = 5 * 60_000;

// On globalThis, like the runtime: Next bundles routes separately.
const holder = globalThis as {
  comprobifyPublicLegal?: Partial<
    Record<PublicAgreementType, { at: number; value: NonNullable<PublicText> }>
  >;
};

// Null until a version is published and the operator's details are set (ADR-076).
export async function loadPublicLegal(type: PublicAgreementType): Promise<PublicText> {
  const { db, publicLegalParties } = await getRuntime();
  if (!publicLegalParties) return null;
  const cache = (holder.comprobifyPublicLegal ??= {});
  const cached = cache[type];
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const value = await publicAgreement(db, type, publicLegalParties);
  if (value) cache[type] = { at: Date.now(), value };
  return value;
}

// After a publish in this process; another process catches up within TTL_MS.
export function forgetPublicLegal(): void {
  holder.comprobifyPublicLegal = {};
}

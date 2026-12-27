import type { Database } from '@comprobify/db';
import { draftPrice, publishPrice, scheduledPrices, type DraftPriceInput } from '../billing';
import { Dec, type PlatformActor } from '../kernel';
import type { NotifyDeps } from '../notifications';
import { addPlanModule, getCatalog, removePlanModule, setPlanLimit } from './catalog';
import {
  LAUNCH_MODULE_PRICES,
  LAUNCH_PACK_PRICES,
  LAUNCH_PLANS,
  LAUNCH_SEAT_PRICE,
  type LaunchPlan,
} from './launch-catalog';

// `pnpm catalog:apply`: brings the database's catalog to launch-catalog.ts through the platform
// area's own functions, so every change is in the admin log and follows the editors' rules on
// notice (a removal, a lower limit or a price rise that reaches companies is dated ahead and told
// to them). Only differences are made, so running it again changes nothing.

export type CatalogChange =
  | { kind: 'MODULE_ADD'; plan: string; module: string }
  | { kind: 'MODULE_REMOVE'; plan: string; module: string }
  // `from` undefined: the plan has no such limit yet, which counts as none (0).
  | {
      kind: 'LIMIT';
      plan: string;
      feature: string;
      from: number | null | undefined;
      to: number | null;
    }
  | { kind: 'PRICE'; thing: DraftPriceInput; label: string; from: string | null; to: string }
  | { kind: 'MISSING_PLAN'; plan: string };

type CatalogState = Awaited<ReturnType<typeof getCatalog>>;

const same = (a: string | null | undefined, b: string) =>
  a != null && new Dec(a).equals(new Dec(b));

// What differs, in the order it is applied. Pure, so a dry run and the tests read it alone.
export function catalogChanges(
  state: CatalogState,
  prices: { thing: DraftPriceInput; label: string; to: string; from: string | null | undefined }[],
  plans: LaunchPlan[] = LAUNCH_PLANS,
): CatalogChange[] {
  const changes: CatalogChange[] = [];
  for (const target of plans) {
    const plan = state.plans.find((row) => row.key === target.key);
    if (!plan) {
      changes.push({ kind: 'MISSING_PLAN', plan: target.key });
      continue;
    }
    // A module leaving on a date is not in the plan for what comes next.
    const kept = plan.modules.filter((row) => !row.removesAt).map((row) => row.key);
    for (const module of target.modules)
      if (!kept.includes(module)) changes.push({ kind: 'MODULE_ADD', plan: plan.key, module });
    for (const module of kept)
      if (!target.modules.includes(module) && module !== 'INVOICING')
        changes.push({ kind: 'MODULE_REMOVE', plan: plan.key, module });
    for (const [feature, to] of Object.entries(target.limits)) {
      const row = plan.limits.find((limit) => limit.key === feature);
      // A lower limit dated ahead is where the plan is going.
      const from = row ? (row.pendingFrom ? row.pendingValue : row.value) : undefined;
      if (from !== to) changes.push({ kind: 'LIMIT', plan: plan.key, feature, from, to: to! });
    }
  }
  for (const price of prices)
    if (!same(price.from, price.to))
      changes.push({
        kind: 'PRICE',
        thing: price.thing,
        label: price.label,
        from: price.from ?? null,
        to: price.to,
      });
  return changes;
}

// Every priced thing in the catalog, each named for the report.
function launchPrices(
  state: CatalogState,
): { thing: DraftPriceInput; label: string; to: string }[] {
  const known = new Set(state.plans.map((plan) => plan.key));
  return [
    ...LAUNCH_PLANS.filter((plan) => known.has(plan.key)).map((plan) => ({
      thing: { kind: 'PLAN' as const, planKey: plan.key, amount: plan.price },
      label: `plan ${plan.key}`,
      to: plan.price,
    })),
    ...Object.entries(LAUNCH_MODULE_PRICES).map(([moduleKey, amount]) => ({
      thing: { kind: 'MODULE' as const, moduleKey, amount },
      label: `module ${moduleKey}`,
      to: amount,
    })),
    {
      thing: { kind: 'SEAT', amount: LAUNCH_SEAT_PRICE },
      label: 'extra user',
      to: LAUNCH_SEAT_PRICE,
    },
    ...Object.entries(LAUNCH_PACK_PRICES).map(([size, amount]) => ({
      thing: { kind: 'PACK' as const, packSize: Number(size), amount },
      label: `pack of ${size}`,
      to: amount,
    })),
  ];
}

export type AppliedChange = CatalogChange & { effectiveOn?: string; notice?: boolean };

// Reads, compares and applies; the caller's transaction decides whether any of it is kept.
export async function applyLaunchCatalog(
  actor: PlatformActor,
  db: Database,
  notice: NotifyDeps,
): Promise<AppliedChange[]> {
  const state = await getCatalog(actor, db);
  const wanted = launchPrices(state);
  const from = await scheduledPrices(
    actor,
    db,
    wanted.map((price) => price.thing),
  );
  const changes = catalogChanges(
    state,
    wanted.map((price, i) => ({ ...price, from: from[i] })),
  );
  const applied: AppliedChange[] = [];
  for (const change of changes) {
    if (change.kind === 'MODULE_ADD')
      await addPlanModule(actor, db, { planKey: change.plan, moduleKey: change.module });
    else if (change.kind === 'MODULE_REMOVE')
      await removePlanModule(actor, db, { planKey: change.plan, moduleKey: change.module }, notice);
    else if (change.kind === 'LIMIT')
      await setPlanLimit(
        actor,
        db,
        { planKey: change.plan, featureKey: change.feature, value: change.to },
        notice,
      );
    else if (change.kind === 'PRICE') {
      const { id } = await draftPrice(actor, db, change.thing);
      const published = await publishPrice(actor, db, { id }, notice);
      applied.push({ ...change, ...published });
      continue;
    }
    applied.push(change);
  }
  return applied;
}

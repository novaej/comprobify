# ADR-079: Replacing a Price the Same Day

## Status
Accepted

## Date
2026-12-27

## Context

A published price never changes, and two published prices for one thing can't start on the same day (ADR-027, `PRICE_DATE_TAKEN`). That keeps billing's history exact, but before launch it gets in the way. Prices are set by `pnpm catalog:apply` (ADR-077), and a price that nobody pays takes effect today. So after a run, changing a price in `launch-catalog.ts` and running the script again the same day fails, because today is taken. The same happens to the super admin who publishes a price, sees a typo, and fixes it.

## Decision

**A price published today that no company pays yet is replaced by another for the same day.** When the date is taken, `publishPrice` checks the price there: if it was published today (Ecuador time) and nobody holds the thing (`affectedBy`: no paid subscription on the plan, no active add-on of the module; nobody holds a pack), the old row becomes `REPLACED` and the new one is published in its place. Otherwise `PRICE_DATE_TAKEN` stands.

**The replaced row stays.** `REPLACED` is a status of its own: only `PUBLISHED` can become it, nothing else about the row may change, and it never changes again. The transition comes from `PRICE_TRANSITIONS` like the others (rule 17), and `app_price_frozen` allows only that move. Every read of prices takes `PUBLISHED` rows only, so a replaced price reaches no one. The platform log's `price.published` line names the replaced price (`replaced`).

## Consequences

- `pnpm catalog:apply` can be run as many times as needed before launch, the same day included.
- Once a company pays for a thing, its prices are history at once, even one published that morning.
- A pack has no holders, so a pack price published today can always be replaced that day. A purchase already made keeps its amount, which the payment holds.

## Alternatives considered

- **Date the replacement tomorrow.** Works, but the price wanted today isn't in force until then, and a third run moves it again.
- **Let the script update the published row.** Breaks the rule that a published price is history, with nothing left to show what it was.

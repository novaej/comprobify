# ADR-078: Keeping Modules Through a Plan Change

## Status
Accepted

## Date
2026-12-27

## Context

A company on an Integración plan has the API in its plan. Moving to Negocio, which lacks it, took the API away the moment the change applied, and the company's own systems, which call it, stopped working. It couldn't buy the API as an add-on beforehand either: an add-on the plan already includes is refused (ADR-072 left this open). The same happens to any module a plan has and the next one lacks, such as bulk invoicing going from Empresa to Negocio. The owner decided on 2026-12-27 that the change should offer to keep the API as an add-on, in the same payment.

Billing already charges an add-on only while the company's plan lacks its module, and an add-on can start on a date: the move to Personalizado uses that (ADR-035).

## Decision

**A plan change offers what the new plan lacks that can be kept** (`keepableModules`): modules of today's plan that the new one doesn't include, on sale and priced, and not already an add-on of the company (one it has comes along anyway). The change takes the list to keep (`keep`); left out, the API is kept and nothing else, since losing the API breaks the company's systems. A module that can't be kept is refused (`MODULE_NOT_KEEPABLE`).

**What's kept is priced with the change.** The quote counts each kept module at its add-on price (`monthlyCharge`'s `keeping`), so a change that keeps the API can become a change paid now instead of one at the period end.

**When it starts:**

- A change paid now carries the kept modules on its payment (`payments.kept_module_ids`, migration 0093). Verifying it moves the plan and then adds them as add-ons, prorated with the plan in the same payment. A module that changed since the payment was opened (already added, no longer sold) is skipped rather than failing the verification.
- A change at the period end adds them as add-ons that start that day (`applyAddModule` with a start date), so until then today's plan still includes them, and the renewal that brings the new plan charges them.
- Undoing a change due at the period end, or asking for another one, drops the add-ons it was to keep that haven't started (`applyDropKeptModules`). A change paid now drops those of a change that was due at the period end, which it replaces.

**The plan change dialog** lists what can be kept, each with its monthly price and a tick, the API ticked; ticking one prices the change again.

## Consequences

- A company leaving an Integración plan keeps its API by default, and pays for it from the day the new plan applies.
- Going from Empresa to Negocio can keep bulk invoicing, the API or the AI connection, each as an add-on.
- A kept module is an ordinary add-on afterwards: dropped like any other, and charged by every renewal.

## Alternatives considered

- **Let the company buy the add-on before changing.** Refused while the plan includes the module, and charging for something the plan already gives is wrong.
- **Keep everything by default.** Charges for modules the company may have chosen the cheaper plan to be rid of; only the API, whose loss breaks systems, is kept unasked.

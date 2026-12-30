# ADR-087: A Paid Period under Complimentary

## Status
Accepted

## Date
2026-12-30

## Context

The operator can make any company complimentary at any time (ADR-011), one that has paid for a month included. Its subscription then kept the period it had paid for, with no one to end it: the daily job skipped complimentary companies, and only a renewal, a cancellation or not paying moves a period on (ADR-032). Three things followed from that old end date:
- **The document quota never renewed.** A billed period is the quota's window until the next is paid (ADR-028), so the count went on from the paid month for good, and in time refused to issue.
- **Taking complimentary away later dunned the company** for a renewal months old: past due, then Gratis.
- **A past due company stayed blocked,** since nothing cleared its status.

It was found while testing a real card payment in production, before any company was in that state.

## Decision

**A complimentary company's paid period is closed when it ends** (`endComplimentaryPeriod`, `billing/daily.ts`). The company is then unbilled, as if it had never paid: active, on the same plan, with its quota renewing monthly from that end. Unpaid renewals and changes are cancelled. Packs, and transfers already reported, stay. A change of plan that was scheduled for the period's end is dropped, since the operator sets a complimentary company's plan.

**It is closed in two places:** by the daily job, on the day the period ends, and when complimentary is turned on, if the period is already over. That second one unblocks a past due company at once.

**A period still running is kept.** It was paid for, so taking complimentary away within it leaves the company on its plan until the end, as ADR-011 says. Closing it when complimentary is turned on would have been simpler, and would have taken those days away.

## Consequences

- Taking complimentary away after the period closed moves the company to Gratis, as for any that never paid (ADR-011).
- The daily job now also reads complimentary companies that have a period. They get no emails and no renewal.
- Extra seats bought with the period stay while the company is complimentary, as nothing is charged.

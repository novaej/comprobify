# Documentation Checklist

A change isn't done until its docs are. Update these in the same piece of work.

| Change | Update |
|---|---|
| Any user-visible or operator-visible change | `CHANGELOG.md` under Unreleased |
| Finishing a step in `NEXT_STEPS.md` | Remove it, and the milestone's section when its gate passes: only pending work stays. |
| New or changed env variable | The schema in `packages/config/src/env.ts`, `.env.example`, `docs/deployment.md`, `infra/compose.yaml` if the stack needs it |
| New log event | Its name in `LOG_EVENTS` (`packages/config/src/log-events.ts`) and its row in `docs/guides/log-events.md`, in the same change; a test checks both (ADR-061). One that needs a person also joins the **Something needs attention** alert, in Better Stack and in that guide's list |
| A new process or script that runs work outside a job | Open `withLogContext` with a fresh `traceId` for each unit of work, so its lines can be followed (ADR-062). Jobs and the work they queue need nothing |
| New command or script | `CLAUDE.md` commands, `GETTING_STARTED.md` if developers run it |
| New package, app or top-level folder | `CLAUDE.md` architecture, `docs/architecture.md` |
| A decision between real alternatives, or a pattern others will copy | A new ADR, and the index in `docs/adr/README.md` |
| Something that went wrong and could again | `CLAUDE.md` common mistakes |
| Hardening put off to later | A "Hardening backlog" section in `NEXT_STEPS.md`, added back with its first item, saying where it's recorded |
| Porting anything from the old repositories | Copy the content and its reasoning into this repo. No links or paths into the old repositories. |
| New table | Drizzle schema, migration, `docs/architecture.md` if it adds a concept |
| New job or schedule | The registry, `docs/architecture.md` if it adds a flow |
| New UI string | Both message files |
| A change to what the operator sees or does when something fails: an admin page, a log event, a job, a recovery step | The runbook it touches, `docs/runbooks/` |
| A screen, button, menu or status a user sees changes | Its page of the user guide, `apps/docs/guia/` (ADR-057) |
| New key file | `CLAUDE.md` key files |
| Deploy, infra or Docker change | `docs/deployment.md` |
| A new SRI resolution or Ficha, or a change in what Comprobify does about one | `apps/docs/guia/normativa-sri.md`, with its review date |
| SRI behaviour | `docs/domain/sri.md` (from Milestone 3) |

# ADR-075: The API's documentation on the docs site

## Status
Accepted

## Date
2026-12-26

## Context

The public API (ADR-067, ADR-071, ADR-072), its webhooks (ADR-073) and the MCP server (ADR-074) need documentation before they go on sale. The previous system had a hand-written site, Spanish first, one page per endpoint; its endpoints are gone, and hand-written pages drifted from the API they described. Every problem the API returns links its `type` to `https://docs.comprobify.com/api/errors/<CODE>`, so those pages must exist. The docs site (ADR-051) holds the user guide in Spanish (ADR-057).

Two questions: what language, and how the endpoint reference stays true.

## Decision

**Under `/api/` on the docs site, beside the guide.**
- The concept pages are in Spanish, like the guide: the introduction, authentication, issuing, limits and idempotency, webhooks, assistants (MCP), and the errors.
- The endpoint reference is in English, like the API itself: its field names, summaries and `detail` texts.

**The reference is drawn from the OpenAPI document, never written by hand.**
- `apps/docs/api/openapi.json` is a copy of `openApiDocument()`, the same document `/v1/openapi.json` serves, built from the schemas the endpoints parse (ADR-067).
- A core test fails when the copy differs from the API, and `pnpm docs:openapi` rewrites it. A change to the API can't ship with a stale reference.
- `ApiReference.vue` draws each endpoint from the copy: its scope, parameters, body fields (nested ones dotted, arrays with `[]`), answer and problems.
- The copy is committed rather than built at publish time, so the docs workflow keeps installing only the docs package.
- The copy names `https://app.comprobify.com` as its server, where `/v1` answers until the API host moves (ADR-071).
- Prettier leaves it alone: `pnpm docs:openapi` writes it, through `openApiDocsCopy()` in core.

**Every code a client meets has a page.**
- `apps/docs/api/errors.json` lists them, about fifty: access, the request, documents, and assistants. Each has its status, a title, what happened and what to do, in Spanish.
- A dynamic route builds `/api/errors/<CODE>` from that list, and `/api/errors/` lists them by group.
- The same core test holds each code's status in the file to `problemStatus`.
- A code not on the list (a business rule a client rarely meets) gets the site's not-found page. The errors page says such codes are a 422, or a 404 when they end in `_NOT_FOUND`.

**From the previous site, only its shape.** Getting started, then the errors with a page per kind, and a reference. No page about its endpoints was carried over, because none of them exist in `/v1`.

**The user guide gets two pages:** **Integraciones** (keys, webhooks, the company's assistants) and **Asistentes conectados** (connecting, the preview before each operation, disconnecting).

## Consequences

- The reference can't drift from the API, but it is only as descriptive as the schemas. Fields carry no descriptions today: the concept pages explain them with examples, and `.describe()` on a schema would reach both the reference and `/v1/openapi.json` at once.
- Adding an error code a client can meet means a line in `errors.json`, or the client gets the not-found page through the `type` link.
- When the API host moves, the docs' base URL and the copy's server change with it (NEXT_STEPS).

## Alternatives considered

- **Hand-written endpoint pages, as before:** easier to read, but they drift. They had drifted in the previous system.
- **An embedded OpenAPI viewer (Scalar, Redoc):** a large script from another origin or a heavy dependency on a static site, for what a small component does.
- **Generating the copy in the docs build from core:** the docs workflow would install the whole workspace to build a static site.
- **All Spanish, or all English:** an all-Spanish reference would need a Spanish summary for every endpoint, kept apart from the schemas. An all-English section would leave the guide's readers without the concepts in their language.

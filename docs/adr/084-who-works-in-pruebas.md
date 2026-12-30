# ADR-084: Who Works in Pruebas, and a Stale Tab

## Status
Accepted

## Date
2026-12-29

## Context

A company has two sides, its real company and its test copy (the twin, ADR-010), and every member could switch between them. The side is stored on the session (`active_tenant_id`), not per person or per company, so one person's switch never moves another. Two problems were left:

- **A member who doesn't notice they're in Pruebas.** Someone in Ventas who switched to Pruebas, or was left there, can work there all day thinking it's the real company: the invoices have no tax validity, and the clients and stock aren't the real ones. Before go-live, Pruebas is the only side and everyone works there. After go-live, practicing is for those who set the company up, or someone being trained.
- **A stale tab.** A session's side is shared by its tabs. With Producción in one tab, switching to Pruebas in another leaves the first showing Producción while its actions land in Pruebas. Worse, a tab showing Pruebas whose session moved to Producción would issue a real invoice, sent to the real SRI.

## Decision

**After go-live, Pruebas is for Owner and Admin, and the members they open it to.** The new permission `organization.use_test_copy` belongs to those two roles. Any other member works only in Producción unless an owner or admin ticks **Puede usar Pruebas** for them on **Usuarios**, for training someone new. That's `memberships.test_copy_access`, mirrored in the twin like the role. Turning it on or off is logged (`member.test_copy_access_changed`), and neither the owner nor oneself can be changed. Before go-live everyone works in Pruebas, as before. Core enforces it in three places: `resolveActor` and `switchOrganization` refuse the twin with `TEST_COPY_NOT_ALLOWED`, and `chooseActiveOrganization` moves a session from a closed twin to the real company. The switcher hides the Producción / Pruebas toggle from such a member.

**A tab knows the tenant it shows, and so does each of its actions.** The shell mounts `SideGuard` with the page's tenant, and two checks follow:
- **In the browser:** the guard wraps `window.fetch` for Next's server-action requests only (the `Next-Action` header) and adds `x-comprobify-tenant`. Next sends every action through `window.fetch` when it's called, so one wrapper covers every form. Each tab announces its tenant on a `BroadcastChannel`, so a tab of the same browser that hears another tenant marks itself stale. From then on its actions are refused before they're sent, and `useFormAction` and `useServerAction` show the **Cambiaste de empresa en otra pestaña** notice with **Actualizar**, keeping what was typed. A session belongs to one browser, so every tab that shares it hears the others.
- **On the server:** `loadShell` refuses an action whose header names another tenant than the session's (`SIDE_CHANGED`), for whatever gets past the browser.

## Consequences

- A member can't end up working in Pruebas by mistake after go-live; the owner or an admin opens it when someone needs to practice.
- An action never lands on a side or company other than the one its page showed. The browser check keeps the form; the server's refusal, rarer, reaches the error page with nothing saved.
- The platform area and the sign-in pages carry no tenant: the guard is off outside a company's pages.
- An action that moves the session itself (the switcher, going live) must not render the next page in its own response, which would still carry the old tenant. The switcher revalidates nothing, and going live returns and lets the page load the dashboard with the router, as a request of its own.
- A member with Pruebas opened whose role later gains `organization.use_test_copy` keeps the flag, unused; it applies again if the role goes back.

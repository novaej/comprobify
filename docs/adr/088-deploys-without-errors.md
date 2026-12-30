# ADR-088: Deploys without Errors for Whoever Is Working

## Status
Accepted

## Date
2026-12-30

## Context

One droplet runs one web container, so each deploy has a gap while it is replaced (ADR-048). ADR-048 took it as short, with Caddy retrying meanwhile. Neither was so:
- **Caddy never retried.** It does only when told to, so every request in the gap got a 502. One reached Sentry on 2026-12-30.
- **The gap had grown.** Until `v1.5.1`'s deploys the web stopped in a second. On 2026-12-30 it took its whole 30-second grace, twice, and Docker killed it. The gap was close to 50 seconds.

The web stops only when its open requests end. An assistant on the 2026 MCP protocol may hold one open, `subscriptions/listen`, to hear when the server's tools change. Ours said it would tell, as the SDK does by default, and kept the stream alive forever. With one open, a server that stops as Next does never stops. That matches the days: Claude's connection was in use on 2026-12-30.

## Decision

- **The MCP server says its tools don't change** (`listChanged: false`), which is true within a connection. The SDK then answers such a request and closes it.
- **Caddy holds requests while the web is away,** up to 30 seconds, trying every 250 ms. It tries again only when the connection couldn't be opened, so a request is never run twice, forms included.
- **The deploy reloads Caddy before it replaces the web,** so a change to its settings covers that same deploy.

**Running two web containers in turn** was considered: no wait at all, but both would need their database connections at once, from a budget sized for one (ADR-054), and a deploy with more steps to fail in. A wait of a few seconds is enough at this size.

## Consequences

- Someone working during a deploy waits a few seconds instead of getting an error. In a rehearsal with an 8-second gap, 600 of 1,608 requests failed before, and none after.
- If the web is really down, visitors wait up to 30 seconds before the error. `/health` waits as well, so an uptime monitor with a shorter timeout reports it as a timeout.
- The 30-second grace stays, for a long download in progress.

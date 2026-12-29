# ADR-082: Rotating AUTH_SECRET

## Status
Accepted

## Date
2026-12-29

## Context

`AUTH_SECRET` is Better Auth's secret. It signs session cookies, emailed tokens and the OAuth flow's signed queries, and Better Auth encrypts with it each account's two-step secret and backup codes (`two_factors`) and the JWT plugin's private keys (`jwks`), which sign the assistants' tokens (ADR-074). The certificate key has a rotation (ADR-052); this secret had none. Changing it made every two-step setup unreadable, so nobody with two-step could sign in, the super admin included. It couldn't be rotated after a leak without that outage.

Better Auth 1.7 accepts several secrets, each with a version number. It writes an encrypted value as `$ba$<version>$<ciphertext>` under the first one, and opens a value with the secret its version names. A value from before versions (bare hex, every value written so far) is opened with its `secret` option. Cookies and tokens are signed with the first secret only. OAuth client secrets and tokens are stored as plain hashes, so they don't depend on it.

## Decision

**Two secrets during a rotation,** as for the certificate key. `AUTH_SECRET` is current: it signs and encrypts. The optional `AUTH_SECRET_PREVIOUS` is only read. It must differ from the current one.

**The version comes from the secret,** the first 7 hex characters of its SHA-256 read as a number (`authSecretVersion`), so the environment holds only the secrets, and a value whose secret is missing names its version. `createAuth` always passes the list. Better Auth's legacy `secret` is the previous secret during a rotation and the current one otherwise, since values from before versions were written under whichever was current then.

**Re-encryption is one operator command,** `rotate-auth-secret` (`pnpm rotate:auth-secret` locally; in the worker's image on a droplet). `rotateAuthSecret` (`identity/auth-secrets.ts`) opens every two-step secret, backup-code list and JWT private key and writes it under the current secret, in one transaction, with the rows locked. A dry run unless `--commit`; it opens every value first, so a value no configured secret opens stops it with nothing written. A second run finds nothing to do. `docs/guides/auth-secret-rotation.md` is the procedure.

**Signing isn't kept across a rotation.** Better Auth checks cookies and signed tokens with the current secret only, so a rotation signs everyone out once, forgets remembered devices (their cookie is signed), and voids emailed links still unused. Keeping them would mean patching Better Auth; a sign-in once a year, or after a leak, is the cheaper price.

## Consequences

- A leaked `AUTH_SECRET` can be replaced with no lost two-step setup and no downtime beyond one sign-in.
- The first deploy with this change keeps the same secret, so nobody is signed out; values written from then on carry a version.
- Connected assistants keep working: their tokens are checked with the JWT keys, which the old secret still opens until step 2 rewrites them.
- A backup from before a rotation needs the old secret to read its two-step setups, as for the certificate key.

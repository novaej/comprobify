# Rotating AUTH_SECRET

`AUTH_SECRET` signs session cookies and tokens, and Better Auth encrypts with it each account's two-step secret and backup codes, and the private keys that sign the assistants' (MCP) tokens. This is how to change it on staging or production without breaking anyone's two-step setup. The decisions are in [ADR-082](../adr/082-auth-secret-rotation.md).

**When:** if it may have leaked (a `RUNTIME_ENV` copied somewhere it shouldn't be, a person with access leaving), and otherwise once a year.

**What it costs:** everyone is signed out once, remembered devices ask for the code again, and links already emailed (verify an email, reset a password) stop working. Two-step codes keep working, and so do connected assistants.

**What you need:** the environment's current `RUNTIME_ENV` (your copy of it), and SSH to the droplet as its deploy user.

## 1. Make the new secret current, keeping the old one readable

```bash
openssl rand -base64 48   # the new secret
```

In the environment's `RUNTIME_ENV`:
- `AUTH_SECRET` = the **new** secret;
- `AUTH_SECRET_PREVIOUS` = the **old** one, the one that was `AUTH_SECRET` until now.

```bash
gh secret set RUNTIME_ENV --env <staging|production> < ~/runtime.env && rm ~/runtime.env
```

Then deploy the running version again, so the web reads the new env:
- **Staging:** `gh workflow run deploy-staging.yml`.
- **Production:** `gh workflow run production.yml --ref vX.Y.Z`, with the tag in production now.

Everyone, you included, signs in again. Sign in with your code: it proves the old secret is still read.

## 2. Re-encrypt what is stored

On the droplet, with the stack's own env:

```bash
ssh -i ~/.ssh/comprobify_<env> <deploy user>@<droplet IP>
cd /opt/comprobify
docker compose run --rm worker node --import tsx src/rotate-auth-secret.ts           # dry run
docker compose run --rm worker node --import tsx src/rotate-auth-secret.ts --commit
```

- **The dry run** lists the encrypted values by the secret that wrote them, after opening every one, and says how many would be re-encrypted. Nothing is written.
- **The commit** rewrites them under the new secret, in one transaction: all or none.
- **Run it again:** it must say `Nothing to re-encrypt`.

If it says `Nothing was changed: Secret version <n> not found in keys`, a value was written with a secret that is neither current nor previous. Stop, and find that secret before going on.

## 3. Drop the old secret

Remove `AUTH_SECRET_PREVIOUS` from `RUNTIME_ENV`, set the secret, and deploy again as in step 1. Then sign in with your code. Nobody is signed out this time: the current secret is unchanged.

Store the new secret in your copy in place of the old one. Destroy the old secret's copies only once step 3 is deployed.

## Notes

- **Locally**, the same command runs with `pnpm rotate:auth-secret [--commit]` against the database in `.env`.
- **Values from before versions** show as `legacy (before versions)`: everything written before ADR-082. They are read with `AUTH_SECRET_PREVIOUS` during a rotation (with `AUTH_SECRET` otherwise), and step 2 rewrites them with a version.
- **Backups** taken before step 2 hold the values under the old secret. A restore of one needs it as `AUTH_SECRET_PREVIOUS` (or as `AUTH_SECRET`) until it is re-encrypted again.

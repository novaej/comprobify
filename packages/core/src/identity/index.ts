export { createAuth } from './auth';
export { authSecretVersion, rotateAuthSecret } from './auth-secrets';
export type { AuthSecretReport, AuthSecrets } from './auth-secrets';
export type { Auth, AuthEmails, AuthOptions } from './auth';
export { createRateLimiter, RATE_LIMITS } from './rate-limit';
export type { RateLimiter, RateLimitVector } from './rate-limit';
export {
  DEFAULT_IDLE_TIMEOUT_MINUTES,
  isIdle,
  isValidIdleTimeout,
  MAX_IDLE_TIMEOUT_MINUTES,
  MIN_IDLE_TIMEOUT_MINUTES,
  SESSION_LIFETIME_SECONDS,
} from './session-activity';
export {
  createIdentity,
  createVerifiedUser,
  newUserInput,
  pruneIdentityTables,
  setActiveTenant,
  setOAuthTenant,
  emailInput,
  changePasswordInput,
  resetPasswordInput,
  signInInput,
  changeNameInput,
  signUpInput,
  verifyEmailInput,
} from './service';
export type { Identity, IdentityOptions, RequestMeta, SessionState, SessionUser } from './service';
export {
  assertSuperAdmin,
  platformActorByEmail,
  resolvePlatformActor,
  setSuperAdmin,
} from './platform-actor';
export {
  ACCESS_TOKEN_SECONDS,
  ASSISTANT_SCOPES,
  authorizeAgainPath,
  authServerMetadata,
  mcpResource,
  OAUTH_PAGES,
  REFRESH_TOKEN_SECONDS,
  TENANT_CLAIM,
  verifySignedOAuthQuery,
} from './oauth';
export type { AssistantScope } from './oauth';

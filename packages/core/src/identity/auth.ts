import { schema, type IdentityDb } from '@comprobify/db';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { twoFactor } from 'better-auth/plugins';
import bcrypt from 'bcryptjs';
import type { EmailLocale } from '../email';
import { betterAuthSecrets } from './auth-secrets';
import { SESSION_LIFETIME_SECONDS, TRUSTED_DEVICE_SECONDS } from './session-activity';
import { mcpResource, oauthPlugins } from './oauth';
import { forgetTrustedDevices } from './trusted-devices';

export type AuthEmails = {
  // Both receive our page's URL, never Better Auth's own route (ADR-009).
  verification: (to: string, locale: EmailLocale, token: string) => Promise<void>;
  passwordReset: (to: string, locale: EmailLocale, token: string) => Promise<void>;
};

export type AuthOptions = {
  db: IdentityDb;
  secret: string;
  // During a rotation only: the AUTH_SECRET being replaced, still read, never written (ADR-082).
  previousSecret?: string | null | undefined;
  appUrl: string;
  // The MCP server's host when apart from the app's (ADR-071); its address is the tokens' audience.
  apiUrl?: string | null;
  emails: AuthEmails;
  // nextCookies() from the web app, so core stays framework-free.
  plugins?: BetterAuthPlugin[];
};

// Better Auth types the callback user without our extra fields.
const localeOf = (user: object): EmailLocale =>
  'locale' in user && user.locale === 'en' ? 'en' : 'es';

const isBcrypt = (hash: string) => /^\$2[aby]\$\d{2}\$/.test(hash);

export function createAuth(options: AuthOptions) {
  const { db, secret, previousSecret, appUrl, apiUrl, emails, plugins = [] } = options;
  return betterAuth({
    ...betterAuthSecrets({ current: secret, previous: previousSecret ?? undefined }),
    baseURL: appUrl,
    database: drizzleAdapter(db, {
      provider: 'pg',
      usePlural: true,
      schema: {
        users: schema.users,
        sessions: schema.sessions,
        accounts: schema.accounts,
        verifications: schema.verifications,
        twoFactors: schema.twoFactors,
        // The OAuth provider's (ADR-074); plural keys, as usePlural asks for them.
        jwkss: schema.jwks,
        oauthClients: schema.oauthClients,
        oauthResources: schema.oauthResources,
        oauthClientResources: schema.oauthClientResources,
        oauthRefreshTokens: schema.oauthRefreshTokens,
        oauthAccessTokens: schema.oauthAccessTokens,
        oauthConsents: schema.oauthConsents,
        oauthClientAssertions: schema.oauthClientAssertions,
      },
    }),
    // uuidv7() in the database (PRD section 8). Only the OAuth routes are mounted (ADR-074),
    // limited by the web's handler, so Better Auth's own rate limiter stays off.
    advanced: { database: { generateId: false }, cookiePrefix: 'comprobify' },
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    // The JWT plugin's own token route: the OAuth token endpoint is the only one.
    disabledPaths: ['/token'],
    user: {
      additionalFields: {
        locale: { type: 'string', required: false, defaultValue: 'es', input: true },
        isSuperAdmin: { type: 'boolean', required: false, defaultValue: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      // ADR-049: accounts brought from the previous system keep their bcrypt hash until the
      // next password change, which stores Better Auth's own.
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) =>
          isBcrypt(hash) ? bcrypt.compare(password, hash) : verifyPassword({ hash, password }),
      },
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      // A new password also forgets every remembered device (ADR-045).
      onPasswordReset: ({ user }) => forgetTrustedDevices(db, user.id),
      sendResetPassword: ({ user, token }) =>
        emails.passwordReset(user.email, localeOf(user), token),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 24 * 60 * 60,
      sendVerificationEmail: ({ user, token }) =>
        emails.verification(user.email, localeOf(user), token),
    },
    session: {
      expiresIn: SESSION_LIFETIME_SECONDS,
      // Only real activity extends a session, through last_activity_at (FR-USR-2).
      disableSessionRefresh: true,
      additionalFields: {
        lastActivityAt: { type: 'date', required: false, input: false },
        activeTenantId: { type: 'string', required: false, input: false },
        oauthTenantId: { type: 'string', required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: (session) =>
            Promise.resolve({ data: { ...session, lastActivityAt: new Date() } }),
        },
      },
    },
    // TOTP only (FR-USR-3). Its lockout, 10 wrong codes then 15 minutes, applies to
    // server calls too. A device the user asks to remember skips the code (ADR-045).
    plugins: [
      twoFactor({ issuer: 'Comprobify', trustDeviceMaxAge: TRUSTED_DEVICE_SECONDS }),
      ...oauthPlugins(mcpResource(appUrl, apiUrl)),
      ...plugins,
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

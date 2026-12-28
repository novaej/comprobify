import { sentryOptions as sharedOptions } from '@comprobify/config/sentry';

// The scrubber web and worker share (ADR-008).
export { scrubBreadcrumb, scrubEvent, stripQuery } from '@comprobify/config/sentry';

// A page from the build before a deploy calling a server action the new build doesn't have. The
// deployment id reloads such a page; what slips through fixes itself on the next load.
export const IGNORED_ERRORS = ['UnrecognizedActionError', /Server Action ".*" was not found/];

export const sentryOptions = (dsn: string, environment: string, release?: string) => ({
  ...sharedOptions(dsn, environment, release),
  ignoreErrors: IGNORED_ERRORS,
});

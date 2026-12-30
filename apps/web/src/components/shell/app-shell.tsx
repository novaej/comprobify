import { agreementStatus, notificationSummary } from '@comprobify/core';
import { buttonVariants } from '@comprobify/ui/components/button';
import { AlertCircle, AlertTriangle, Ban, FileText, FlaskConical } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getRuntime } from '@/server/runtime';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Banner } from '@/components/banner';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { Nav } from '@/components/shell/nav';
import { TopBar } from '@/components/shell/top-bar';
import { SkipToContent } from '@/components/skip-to-content';
import { SideGuard } from '@/components/side-guard';
import { UpdateNotice } from '@/components/update-notice';
import { sriSide, testSide } from '@/lib/test-side';
import { APP_VERSION } from '@/lib/version';
import { loadShell } from '@/server/shell';

// FR-UX-2: the sidebar layout, the sandbox banner and the certificate banner. Also used by
// the account page, which lives outside (shell) so it works before a company exists.
export async function AppShell({ locale, children }: { locale: string; children: ReactNode }) {
  const { session, organizations, active, actor, certificate } = await loadShell(locale);
  const t = await getTranslations('shell');
  const { db, agreementParties, env } = await getRuntime();
  // FR-ONB-8: only the owner can accept, so only the owner is reminded.
  const agreementsPending =
    agreementParties !== null &&
    actor.permissions.includes('organization.accept_agreements') &&
    (await agreementStatus(actor, db)).some((row) => !row.accepted);
  const tRoles = await getTranslations('roles');
  // FR-NOT-1: the bell, read with the page.
  const summary = actor.userId ? await notificationSummary(actor, db) : null;
  // Built per place: one element used twice in the tree makes React warn about keys.
  const bell = () =>
    summary ? (
      <NotificationBell
        unread={summary.unread}
        items={summary.items.map((item) => ({
          ...item,
          createdAt: item.createdAt.toISOString(),
          readAt: item.readAt?.toISOString() ?? null,
        }))}
      />
    ) : null;

  const side = testSide(active.mode, env.APP_ENV);
  const sri = sriSide(active.mode, env);
  const tSide = await getTranslations('shell.testSide');

  return (
    <>
      <SkipToContent />
      <UpdateNotice version={APP_VERSION} />
      <SideGuard tenantId={active.tenantId} />
      <div className="flex h-screen flex-col overflow-hidden">
        {/* Above everything and never scrolled away; the banner below says it to screen readers. */}
        {side && (
          <div
            aria-hidden
            className="flex h-6 shrink-0 items-center justify-center gap-1.5 bg-warning text-2xs font-semibold tracking-wide text-background uppercase"
          >
            <FlaskConical className="h-3 w-3" aria-hidden />
            {tSide(`${side}.stripe`, { sri })}
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          <Nav
            organizations={organizations.map(
              ({ realTenantId, twinTenantId, name, ruc, live, testCopy }) => ({
                realTenantId,
                twinTenantId,
                name,
                ruc,
                live,
                testCopy,
              }),
            )}
            activeRealTenantId={active.entry.realTenantId}
            mode={active.mode}
            sri={{ TEST: sriSide('TEST', env), PRODUCTION: sriSide('PRODUCTION', env) }}
            permissions={actor.permissions}
            features={actor.entitlements.features}
            isSuperAdmin={session.user.isSuperAdmin}
            version={APP_VERSION}
            bell={bell()}
            user={{
              name: session.user.name,
              email: session.user.email,
              roleLabel: tRoles(active.entry.role),
            }}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <TopBar bell={bell()} />
            <main
              id="main-content"
              // In the tab order: it scrolls, and a read-only screen may have nothing else to reach.
              tabIndex={0}
              className="relative flex-1 overflow-y-auto p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:p-8"
            >
              {active.mode === 'TEST' && (
                <Banner tone="warning" icon={FlaskConical} role="note" title={t('sandboxTitle')}>
                  {t('sandboxBody', { sri })}
                </Banner>
              )}
              {/* A company in production on a system that is not: documents go to SRI's test side, or the simulator. */}
              {active.mode === 'PRODUCTION' && env.APP_ENV !== 'production' && (
                <Banner
                  tone="warning"
                  icon={FlaskConical}
                  role="note"
                  title={t(
                    env.APP_ENV === 'local' ? 'environmentLocalTitle' : 'environmentStagingTitle',
                  )}
                >
                  {t('environmentBody', { sri })}
                </Banner>
              )}
              {/* FR-BILL-5, FR-BILL-9: core refuses the writes; this says why first. */}
              {actor.standing === 'PAST_DUE' && (
                <Banner
                  tone="danger"
                  icon={AlertCircle}
                  title={t('pastDueTitle')}
                  action={
                    actor.permissions.includes('billing.read') ? (
                      <Link
                        href="/plan"
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        {t('pastDueAction')}
                      </Link>
                    ) : undefined
                  }
                >
                  {t('pastDueBody')}
                </Banner>
              )}
              {actor.standing === 'SUSPENDED' && (
                <Banner tone="danger" icon={Ban} title={t('suspendedTitle')}>
                  {t('suspendedBody')}
                </Banner>
              )}
              {agreementsPending && (
                <Banner
                  tone="info"
                  icon={FileText}
                  title={t('agreementsTitle')}
                  action={
                    <Link
                      href="/legal"
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {t('agreementsAction')}
                    </Link>
                  }
                >
                  {t('agreementsBody')}
                </Banner>
              )}
              {certificate.state === 'expired' && (
                <Banner tone="danger" icon={AlertCircle} title={t('certificateExpiredTitle')}>
                  {t('certificateExpiredBody')}
                </Banner>
              )}
              {certificate.state === 'expiring' && (
                <Banner
                  tone="warning"
                  icon={AlertTriangle}
                  title={t('certificateExpiringTitle', { days: certificate.daysLeft })}
                >
                  {t('certificateExpiringBody')}
                </Banner>
              )}
              {children}
            </main>
          </div>
        </div>
      </div>
    </>
  );
}

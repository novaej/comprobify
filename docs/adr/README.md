# Architecture Decision Records

An ADR records a decision that is hard to reverse or not obvious from the code: its context, the choice, and the consequences. Write one when choosing between viable approaches, setting a pattern, or deciding not to do something that looks useful. Skip it for easily reversed details and routine fixes.

Status is `Proposed`, `Accepted`, `Deprecated` or `Superseded by ADR-XXX`. Accepted ADRs are not rewritten; a new ADR supersedes them.

## Template

```markdown
# ADR-XXX: Title

## Status
## Date
## Context
## Decision
## Consequences
## Alternatives considered
```

## Index

| ADR | Title | Status |
|---|---|---|
| [001](001-one-app-monorepo.md) | One app, one worker, one image, pnpm monorepo | Accepted |
| [002](002-language-runtime-versions.md) | TypeScript, Node 24, exact version pinning | Accepted |
| [003](003-database-access-and-migrations.md) | PostgreSQL 18, Drizzle, SQL migrations, two roles | Accepted |
| [004](004-fail-loud-rls.md) | Fail-loud Row-Level Security | Accepted |
| [005](005-jobs-pg-boss.md) | Jobs and schedules on pg-boss | Accepted |
| [006](006-web-design-system-i18n.md) | Next.js, ported design system, next-intl | Accepted |
| [007](007-testing-and-code-quality.md) | Testing and code quality tooling | Accepted |
| [008](008-config-and-observability.md) | Config validation, logging, Sentry | Accepted |
| [009](009-authentication.md) | Authentication with Better Auth | Accepted |
| [010](010-tenancy-and-user-context.md) | Tenancy model and the user context | Accepted |
| [011](011-plans-modules-and-entitlements.md) | Plans, modules and entitlements | Accepted |
| [012](012-money-and-sri-catalogues.md) | Money arithmetic and SRI catalogues | Accepted |
| [013](013-sri-xml-xsd-and-signature.md) | SRI XML, XSD validation and the XAdES-BES signature | Accepted |
| [014](014-sri-client-and-mock.md) | The SRI client and the mock SRI | Accepted |
| [015](015-ride-and-buyer-email.md) | The RIDE and the buyer's copy | Accepted |
| [016](016-credit-notes-and-the-balance.md) | Credit notes and the balance of an invoice | Accepted |
| [017](017-delivery-guides.md) | Delivery guides | Accepted |
| [018](018-inventory-ledger-and-costing.md) | The inventory ledger and weighted average cost | Accepted |
| [019](019-purchase-orders.md) | Purchase orders | Accepted |
| [020](020-documents-move-stock.md) | Invoices and credit notes move stock | Accepted |
| [021](021-sale-orders.md) | Sale orders | Accepted |
| [022](022-invoicing-sale-orders.md) | Invoicing a sale order | Accepted |
| [023](023-delivery-guides-of-a-sale-order.md) | The delivery guides of a sale order | Accepted |
| [024](024-receivables.md) | Receivables | Accepted |
| [025](025-master-data-at-go-live.md) | Copying master data at go-live | Accepted |
| [026](026-bulk-invoicing.md) | Bulk invoicing | Accepted |
| [027](027-prices-and-their-history.md) | Prices and their history | Accepted |
| [028](028-subscription-periods-and-the-quota.md) | Subscription periods and the quota | Accepted |
| [029](029-payments-and-their-review.md) | Payments and their review | Accepted |
| [030](030-plan-changes-seats-and-add-ons.md) | Plan changes, seats and add-ons | Accepted |
| [031](031-document-packs-and-the-write-block.md) | Document packs and the write block | Accepted |
| [032](032-the-renewal-cycle.md) | The renewal cycle | Accepted |
| [033](033-card-payments-through-payphone.md) | Card payments through Payphone | Accepted |
| [034](034-the-iva-rate-and-its-history.md) | The IVA rate and its history | Accepted |
| [035](035-personalizado-billing-and-complimentary-add-ons.md) | Personalizado billing and complimentary add-ons | Accepted |
| [036](036-the-notification-centre.md) | The notification centre | Accepted |
| [037](037-email-templates-in-the-database.md) | Email templates in the database | Accepted |
| [038](038-retention-of-technical-duplicates.md) | Retention of technical duplicates | Accepted |
| [039](039-numbering-set-where-it-is-used.md) | Numbering, set where it is used | Accepted |
| [040](040-replies-to-the-company.md) | Replies to emails sent for a company | Accepted |
| [041](041-activity-log-categories.md) | One activity log, two categories | Accepted |
| [042](042-order-invoices-at-the-warehouses-issue-point.md) | An order's invoice is issued at its warehouse's issue point | Accepted |
| [043](043-twin-reset.md) | Twin reset | Accepted |
| [044](044-ownership-transfer.md) | Ownership transfer | Accepted |
| [045](045-remembered-devices-and-idle-timeout.md) | Remembered devices and the company's idle timeout | Accepted |
| [046](046-stock-at-year-end.md) | Stock at year end | Accepted |
| [047](047-keyset-paging.md) | Keyset paging for the large lists | Accepted |
| [048](048-staging-and-production-deployment.md) | Staging and production deployment | Accepted |
| [049](049-importing-from-the-previous-system.md) | Importing from the previous system | Accepted |
| [050](050-names-without-erp.md) | Names without "erp" | Accepted |
| [051](051-release-pipeline-and-docs-site.md) | The release pipeline and the docs site | Accepted |
| [052](052-certificate-key-rotation.md) | Rotating the certificate key | Accepted |
| [053](053-the-load-test.md) | The load test | Accepted |
| [054](054-the-connection-budget.md) | The connection budget | Accepted |
| [055](055-overdue-notices-and-the-mock-through-restarts.md) | Overdue notices per company, and the mock SRI through restarts | Accepted |
| [056](056-rls-policies-the-planner-can-use.md) | RLS policies the planner can use | Accepted |
| [057](057-the-user-guide.md) | The user guide on the docs site | Accepted |
| [058](058-a-script-policy-by-nonce.md) | A script policy by nonce | Accepted |
| [059](059-sign-up-closed-until-launch.md) | Sign-up closed until launch | Accepted |
| [060](060-what-the-logs-say.md) | What the logs say | Accepted |
| [061](061-a-catalog-of-log-events.md) | A catalog of log events | Accepted |
| [062](062-following-one-action-through-the-logs.md) | Following one action through the logs | Accepted |
| [063](063-what-search-engines-see.md) | What search engines see | Accepted |
| [064](064-notifications-and-activity-pruned.md) | Notifications and activity pruned after their periods | Accepted |
| [065](065-the-email-log.md) | The email log | Accepted |
| [066](066-mailgun-delivery-webhook.md) | Mailgun's delivery webhook | Accepted |
| [067](067-the-public-api.md) | The public API | Accepted |
| [068](068-api-keys.md) | API keys | Accepted |
| [069](069-outbound-webhooks.md) | Outbound webhooks | Accepted |
| [070](070-mcp-server-and-oauth.md) | The MCP server and OAuth | Accepted |
| [071](071-the-read-api-as-built.md) | The read API, as built | Accepted |
| [072](072-issuing-through-the-api.md) | Issuing through the API, as built | Accepted |
| [073](073-outbound-webhooks-as-built.md) | Outbound webhooks, as built | Accepted |
| [074](074-mcp-server-as-built.md) | The MCP server and OAuth, as built | Accepted |
| [075](075-api-documentation.md) | The API's documentation on the docs site | Accepted |
| [076](076-public-legal-pages.md) | Publishing the legal texts, and their public pages | Accepted |
| [077](077-the-launch-catalog.md) | The launch catalog | Accepted |
| [078](078-keeping-modules-through-a-plan-change.md) | Keeping modules through a plan change | Accepted |
| [079](079-replacing-a-price-the-same-day.md) | Replacing a price the same day | Accepted |
| [080](080-removing-the-legacy-import.md) | Removing the import from the previous system | Accepted |
| [081](081-the-super-admins-remembered-device.md) | The super admin's remembered device | Accepted |
| [082](082-auth-secret-rotation.md) | Rotating AUTH_SECRET | Accepted |
| [083](083-anonymizing-a-client-or-provider.md) | Anonymizing a client or provider | Accepted |
| [084](084-who-works-in-pruebas.md) | Who works in Pruebas, and a stale tab | Accepted |
| [085](085-a-production-copy-locally.md) | A copy of production on the operator's computer | Accepted |
| [086](086-demo-data.md) | Demo data for working locally | Accepted |
| [087](087-a-paid-period-under-complimentary.md) | A paid period under complimentary | Accepted |
| [088](088-deploys-without-errors.md) | Deploys without errors for whoever is working | Accepted |

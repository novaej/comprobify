// The catalog Comprobify sells: what each plan includes, its limits and every price, before IVA.
// `pnpm catalog:apply` brings a database to it; edit here and run it again to change it. The seed
// (entitlements/catalog.ts, billing/starting-prices.ts) stays the placeholders new databases and
// the tests start from (ADR-027). Plan and module statuses (draft, coming soon, available) are
// launch decisions made in the platform area, never here. The reasoning is in the owner's pricing
// notes.

type Limits = Partial<
  Record<
    | 'DOCUMENT_QUOTA'
    | 'USERS'
    | 'MAX_BRANCHES'
    | 'MAX_ISSUE_POINTS_PER_BRANCH'
    | 'API_KEYS_MAX'
    | 'API_RATE_LIMIT'
    | 'WEBHOOK_ENDPOINTS_MAX',
    number | null
  >
>;

export type LaunchPlan = { key: string; modules: string[]; limits: Limits; price: string };

// Every SRI document type is in every plan, now and when a new one ships (coming soon until
// then, so nothing shows before it exists).
const DOCUMENTS = [
  'INVOICING',
  'CREDIT_NOTES',
  'DELIVERY_GUIDES',
  'WITHHOLDINGS',
  'PURCHASE_SETTLEMENTS',
];
const EMPRENDE = [...DOCUMENTS, 'BRANDING'];
const NEGOCIO = [...EMPRENDE, 'INVENTORY', 'PURCHASING', 'SALES'];
const EMPRESA = [
  ...NEGOCIO,
  'BULK_INVOICING',
  'ADVANCED_REPORTS',
  'API_INTEGRATION',
  'AI_ASSISTANTS',
];
const INTEGRACION = [...DOCUMENTS, 'API_INTEGRATION'];

// A paid plan can buy the API or the AI connection as add-ons, so it carries their limits.
const API_LIMITS: Limits = { API_KEYS_MAX: 5, API_RATE_LIMIT: 120, WEBHOOK_ENDPOINTS_MAX: 5 };

export const LAUNCH_PLANS: LaunchPlan[] = [
  {
    key: 'FREE',
    modules: DOCUMENTS,
    limits: { DOCUMENT_QUOTA: 15, USERS: 1, MAX_BRANCHES: 1, MAX_ISSUE_POINTS_PER_BRANCH: 1 },
    price: '0.00',
  },
  {
    key: 'STARTER',
    modules: EMPRENDE,
    limits: {
      DOCUMENT_QUOTA: 150,
      USERS: 2,
      MAX_BRANCHES: 1,
      MAX_ISSUE_POINTS_PER_BRANCH: 2,
      ...API_LIMITS,
    },
    price: '6.90',
  },
  {
    key: 'BUSINESS',
    modules: NEGOCIO,
    limits: {
      DOCUMENT_QUOTA: 600,
      USERS: 5,
      MAX_BRANCHES: 2,
      MAX_ISSUE_POINTS_PER_BRANCH: 3,
      ...API_LIMITS,
    },
    price: '19.90',
  },
  {
    key: 'ENTERPRISE',
    modules: EMPRESA,
    limits: {
      DOCUMENT_QUOTA: 3000,
      USERS: 10,
      MAX_BRANCHES: null,
      MAX_ISSUE_POINTS_PER_BRANCH: null,
      ...API_LIMITS,
    },
    price: '44.90',
  },
  ...(
    [
      ['API_500', 500, '12.90'],
      ['API_2000', 2000, '24.90'],
      ['API_10000', 10000, '69.90'],
    ] as const
  ).map(([key, documents, price]) => ({
    key,
    modules: INTEGRACION,
    limits: {
      DOCUMENT_QUOTA: documents,
      USERS: 3,
      MAX_BRANCHES: 3,
      MAX_ISSUE_POINTS_PER_BRANCH: 5,
      ...API_LIMITS,
    },
    price,
  })),
];

// Add-ons, a month. A module every plan includes needs no price here.
export const LAUNCH_MODULE_PRICES: Record<string, string> = {
  BRANDING: '2.90',
  INVENTORY: '9.90',
  PURCHASING: '7.90',
  SALES: '7.90',
  BULK_INVOICING: '9.90',
  ADVANCED_REPORTS: '9.90',
  API_INTEGRATION: '9.90',
  AI_ASSISTANTS: '4.90',
};

export const LAUNCH_SEAT_PRICE = '3.00';

// Bought once, by size.
export const LAUNCH_PACK_PRICES: Record<number, string> = {
  100: '5.00',
  500: '20.00',
  2000: '60.00',
};

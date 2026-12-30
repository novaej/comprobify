import { MEMBERSHIP_ROLES } from '@comprobify/db';

export type Role = (typeof MEMBERSHIP_ROLES)[number];
export const ROLES = MEMBERSHIP_ROLES;

export const PERMISSIONS = [
  'organization.manage',
  'organization.go_live',
  'organization.accept_agreements',
  'organization.transfer_ownership',
  'organization.reset_twin',
  // After go-live, working in Pruebas; other roles need it given per member (ADR-084).
  'organization.use_test_copy',
  'users.read',
  'users.manage',
  'billing.read',
  'billing.manage',
  'certificates.manage',
  'catalog.read',
  'catalog.manage',
  'clients.read',
  'clients.manage',
  'providers.manage',
  'sales.read',
  'sales.manage',
  'documents.read',
  'documents.issue',
  'documents.void',
  'purchasing.read',
  'purchasing.manage',
  'inventory.read',
  'inventory.adjust',
  'reports.read',
  'reports.export',
  'audit.read',
  // The second category of the activity log: what the business did (ADR-041).
  'audit.operations.read',
  // The emails sent for the company, with what they said (ADR-065).
  'emails.read',
  // Keys for the public API (ADR-068).
  'api_keys.manage',
  // Where the company's webhooks go, and their secrets (ADR-069).
  'webhooks.manage',
  // Every member's AI assistants connected to the company, and revoking them (ADR-070).
  'assistants.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const READS = PERMISSIONS.filter((permission) => permission.endsWith('.read'));

// FR-ROLE-1: fixed sets per role; custom roles are post-MVP. PRD section 3.
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  OWNER: PERMISSIONS,
  ADMIN: PERMISSIONS.filter(
    (permission) =>
      ![
        'organization.go_live',
        'organization.accept_agreements',
        'organization.transfer_ownership',
      ].includes(permission),
  ),
  SALES: [
    'catalog.read',
    'catalog.manage',
    'clients.read',
    'clients.manage',
    'sales.read',
    'sales.manage',
    'documents.read',
    'documents.issue',
    'inventory.read',
    'reports.read',
  ],
  // Retenciones and liquidaciones are documents, so this role issues too.
  PURCHASING: [
    'catalog.read',
    'providers.manage',
    'purchasing.read',
    'purchasing.manage',
    'inventory.read',
    'inventory.adjust',
    'documents.read',
    'documents.issue',
    'reports.read',
  ],
  // The accountant reads what the business did, not who signed in or changed a role.
  // Nor the emails, which hold members' and buyers' addresses and what they were told.
  ACCOUNTANT: [
    ...READS.filter((permission) => !['audit.read', 'emails.read'].includes(permission)),
    'reports.export',
  ],
  VIEWER: READS.filter(
    (permission) =>
      ![
        'users.read',
        'billing.read',
        'audit.read',
        'audit.operations.read',
        'emails.read',
      ].includes(permission),
  ),
};

export const permissionsFor = (role: Role): readonly Permission[] => ROLE_PERMISSIONS[role];

// ADR-084: after go-live, Pruebas is for the roles with organization.use_test_copy and the members
// an owner or admin opened it to. Before go-live it's the only side, so everyone works there.
export const canUseTestCopy = (role: Role, testCopyAccess: boolean): boolean =>
  testCopyAccess || permissionsFor(role).includes('organization.use_test_copy');

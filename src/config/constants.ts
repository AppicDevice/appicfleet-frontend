export const STORAGE_KEYS = {
  theme: 'fleet.theme',
  sidebarCollapsed: 'fleet.sidebar-collapsed',
  locale: 'fleet.locale',
  /** Platform operators: last selected tenant for scoped list/create APIs. */
  workingOrganizationId: 'fleet.working-organization-id',
} as const

export const AUTH_ENDPOINTS = {
  login: '/auth/login',
  logout: '/auth/logout',
  refresh: '/auth/refresh',
  me: '/auth/me',
  changePassword: '/auth/change-password',
} as const

/** API paths relative to the configured `/api/v1` base URL. */
export const API_ENDPOINTS = {
  users: '/users',
  organizations: '/organizations',
  legalEntities: '/legal-entities',
  branches: '/branches',
  addons: '/addons',
  vehicles: '/vehicles',
  customers: '/customers',
  bookings: '/bookings',
  crm: '/crm',
  contracts: '/contracts',
  invoices: '/invoices',
  payments: '/payments',
  receipts: '/receipts',
  creditNotes: '/credit-notes',
  debitNotes: '/debit-notes',
  financialAdjustments: '/financial-adjustments',
  financialOperations: '/financial-operations',
  deposits: '/deposits',
  vendors: '/vendors',
  lpos: '/lpos',
  vendorBills: '/vendor-bills',
  apPayments: '/ap-payments',
  expenses: '/expenses',
  workOrders: '/work-orders',
  serviceReminders: '/service-reminders',
  fines: '/fines',
  tolls: '/tolls',
  refunds: '/refunds',
  fineTollImports: '/fine-toll-imports',
  salik: '/salik',
  rta: '/rta',
  integrations: '/integrations',
  assistant: '/assistant',
  accounting: '/accounting',
  banking: '/banking',
  tax: '/tax',
  reporting: '',
  investors: '/investors',
  investor: '/investor',
  hr: '/hr',
  payroll: '/payroll',
  workforce: '/workforce',
  recruitment: '/recruitment',
  performance: '/performance',
  roles: '/roles',
  permissions: '/permissions',
  configuration: '/configuration',
  platform: '/platform',
} as const

export const API_DEFAULT_PAGE_SIZE = 20

/** Largest page size the API accepts; used by selector lists. */
export const API_MAX_PAGE_SIZE = 100

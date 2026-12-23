import type {
  Activity,
  AuditEvent,
  Company,
  CompanySettings,
  Contact,
  Invoice,
  Me,
  Opportunity,
  OpportunityStage,
  PaymentMethod,
  Product,
  TaxType,
  User,
} from '../../app/api';
import { getGetMeResponseMock } from '../../app/api/mocks';
import { seedActivities, seedOpportunities, seedStages, seedUsers } from './opportunities-seed';
import { seedProducts } from './products-mock';
import { seedPaymentMethods, seedTaxTypes } from './settings-seed';
import { resetTrade } from './trade-db';

/**
 * Base de datos en memoria para MSW: modo mock en desarrollo, Vitest, Storybook y E2E.
 * Imita las reglas del backend que importan a la interfaz (NIF normalizado y único por tenant).
 */
export interface MockDb {
  me: Me | null;
  companies: Company[];
  /** Versión de cada empresa para If-Match, y su historial del más reciente al más antiguo (paso 1.10). */
  companyVersions: Record<string, number>;
  companyHistory: Record<string, AuditEvent[]>;
  contacts: Contact[];
  contactVersions: Record<string, number>;
  /** Ajustes de la empresa (paso 1.9) con su versión para If-Match y su historial, del más reciente al más antiguo. */
  settings: CompanySettings;
  settingsVersion: number;
  settingsHistory: AuditEvent[];
  /** Tipos impositivos y formas de pago (paso 1.12), con la versión de cada uno para If-Match. */
  taxTypes: TaxType[];
  taxTypeVersions: Record<string, number>;
  paymentMethods: PaymentMethod[];
  paymentMethodVersions: Record<string, number>;
  /** Catálogo (paso 1.11) con la versión de cada producto para If-Match. */
  products: Product[];
  productVersions: Record<string, number>;
  /** Facturas (pasos 1.13 a 1.21), su versión, el contador de cada serie y año y los correos enviados. */
  invoices: Invoice[];
  invoiceVersions: Record<string, number>;
  invoiceCounters: Record<string, number>;
  sentMails: { to: string; number: string }[];
  /** Usuarios del tenant, etapas del embudo (con la versión de la lista) y oportunidades (paso 2.5). */
  users: User[];
  opportunityStages: OpportunityStage[];
  opportunityStagesVersion: number;
  opportunities: Opportunity[];
  /** Actividades (paso 2.7). */
  activities: Activity[];
}

/** Identificadores fijos: los tests y el E2E navegan a /empresas/<id>. */
export const ACME_ID = '0b6f1c3e-9a43-4d0e-8f1e-7f6a2b1c9d10';

const seedCompanies = (): Company[] => [
  {
    ...company('Acme Ibérica S.L.', 'B12345674', '2026-11-24T09:30:00Z'),
    id: ACME_ID,
    tradeName: 'Acme',
    email: 'facturas@acme.test',
    phone: '961 00 00 00',
    address: {
      line1: 'Calle Mayor 1',
      postalCode: '46001',
      city: 'Valencia',
      province: 'Valencia',
      country: 'ES',
    },
    creditLimit: { amount: '10000.00', currency: 'EUR' },
  },
  company('Globex Levante S.A.', 'A58818501', '2026-11-23T16:05:00Z'),
  company('Talleres Ebro S.L.', 'B50000009', '2026-11-20T11:12:00Z'),
  {
    ...company('Construcciones Duero S.A.', 'A47000005', '2026-11-18T08:45:00Z'),
    isSupplier: true,
  },
  {
    ...company('Distribuciones Turia S.L.', 'B46000006', '2026-11-12T17:20:00Z'),
    email: 'pedidos@turia.test',
    isSupplier: true,
  },
];

const seedContacts = (): Contact[] => [
  contact(ACME_ID, 'Lucía', 'Serrano', 'Responsable de administración', 'billing'),
  contact(ACME_ID, 'Pablo', 'Arnau', 'Director de planta', 'decision_maker'),
];

const seedCompanyHistory = (): Record<string, AuditEvent[]> => ({
  [ACME_ID]: [
    {
      id: '3',
      occurredAt: '2026-11-24T10:21:00Z',
      action: 'updated',
      actor: { id: 'user-ana', name: 'Ana García' },
      changes: [{ field: 'address.city', from: 'Paterna', to: 'Valencia' }],
    },
    {
      id: '1',
      occurredAt: '2026-11-24T09:30:00Z',
      action: 'created',
      actor: { id: 'user-ana', name: 'Ana García' },
      changes: [],
    },
  ],
});

const seedSettings = (): CompanySettings => ({
  legalName: 'Acme Ibérica S.L.',
  tradeName: 'Acme',
  taxId: 'B12345674',
  address: {
    line1: 'Calle Mayor 1',
    postalCode: '46001',
    city: 'Valencia',
    province: 'Valencia',
    country: 'ES',
  },
  email: 'facturas@acme.test',
  phone: '+34 961 000 000',
  fiscalYearStartMonth: 1,
  timeZone: 'Europe/Madrid',
  language: 'es',
});

const seedSettingsHistory = (): AuditEvent[] => [
  {
    id: '2',
    occurredAt: '2026-11-24T17:05:00Z',
    action: 'updated',
    actor: { id: 'user-ana', name: 'Ana García' },
    changes: [{ field: 'legalName', from: 'Acme', to: 'Acme Ibérica S.L.' }],
  },
  { id: '1', occurredAt: '2026-11-20T09:00:00Z', action: 'created', changes: [] },
];

export const db: MockDb = {
  me: getGetMeResponseMock(),
  companies: seedCompanies(),
  companyVersions: {},
  companyHistory: seedCompanyHistory(),
  contacts: seedContacts(),
  contactVersions: {},
  settings: seedSettings(),
  settingsVersion: 1,
  settingsHistory: seedSettingsHistory(),
  taxTypes: seedTaxTypes(),
  taxTypeVersions: {},
  paymentMethods: seedPaymentMethods(),
  paymentMethodVersions: {},
  products: seedProducts(),
  productVersions: {},
  invoices: [],
  invoiceVersions: {},
  invoiceCounters: {},
  sentMails: [],
  users: seedUsers(),
  opportunityStages: seedStages(),
  opportunityStagesVersion: 0,
  opportunities: seedOpportunities(),
  activities: seedActivities(),
};

/** Vuelve al estado inicial (entre tests). */
export function resetDb(overrides: Partial<MockDb> = {}): void {
  db.me = getGetMeResponseMock();
  db.companies = seedCompanies();
  db.companyVersions = {};
  db.companyHistory = seedCompanyHistory();
  db.contacts = seedContacts();
  db.contactVersions = {};
  db.settings = seedSettings();
  db.settingsVersion = 1;
  db.settingsHistory = seedSettingsHistory();
  db.taxTypes = seedTaxTypes();
  db.taxTypeVersions = {};
  db.paymentMethods = seedPaymentMethods();
  db.paymentMethodVersions = {};
  db.products = seedProducts();
  db.productVersions = {};
  db.invoices = [];
  db.invoiceVersions = {};
  db.invoiceCounters = {};
  db.sentMails = [];
  db.users = seedUsers();
  db.opportunityStages = seedStages();
  db.opportunityStagesVersion = 0;
  db.opportunities = seedOpportunities();
  db.activities = seedActivities();
  Object.assign(db, overrides);
  resetTrade();
}

export function company(name: string, taxId: string, createdAt: string): Company {
  return {
    id: crypto.randomUUID(),
    name,
    taxId,
    address: { country: 'ES' },
    isCustomer: true,
    isSupplier: false,
    createdAt,
    updatedAt: createdAt,
  };
}

export function contact(
  companyId: string,
  firstName: string,
  lastName: string | null,
  jobTitle: string | null,
  role: Contact['role'],
): Contact {
  const now = '2026-11-24T09:30:00Z';
  return {
    id: crypto.randomUUID(),
    companyId,
    firstName,
    lastName,
    jobTitle,
    email: `${firstName.toLowerCase()}@acme.test`,
    role,
    createdAt: now,
    updatedAt: now,
  };
}

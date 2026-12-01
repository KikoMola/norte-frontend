import type { Activity, Opportunity, OpportunityStage, User } from '../../app/api';

/** Mismo id que ACME_ID de db.ts; aquí sin importarlo, porque db.ts importa este fichero. */
const ACME_ID = '0b6f1c3e-9a43-4d0e-8f1e-7f6a2b1c9d10';

/** El usuario del /me de los mocks (ejemplo MeAna del contrato) y una compañera. */
export const ANA_ID = 'b7470b47-3687-4ad2-bc0a-d67c970118a3';
export const JAVIER_ID = 'user-javier';

export const STAGE_IDS = [
  '5a9e0000-0000-4000-8000-000000000001',
  '5a9e0000-0000-4000-8000-000000000002',
  '5a9e0000-0000-4000-8000-000000000003',
  '5a9e0000-0000-4000-8000-000000000004',
] as const;

/** Oportunidad fija para los tests: abierta, de Acme, en Negociación. */
export const PRESSES_ID = '0e900000-0000-4000-8000-000000000001';

export function seedUsers(): User[] {
  return [
    { id: ANA_ID, username: 'ana', name: 'Ana Acme', email: 'ana@acme.test' },
    { id: JAVIER_ID, username: 'javier', name: 'Javier Ruiz', email: 'javier@acme.test' },
  ];
}

export function seedStages(): OpportunityStage[] {
  const names = ['Calificación', 'Propuesta enviada', 'Negociación', 'Pendiente de firma'];
  const probabilities = [10, 30, 60, 80];
  return STAGE_IDS.map((id, index) => ({
    id,
    name: names[index],
    probability: probabilities[index],
    openCount: 0,
  }));
}

/** Embudo de ejemplo: tres abiertas de Acme y otras empresas, y una ganada este mes. */
export function seedOpportunities(): Opportunity[] {
  const stages = seedStages();
  const make = (
    id: string,
    title: string,
    amount: string,
    stage: number,
    expectedCloseDate: string,
    ownerId = ANA_ID,
  ): Opportunity => ({
    id,
    title,
    companyId: ACME_ID,
    companyName: 'Acme Ibérica S.L.',
    contactId: null,
    contactName: null,
    amount: { amount, currency: 'EUR' },
    probability: stages[stage].probability,
    weightedAmount: { amount: '0', currency: 'EUR' },
    expectedCloseDate,
    ownerId,
    ownerName: '',
    stageId: stages[stage].id,
    stageName: '',
    status: 'open',
    version: 0,
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
  });
  return [
    make(PRESSES_ID, 'Renovación de prensas, línea 2', '18400.00', 2, '2026-12-15'),
    make(
      '0e900000-0000-4000-8000-000000000002',
      'Mantenimiento anual 2027',
      '6200.00',
      1,
      '2026-12-20',
    ),
    make(
      '0e900000-0000-4000-8000-000000000003',
      'Revisión de compresores',
      '3400.00',
      0,
      '2027-01-12',
      JAVIER_ID,
    ),
  ];
}

/** Actividad fija para los tests: pendiente hoy a las 10:00, de Acme y de la renovación de prensas. */
export const CALL_ID = '0ac70000-0000-4000-8000-000000000001';

/** Agenda de ejemplo relativa a hoy: una llamada hoy, una tarea atrasada de ayer y un email ya hecho. */
export function seedActivities(): Activity[] {
  const at = (days: number, hours: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    date.setHours(hours, 0, 0, 0);
    return date.toISOString();
  };
  const base = {
    ownerId: ANA_ID,
    ownerName: 'Ana Acme',
    companyId: ACME_ID,
    companyName: 'Acme Ibérica S.L.',
    version: 0,
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
  };
  return [
    {
      ...base,
      id: CALL_ID,
      kind: 'call',
      subject: 'Llamar a Lucía por la propuesta',
      dueAt: at(0, 10),
      opportunityId: PRESSES_ID,
      opportunityTitle: 'Renovación de prensas, línea 2',
      done: false,
    },
    {
      ...base,
      id: '0ac70000-0000-4000-8000-000000000002',
      kind: 'task',
      subject: 'Preparar la oferta de mantenimiento',
      dueAt: at(-1, 16),
      done: false,
    },
    {
      ...base,
      id: '0ac70000-0000-4000-8000-000000000003',
      kind: 'email',
      subject: 'Enviar el catálogo',
      dueAt: at(0, 8),
      done: true,
      doneAt: at(0, 8),
    },
  ];
}

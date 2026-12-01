import { HttpResponse, http } from 'msw';

import type {
  Opportunity,
  OpportunityFigures,
  OpportunityInput,
  OpportunityLoss,
  OpportunityStageListInput,
  OpportunitySummary,
  Problem,
  ValidationError,
} from '../../app/api';
import { db } from './db';

export { ANA_ID, JAVIER_ID, PRESSES_ID, STAGE_IDS } from './opportunities-seed';

/**
 * Calcula los campos derivados (nombres y ponderado) como el backend. Solo al responder: la siembra no puede leer
 * `db`, que la importa.
 */
function fill(opportunity: Opportunity): Opportunity {
  const stage = db.opportunityStages.find((candidate) => candidate.id === opportunity.stageId);
  const company = db.companies.find((candidate) => candidate.id === opportunity.companyId);
  const contact = opportunity.contactId
    ? db.contacts.find((candidate) => candidate.id === opportunity.contactId)
    : undefined;
  const owner = db.users.find((user) => user.id === opportunity.ownerId);
  const cents = Math.round(Number(opportunity.amount.amount) * opportunity.probability);
  return {
    ...opportunity,
    stageName: stage?.name ?? '',
    companyName: company?.name ?? opportunity.companyName,
    contactName: contact ? [contact.firstName, contact.lastName].filter(Boolean).join(' ') : null,
    ownerName: owner?.name ?? '',
    weightedAmount: { amount: (cents / 100).toFixed(2), currency: 'EUR' },
  };
}

const API = '/api/v1';

function problem(status: number, code: string, title: string, errors?: ValidationError[]) {
  const body: Problem = {
    type: `https://norte.dev/problems/${code.replace(/[._]/g, '-')}`,
    title,
    status,
    code,
    traceId: '00000000000000000000000000000000',
    ...(errors ? { errors } : {}),
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

const etag = (opportunity: Opportunity) => `"${opportunity.version}"`;
const respond = (opportunity: Opportunity, status = 200) =>
  HttpResponse.json(fill(opportunity), { status, headers: { ETag: etag(opportunity) } });
const stagesEtag = () => `"${db.opportunityStagesVersion}"`;

function stageList() {
  return {
    items: db.opportunityStages.map((stage) => ({
      ...stage,
      openCount: db.opportunities.filter(
        (opportunity) => opportunity.stageId === stage.id && opportunity.status === 'open',
      ).length,
    })),
  };
}

function validate(body: OpportunityInput): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!body.title?.trim()) {
    errors.push({ field: 'title', code: 'required' });
  }
  if (!db.companies.some((company) => company.id === body.companyId)) {
    errors.push({ field: 'companyId', code: 'opportunity.company.invalid' });
  } else if (
    body.contactId &&
    !db.contacts.some(
      (contact) => contact.id === body.contactId && contact.companyId === body.companyId,
    )
  ) {
    errors.push({ field: 'contactId', code: 'opportunity.contact.invalid' });
  }
  if (!body.amount?.amount || Number(body.amount.amount) < 0) {
    errors.push({ field: 'amount', code: 'required' });
  }
  if (!body.expectedCloseDate) {
    errors.push({ field: 'expectedCloseDate', code: 'required' });
  }
  if (!db.users.some((user) => user.id === body.ownerId)) {
    errors.push({ field: 'ownerId', code: 'opportunity.owner.invalid' });
  }
  if (!db.opportunityStages.some((stage) => stage.id === body.stageId)) {
    errors.push({ field: 'stageId', code: 'opportunity.stage.invalid' });
  }
  return errors;
}

function figures(list: Opportunity[]): OpportunityFigures {
  const cents = list.reduce((sum, item) => sum + Math.round(Number(item.amount.amount) * 100), 0);
  const weighted = list.reduce(
    (sum, item) => sum + Number(item.amount.amount) * item.probability,
    0,
  );
  return {
    count: list.length,
    amount: { amount: (cents / 100).toFixed(2), currency: 'EUR' },
    weightedAmount: { amount: (Math.round(weighted) / 100).toFixed(2), currency: 'EUR' },
  };
}

const thisMonth = (instant: string | null | undefined) =>
  !!instant && instant.slice(0, 7) === new Date().toISOString().slice(0, 7);

/** Busca la oportunidad y comprueba su If-Match; devuelve la respuesta de error si no vale. */
function guarded(
  request: Request,
  id: string,
): { opportunity: Opportunity } | { error: ReturnType<typeof problem> } {
  const opportunity = db.opportunities.find((candidate) => candidate.id === id);
  if (!opportunity) {
    return { error: problem(404, 'opportunity.not_found', 'No existe la oportunidad') };
  }
  if (request.headers.get('If-Match') !== etag(opportunity)) {
    return { error: problem(412, 'precondition_failed', 'La oportunidad ha cambiado') };
  }
  return { opportunity };
}

function save(updated: Opportunity) {
  const saved = { ...updated, version: updated.version + 1, updatedAt: new Date().toISOString() };
  db.opportunities = db.opportunities.map((item) => (item.id === saved.id ? saved : item));
  return respond(saved);
}

export const opportunityHandlers = [
  http.get(`${API}/users`, () => HttpResponse.json({ items: db.users })),

  http.get(`${API}/opportunities/summary`, ({ request }) => {
    const ownerId = new URL(request.url).searchParams.get('ownerId');
    const mine = db.opportunities.filter((item) => !ownerId || item.ownerId === ownerId);
    const open = mine.filter((item) => item.status === 'open');
    const summary: OpportunitySummary = {
      stages: db.opportunityStages.map((stage) => ({
        stageId: stage.id,
        stageName: stage.name,
        ...figures(open.filter((item) => item.stageId === stage.id)),
      })),
      open: figures(open),
      wonThisMonth: figures(
        mine.filter((item) => item.status === 'won' && thisMonth(item.closedAt)),
      ),
      lostThisMonth: figures(
        mine.filter((item) => item.status === 'lost' && thisMonth(item.closedAt)),
      ),
    };
    return HttpResponse.json(summary);
  }),

  http.get(`${API}/opportunities`, ({ request }) => {
    const params = new URL(request.url).searchParams;
    const status = params.get('status') ?? 'open';
    const q = params.get('q')?.toLowerCase();
    const limit = Number(params.get('limit') ?? 25);
    const offset = Number(params.get('cursor') ?? 0);
    const matching = db.opportunities
      .map(fill)
      .filter((item) => status === 'all' || item.status === status)
      .filter((item) => !params.get('stageId') || item.stageId === params.get('stageId'))
      .filter((item) => !params.get('companyId') || item.companyId === params.get('companyId'))
      .filter((item) => !params.get('ownerId') || item.ownerId === params.get('ownerId'))
      .filter(
        (item) =>
          !q || item.title.toLowerCase().includes(q) || item.companyName.toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          a.expectedCloseDate.localeCompare(b.expectedCloseDate) || a.id.localeCompare(b.id),
      );
    const page = matching.slice(offset, offset + limit);
    const hasNext = offset + limit < matching.length;
    return HttpResponse.json({
      items: page,
      pageInfo: { hasNext, nextCursor: hasNext ? String(offset + limit) : null },
    });
  }),

  http.post(`${API}/opportunities`, async ({ request }) => {
    const body = (await request.json()) as OpportunityInput;
    const errors = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const stage = db.opportunityStages.find((candidate) => candidate.id === body.stageId)!;
    const now = new Date().toISOString();
    const created = fill({
      id: crypto.randomUUID(),
      title: body.title.trim(),
      companyId: body.companyId,
      companyName: '',
      contactId: body.contactId ?? null,
      amount: body.amount,
      probability: body.probability ?? stage.probability,
      weightedAmount: body.amount,
      expectedCloseDate: body.expectedCloseDate,
      ownerId: body.ownerId,
      ownerName: '',
      stageId: body.stageId,
      stageName: '',
      status: 'open',
      description: body.description ?? null,
      version: 0,
      createdAt: now,
      updatedAt: now,
    });
    db.opportunities = [...db.opportunities, created];
    return respond(created, 201);
  }),

  http.get(`${API}/opportunities/:id`, ({ params }) => {
    const found = db.opportunities.find((item) => item.id === params['id']);
    return found ? respond(found) : problem(404, 'opportunity.not_found', 'No existe');
  }),

  http.put(`${API}/opportunities/:id`, async ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    if (result.opportunity.status !== 'open') {
      return problem(409, 'opportunity.closed', 'La oportunidad está cerrada');
    }
    const body = (await request.json()) as OpportunityInput;
    const errors = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const stage = db.opportunityStages.find((candidate) => candidate.id === body.stageId)!;
    return save({
      ...result.opportunity,
      ...body,
      title: body.title.trim(),
      contactId: body.contactId ?? null,
      probability: body.probability ?? stage.probability,
      description: body.description ?? null,
    });
  }),

  http.post(`${API}/opportunities/:id/move`, async ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    if (result.opportunity.status !== 'open') {
      return problem(409, 'opportunity.closed', 'La oportunidad está cerrada');
    }
    const { stageId } = (await request.json()) as { stageId: string };
    const stage = db.opportunityStages.find((candidate) => candidate.id === stageId);
    if (!stage) {
      return problem(422, 'validation', 'Datos no válidos', [
        { field: 'stageId', code: 'opportunity.stage.invalid' },
      ]);
    }
    return save({ ...result.opportunity, stageId, probability: stage.probability });
  }),

  http.post(`${API}/opportunities/:id/win`, async ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    if (result.opportunity.status !== 'open') {
      return problem(409, 'opportunity.closed', 'La oportunidad está cerrada');
    }
    const body = (await request.json().catch(() => ({}))) as { note?: string | null };
    return save({
      ...result.opportunity,
      status: 'won',
      probability: 100,
      closedAt: new Date().toISOString(),
      closeNote: body.note ?? null,
    });
  }),

  http.post(`${API}/opportunities/:id/lose`, async ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    if (result.opportunity.status !== 'open') {
      return problem(409, 'opportunity.closed', 'La oportunidad está cerrada');
    }
    const body = (await request.json()) as OpportunityLoss;
    return save({
      ...result.opportunity,
      status: 'lost',
      probability: 0,
      closedAt: new Date().toISOString(),
      lossReason: body.reason,
      closeNote: body.note ?? null,
    });
  }),

  http.post(`${API}/opportunities/:id/reopen`, ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    if (result.opportunity.status === 'open') {
      return problem(409, 'opportunity.not_closed', 'Ya está abierta');
    }
    const stage = db.opportunityStages.find((item) => item.id === result.opportunity.stageId);
    return save({
      ...result.opportunity,
      status: 'open',
      probability: stage?.probability ?? 0,
      closedAt: null,
      lossReason: null,
      closeNote: null,
    });
  }),

  http.get(`${API}/opportunities/:id/history`, () =>
    HttpResponse.json({ items: [], pageInfo: { hasNext: false, nextCursor: null } }),
  ),

  http.get(`${API}/settings/opportunity-stages`, () =>
    HttpResponse.json(stageList(), { headers: { ETag: stagesEtag() } }),
  ),

  http.put(`${API}/settings/opportunity-stages`, async ({ request }) => {
    if (request.headers.get('If-Match') !== stagesEtag()) {
      return problem(412, 'precondition_failed', 'Las etapas han cambiado');
    }
    const body = (await request.json()) as OpportunityStageListInput;
    const errors: ValidationError[] = [];
    body.items.forEach((item, index) => {
      if (!item.name?.trim()) {
        errors.push({ field: `items[${index}].name`, code: 'required' });
      }
    });
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const kept = new Set(body.items.map((item) => item.id).filter(Boolean));
    const removedWithOpen = db.opportunityStages.find(
      (stage) =>
        !kept.has(stage.id) &&
        db.opportunities.some((item) => item.stageId === stage.id && item.status === 'open'),
    );
    if (removedWithOpen) {
      return problem(409, 'opportunity_stage.in_use', 'La etapa tiene oportunidades abiertas');
    }
    db.opportunityStages = body.items.map((item) => ({
      id: item.id ?? crypto.randomUUID(),
      name: item.name.trim(),
      probability: item.probability,
      openCount: 0,
    }));
    db.opportunityStagesVersion += 1;
    return HttpResponse.json(stageList(), { headers: { ETag: stagesEtag() } });
  }),
];

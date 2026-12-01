import { HttpResponse, http } from 'msw';

import type { Activity, ActivityInput, Problem, ValidationError } from '../../app/api';
import { db } from './db';

export { CALL_ID } from './opportunities-seed';

const API = '/api/v1/activities';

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

const etag = (activity: Activity) => `"${activity.version}"`;
const respond = (activity: Activity, status = 200) =>
  HttpResponse.json(fill(activity), { status, headers: { ETag: etag(activity) } });

/** Nombres de lo relacionado, como el backend. */
function fill(activity: Activity): Activity {
  const company = db.companies.find((item) => item.id === activity.companyId);
  const contact = db.contacts.find((item) => item.id === activity.contactId);
  const opportunity = db.opportunities.find((item) => item.id === activity.opportunityId);
  const owner = db.users.find((item) => item.id === activity.ownerId);
  return {
    ...activity,
    companyName: company?.name ?? null,
    contactName: contact ? [contact.firstName, contact.lastName].filter(Boolean).join(' ') : null,
    opportunityTitle: opportunity?.title ?? null,
    ownerName: owner?.name ?? activity.ownerName,
  };
}

/** Día local de un instante, como lo interpreta el backend con la zona de la empresa. */
const day = (instant: string) => {
  const date = new Date(instant);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

function validate(body: ActivityInput): { errors: ValidationError[]; companyId: string | null } {
  const errors: ValidationError[] = [];
  if (!body.subject?.trim()) {
    errors.push({ field: 'subject', code: 'required' });
  }
  if (!db.users.some((user) => user.id === body.ownerId)) {
    errors.push({ field: 'ownerId', code: 'activity.owner.invalid' });
  }
  let companyId = body.companyId ?? null;
  if (body.opportunityId) {
    const opportunity = db.opportunities.find((item) => item.id === body.opportunityId);
    companyId ??= opportunity?.companyId ?? null;
  }
  if (!companyId && !body.contactId && !body.opportunityId) {
    errors.push({ field: 'companyId', code: 'activity.link.required' });
  }
  return { errors, companyId };
}

function guarded(request: Request, id: string) {
  const activity = db.activities.find((item) => item.id === id);
  if (!activity) {
    return { error: problem(404, 'activity.not_found', 'No existe la actividad') };
  }
  if (request.headers.get('If-Match') !== etag(activity)) {
    return { error: problem(412, 'precondition_failed', 'La actividad ha cambiado') };
  }
  return { activity };
}

function save(updated: Activity) {
  const saved = { ...updated, version: updated.version + 1, updatedAt: new Date().toISOString() };
  db.activities = db.activities.map((item) => (item.id === saved.id ? saved : item));
  return respond(saved);
}

export const activityHandlers = [
  http.get(API, ({ request }) => {
    const params = new URL(request.url).searchParams;
    const status = params.get('status') ?? 'pending';
    const limit = Number(params.get('limit') ?? 25);
    const offset = Number(params.get('cursor') ?? 0);
    const from = params.get('dueFrom');
    const to = params.get('dueTo');
    const matching = db.activities
      .filter((item) => status === 'all' || item.done === (status === 'done'))
      .filter((item) => !params.get('ownerId') || item.ownerId === params.get('ownerId'))
      .filter((item) => !params.get('companyId') || item.companyId === params.get('companyId'))
      .filter(
        (item) =>
          !params.get('opportunityId') || item.opportunityId === params.get('opportunityId'),
      )
      .filter((item) => !from || day(item.dueAt) >= from)
      .filter((item) => !to || day(item.dueAt) <= to)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.id.localeCompare(b.id))
      .map(fill);
    const page = matching.slice(offset, offset + limit);
    const hasNext = offset + limit < matching.length;
    return HttpResponse.json({
      items: page,
      pageInfo: { hasNext, nextCursor: hasNext ? String(offset + limit) : null },
    });
  }),

  http.post(API, async ({ request }) => {
    const body = (await request.json()) as ActivityInput;
    const { errors, companyId } = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    const now = new Date().toISOString();
    const created: Activity = {
      id: crypto.randomUUID(),
      kind: body.kind,
      subject: body.subject.trim(),
      notes: body.notes ?? null,
      dueAt: body.dueAt,
      remindAt: body.remindAt ?? null,
      ownerId: body.ownerId,
      ownerName: '',
      companyId,
      contactId: body.contactId ?? null,
      opportunityId: body.opportunityId ?? null,
      done: false,
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.activities = [...db.activities, created];
    return respond(created, 201);
  }),

  http.get(`${API}/:id`, ({ params }) => {
    const found = db.activities.find((item) => item.id === params['id']);
    return found ? respond(found) : problem(404, 'activity.not_found', 'No existe');
  }),

  http.put(`${API}/:id`, async ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    const body = (await request.json()) as ActivityInput;
    const { errors, companyId } = validate(body);
    if (errors.length) {
      return problem(422, 'validation', 'Datos no válidos', errors);
    }
    return save({
      ...result.activity!,
      ...body,
      subject: body.subject.trim(),
      companyId,
      remindAt: body.remindAt ?? null,
    });
  }),

  http.delete(`${API}/:id`, ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    db.activities = db.activities.filter((item) => item.id !== params['id']);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${API}/:id/complete`, ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    return save({ ...result.activity!, done: true, doneAt: new Date().toISOString() });
  }),

  http.post(`${API}/:id/reopen`, ({ request, params }) => {
    const result = guarded(request, params['id'] as string);
    if ('error' in result) {
      return result.error;
    }
    return save({ ...result.activity!, done: false, doneAt: null });
  }),
];

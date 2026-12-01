import { TestBed } from '@angular/core/testing';
import { HttpResponse, http } from 'msw';

import { ACME_ID, db } from '../../../testing/msw/db';
import { ANA_ID, PRESSES_ID, STAGE_IDS } from '../../../testing/msw/opportunities-mock';
import { server } from '../../../testing/msw/server';
import { provideTestApp, settle } from '../../../testing/providers';
import { Session } from '../../core/auth/session';
import { Toasts } from '../../ui/toast/toast';
import { OpportunityStagesPage } from '../settings/opportunity-stages-page';
import { OpportunitiesPage } from './opportunities-page';
import { OpportunityFormPage } from './opportunity-form-page';
import { OpportunityPage } from './opportunity-page';

async function render<T>(component: new () => T, inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    imports: [component],
    providers: provideTestApp([
      { path: 'oportunidades', children: [{ path: '**', children: [] }] },
    ]),
  });
  await TestBed.inject(Session).load();
  const fixture = TestBed.createComponent(component);
  Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
  await settle(fixture);
  return fixture;
}

const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

function type(element: HTMLElement, selector: string, value: string) {
  const input = element.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

describe('OpportunitiesPage (embudo)', () => {
  it('paints one column per stage plus the won ones, with counts and the funnel summary', async () => {
    const fixture = await render(OpportunitiesPage);
    const element = fixture.nativeElement as HTMLElement;
    const columns = [...element.querySelectorAll('app-kanban section')];
    expect(columns.map((column) => column.getAttribute('aria-label'))).toEqual([
      'Calificación',
      'Propuesta enviada',
      'Negociación',
      'Pendiente de firma',
      'Ganadas este mes',
    ]);
    expect(text(columns[2]!)).toContain('Renovación de prensas, línea 2');
    expect(text(element.querySelector('app-page-header'))).toContain('3 abiertas por');
  });

  it('moves a card with the keyboard, saves the new stage and announces it', async () => {
    const fixture = await render(OpportunitiesPage);
    const element = fixture.nativeElement as HTMLElement;
    const handle = element.querySelector<HTMLButtonElement>(`[data-move="${PRESSES_ID}"]`)!;
    expect(handle.getAttribute('aria-label')).toBe(
      'Mover Renovación de prensas, línea 2, en Negociación',
    );

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle(fixture);

    const moved = db.opportunities.find((deal) => deal.id === PRESSES_ID)!;
    expect(moved.stageId).toBe(STAGE_IDS[3]);
    expect(moved.probability).toBe(80);
    const target = element.querySelector(`section[data-column="${STAGE_IDS[3]}"]`)!;
    expect(text(target)).toContain('Renovación de prensas, línea 2');
    expect(text(element.querySelector('[aria-live]'))).toBe(
      'Renovación de prensas, línea 2, movida a Pendiente de firma',
    );
  });

  it('chains two quick moves of the same card instead of failing on its own If-Match', async () => {
    const compressors = '0e900000-0000-4000-8000-000000000003';
    const fixture = await render(OpportunitiesPage);
    const element = fixture.nativeElement as HTMLElement;
    const press = () =>
      element
        .querySelector(`[data-move="${compressors}"]`)!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    press();
    await fixture.whenStable();
    press();
    await settle(fixture, 6);

    const moved = db.opportunities.find((deal) => deal.id === compressors)!;
    expect(moved.stageId).toBe(STAGE_IDS[2]);
    expect(moved.version).toBe(2);
    expect(TestBed.inject(Toasts).items()).toHaveLength(0);
  });

  it('leaves the card where it was if the server refuses the move', async () => {
    server.use(
      http.post('*/opportunities/:id/move', () =>
        HttpResponse.json(
          { status: 412, code: 'precondition_failed', title: 'Cambiada', traceId: 't' },
          { status: 412, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const fixture = await render(OpportunitiesPage);
    const element = fixture.nativeElement as HTMLElement;
    element
      .querySelector(`[data-move="${PRESSES_ID}"]`)!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await settle(fixture);

    const original = element.querySelector(`section[data-column="${STAGE_IDS[2]}"]`)!;
    expect(text(original)).toContain('Renovación de prensas, línea 2');
    expect(TestBed.inject(Toasts).items().at(-1)?.message).toContain('No se ha podido mover');
  });

  it('only lets people with opportunity:edit move or create', async () => {
    db.me = { ...db.me!, permissions: ['opportunity:read'] };
    const fixture = await render(OpportunitiesPage);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('[data-move]').length).toBe(0);
    expect(element.querySelector('a[href$="nueva"]')).toBeNull();
  });
});

describe('OpportunityFormPage', () => {
  it('creates an opportunity owned by the user in the first stage', async () => {
    const fixture = await render(OpportunityFormPage, { empresa: ACME_ID });
    const element = fixture.nativeElement as HTMLElement;
    type(element, 'input[formControlName="title"]', 'Línea de envasado');
    type(element, 'input[formControlName="amount"]', '12600,50');
    fixture.componentInstance['form'].controls.expectedCloseDate.setValue('2027-02-26');
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);

    const created = db.opportunities.find((deal) => deal.title === 'Línea de envasado')!;
    expect(created).toBeDefined();
    expect(created.companyId).toBe(ACME_ID);
    expect(created.ownerId).toBe(ANA_ID);
    expect(created.stageId).toBe(STAGE_IDS[0]);
    expect(created.probability).toBe(10);
    expect(created.amount.amount).toBe('12600.50');
  });

  it('shows the required errors without calling the server', async () => {
    const fixture = await render(OpportunityFormPage);
    const element = fixture.nativeElement as HTMLElement;
    const before = db.opportunities.length;
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(db.opportunities.length).toBe(before);
    expect(element.querySelectorAll('[aria-invalid="true"]').length).toBeGreaterThan(0);
  });
});

describe('OpportunityPage', () => {
  it('wins an opportunity from its record and reopens it', async () => {
    const fixture = await render(OpportunityPage, { opportunityId: PRESSES_ID });
    const element = fixture.nativeElement as HTMLElement;
    expect(text(element.querySelector('h1'))).toBe('Renovación de prensas, línea 2');

    const winButton = [...element.querySelectorAll('button')].find(
      (button) => text(button) === 'Ganada',
    )!;
    winButton.click();
    await settle(fixture);
    const submit = [...document.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].find(
      (button) => text(button) === 'Dar por ganada',
    )!;
    submit.click();
    await settle(fixture, 5);

    expect(db.opportunities.find((deal) => deal.id === PRESSES_ID)!.status).toBe('won');
    expect(text(element.querySelector('app-badge'))).toBe('Ganada');

    [...element.querySelectorAll('button')].find((button) => text(button) === 'Reabrir')!.click();
    await settle(fixture);
    const reopened = db.opportunities.find((deal) => deal.id === PRESSES_ID)!;
    expect(reopened.status).toBe('open');
    expect(reopened.probability).toBe(60);
  });
});

describe('OpportunityStagesPage', () => {
  it('renames and adds stages, and does not let a stage with open deals be removed', async () => {
    db.me = { ...db.me!, permissions: [...db.me!.permissions, 'settings:edit'] };
    const fixture = await render(OpportunityStagesPage);
    const element = fixture.nativeElement as HTMLElement;
    const removeNegotiation = element.querySelector<HTMLButtonElement>(
      'button[aria-label="Quitar Negociación"]',
    )!;
    expect(removeNegotiation.disabled).toBe(true);

    const names = element.querySelectorAll<HTMLInputElement>('input[formControlName="name"]');
    names[0]!.value = 'Contacto inicial';
    names[0]!.dispatchEvent(new Event('input'));
    [...element.querySelectorAll('button')].find((b) => text(b) === 'Añadir etapa')!.click();
    await settle(fixture);
    const added = [
      ...element.querySelectorAll<HTMLInputElement>('input[formControlName="name"]'),
    ].at(-1)!;
    added.value = 'Demostración';
    added.dispatchEvent(new Event('input'));
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(db.opportunityStages.map((stage) => stage.name)).toEqual([
      'Contacto inicial',
      'Propuesta enviada',
      'Negociación',
      'Pendiente de firma',
      'Demostración',
    ]);
    expect(db.opportunityStages[0]!.id).toBe(STAGE_IDS[0]);
  });
});

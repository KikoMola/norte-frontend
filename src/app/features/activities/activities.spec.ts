import { TestBed } from '@angular/core/testing';

import { CALL_ID } from '../../../testing/msw/activities-mock';
import { ACME_ID, db } from '../../../testing/msw/db';
import { ANA_ID, PRESSES_ID } from '../../../testing/msw/opportunities-mock';
import { provideTestApp, settle } from '../../../testing/providers';
import { Session } from '../../core/auth/session';
import { TodayTasks } from '../home/today-tasks';
import { ActivitiesPage } from './activities-page';
import { ActivityFormPage } from './activity-form-page';
import {
  addDays,
  localDate,
  reminderChoice,
  remindAtFor,
  toInstant,
  weekStart,
} from './activity-time';

async function render<T>(component: new () => T, inputs: Record<string, unknown> = {}) {
  TestBed.configureTestingModule({
    imports: [component],
    providers: provideTestApp([{ path: '**', children: [] }]),
  });
  await TestBed.inject(Session).load();
  const fixture = TestBed.createComponent(component);
  Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
  await settle(fixture);
  return fixture;
}

const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('activity-time', () => {
  it('works with local days and the start of the week', () => {
    expect(weekStart('2026-12-03')).toBe('2026-11-30');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
    expect(addDays('2026-11-30', 6)).toBe('2026-12-06');
    expect(localDate(toInstant('2026-12-02', '09:30'))).toBe('2026-12-02');
  });

  it('turns the reminder choice into an instant and back', () => {
    const dueAt = toInstant('2026-12-02', '10:00');
    expect(remindAtFor(dueAt, 'none')).toBeNull();
    expect(remindAtFor(dueAt, '15m')).toBe(toInstant('2026-12-02', '09:45'));
    expect(reminderChoice(dueAt, remindAtFor(dueAt, '1d'))).toBe('1d');
    expect(reminderChoice(dueAt, null)).toBe('none');
  });
});

describe('ActivitiesPage', () => {
  it('lists the pending ones and marks one as done', async () => {
    const fixture = await render(ActivitiesPage);
    const element = fixture.nativeElement as HTMLElement;
    const rows = [...element.querySelectorAll('tbody tr')].map((row) => text(row));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Preparar la oferta de mantenimiento');
    expect(rows[0]).toContain('atrasada');

    const checkbox = element.querySelector<HTMLElement>(
      'app-checkbox[aria-label="Marcar «Llamar a Lucía por la propuesta» como hecha"]',
    )!;
    checkbox.click();
    await settle(fixture);
    expect(db.activities.find((activity) => activity.id === CALL_ID)!.done).toBe(true);
  });

  it('shows the week in the agenda, one day per column', async () => {
    const fixture = await render(ActivitiesPage, { vista: 'agenda' });
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('ol > li').length).toBe(7);
    expect(text(element)).toContain('Llamar a Lucía por la propuesta');
    expect(text(element)).toContain('Enviar el catálogo');
  });
});

describe('ActivityFormPage', () => {
  it('logs a call from an opportunity, with its company and a reminder', async () => {
    const fixture = await render(ActivityFormPage, { oportunidad: PRESSES_ID });
    const element = fixture.nativeElement as HTMLElement;
    const form = fixture.componentInstance['form'];
    expect(form.controls.companyId.value).toBe(ACME_ID);
    expect(form.controls.opportunityId.value).toBe(PRESSES_ID);

    const subject = element.querySelector<HTMLInputElement>('input[formControlName="subject"]')!;
    subject.value = 'Llamar para cerrar el precio';
    subject.dispatchEvent(new Event('input'));
    form.controls.date.setValue('2026-12-09');
    form.controls.time.setValue('11:00');
    form.controls.reminder.setValue('15m');
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);

    const created = db.activities.find((a) => a.subject === 'Llamar para cerrar el precio')!;
    expect(created.kind).toBe('call');
    expect(created.ownerId).toBe(ANA_ID);
    expect(created.companyId).toBe(ACME_ID);
    expect(created.opportunityId).toBe(PRESSES_ID);
    expect(created.dueAt).toBe(toInstant('2026-12-09', '11:00'));
    expect(created.remindAt).toBe(toInstant('2026-12-09', '10:45'));
  });
});

describe('TodayTasks', () => {
  it('shows my pending tasks up to today, overdue first', async () => {
    db.me = { ...db.me!, id: ANA_ID };
    const fixture = await render(TodayTasks);
    const items = [...(fixture.nativeElement as HTMLElement).querySelectorAll('li')].map((li) =>
      text(li),
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('Preparar la oferta de mantenimiento');
    expect(items[1]).toContain('Llamar a Lucía por la propuesta');
  });
});

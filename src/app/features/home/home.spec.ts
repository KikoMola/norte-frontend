import { TestBed } from '@angular/core/testing';

import { db } from '../../../testing/msw/db';
import { ANA_ID } from '../../../testing/msw/opportunities-mock';
import { provideTestApp, settle } from '../../../testing/providers';
import { Session } from '../../core/auth/session';
import { Shell } from '../../core/shell/shell';
import { HomePage } from './home-page';

async function render<T>(component: new () => T) {
  TestBed.configureTestingModule({
    imports: [component],
    providers: provideTestApp([{ path: '**', children: [] }]),
  });
  await TestBed.inject(Session).load();
  const fixture = TestBed.createComponent(component);
  await settle(fixture, 5);
  return fixture;
}

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim() ?? '';

/** Inicio comercial (pasos 2.7 y 2.9). */
describe('HomePage con y sin CRM', () => {
  it('shows the pipeline figures and today tasks when the tenant has the CRM', async () => {
    db.me = { ...db.me!, id: ANA_ID };
    const fixture = await render(HomePage);
    const element = fixture.nativeElement as HTMLElement;
    const figures = element.querySelector('section[aria-label="Cifras del embudo"]')!;
    expect(text(figures)).toContain('Embudo abierto');
    expect(text(figures)).toContain('3 oportunidades abiertas');
    expect(text(figures)).toContain('Ponderado por probabilidad');
    expect(element.querySelector('section[aria-label="Tus tareas de hoy"]')).not.toBeNull();
  });

  it('shows nothing of the CRM, in the home or the menu, without the module', async () => {
    db.me = { ...db.me!, modules: ['invoicing'] };
    const fixture = await render(HomePage);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-crm-summary')).toBeNull();
    expect(element.querySelector('app-today-tasks')).toBeNull();

    const shell = TestBed.createComponent(Shell);
    await settle(shell);
    const nav = text(shell.nativeElement as HTMLElement);
    expect(nav).not.toContain('Oportunidades');
    expect(nav).not.toContain('Actividades');
    expect(nav).toContain('Facturas');
  });
});

import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { provideRouter } from '@angular/router';

import { provideTestTranslations } from '../../testing/i18n';
import { Button } from './button/button';
import {
  DataTable,
  DataTableColumn,
  DataTableSort,
  DataTableStatus,
} from './data-table/data-table';
import { Field } from './field/field';
import { History, HistoryEvent, HistoryStatus } from './history/history';
import { Input } from './input/input';
import { Search } from './search/search';
import { Sidebar } from './sidebar/sidebar';
import { Toasts } from './toast/toast';
import { Toaster } from './toast/toaster';

async function render<T>(component: new () => T) {
  TestBed.configureTestingModule({
    imports: [component],
    providers: [provideTestTranslations(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(component);
  await fixture.whenStable();
  return fixture;
}

describe('Button', () => {
  @Component({
    imports: [Button],
    template: `<button appButton variant="primary" [loading]="loading()">Guardar</button>`,
  })
  class Host {
    readonly loading = signal(false);
  }

  it('applies the primary variant and marks itself busy while loading', async () => {
    const fixture = await render(Host);
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.className).toContain('bg-accent');
    expect(button.getAttribute('aria-busy')).toBeNull();
    fixture.componentInstance.loading.set(true);
    await fixture.whenStable();
    expect(button.getAttribute('aria-busy')).toBe('true');
    // ngpButton: pendiente sigue enfocable, pero no acepta clics ni envía el formulario.
    expect(button.hasAttribute('data-pending')).toBe(true);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.disabled).toBe(false);
  });
});

describe('Field and Input', () => {
  @Component({
    imports: [Field, Input, ReactiveFormsModule],
    template: `
      <app-field label="NIF" hint="Ayuda" [error]="error()" required>
        <input appInput [formControl]="control" />
      </app-field>
    `,
  })
  class Host {
    control = new FormControl('', Validators.required);
    readonly error = signal<string | null>(null);
  }

  it('links the label, hint and error to the control', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input')!;
    const label = element.querySelector('label')!;
    expect(label.getAttribute('for')).toBe(input.id);
    expect(input.getAttribute('aria-labelledby')).toBe(label.id);
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(
      element.querySelector(`#${input.getAttribute('aria-describedby')}`)?.textContent,
    ).toContain('Ayuda');

    // Como en las pantallas: el error se pasa cuando el control es inválido y está tocado.
    fixture.componentInstance.control.markAsTouched();
    fixture.componentInstance.error.set('El NIF no es válido.');
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(
      element.querySelector(`#${input.getAttribute('aria-describedby')}`)?.textContent,
    ).toContain('El NIF no es válido.');
  });
});

interface Row {
  id: string;
  name: string;
  amount: number;
}

describe('DataTable', () => {
  @Component({
    imports: [DataTable],
    template: `
      <app-data-table
        [columns]="columns"
        [rows]="rows()"
        [rowId]="rowId"
        [status]="status()"
        [(sort)]="sort"
        [hasNext]="true"
        summary="2 filas"
        emptyTitle="Nada por aquí"
        (next)="nextClicks = nextClicks + 1"
      />
    `,
  })
  class Host {
    columns: DataTableColumn<Row>[] = [
      { id: 'name', header: 'companies.list.columns.name', value: (r) => r.name, sortable: true },
      { id: 'amount', header: 'Importe', value: (r) => r.amount, numeric: true },
    ];
    readonly rows = signal<Row[]>([
      { id: '1', name: 'Acme', amount: 10 },
      { id: '2', name: 'Globex', amount: 20 },
    ]);
    readonly status = signal<DataTableStatus>('ready');
    readonly sort = signal<DataTableSort | null>(null);
    rowId = (row: Row) => row.id;
    nextClicks = 0;
  }

  it('renders rows with numeric cells aligned right', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('tbody tr').length).toBe(2);
    expect(element.querySelector('tbody td:last-child')?.classList).toContain('text-right');
    expect(element.textContent).toContain('2 filas');
  });

  it('toggles the server sort from the column header', async () => {
    const fixture = await render(Host);
    const header = (fixture.nativeElement as HTMLElement).querySelector(
      'th button',
    ) as HTMLButtonElement;
    header.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.sort()).toEqual({ id: 'name', desc: false });
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('th')?.getAttribute('aria-sort'),
    ).toBe('ascending');
    header.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.sort()).toEqual({ id: 'name', desc: true });
  });

  it('shows loading, empty and error states', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.status.set('loading');
    await fixture.whenStable();
    expect(element.querySelector('[aria-busy="true"]')).not.toBeNull();

    fixture.componentInstance.status.set('error');
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'No se han podido cargar los datos',
    );

    fixture.componentInstance.status.set('ready');
    fixture.componentInstance.rows.set([]);
    await fixture.whenStable();
    expect(element.textContent).toContain('Nada por aquí');
  });

  it('emits next from the pager', async () => {
    const fixture = await render(Host);
    const next = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Página siguiente"]',
    ) as HTMLButtonElement;
    next.click();
    expect(fixture.componentInstance.nextClicks).toBe(1);
  });
});

describe('Toasts', () => {
  // El gestor de Angular Primitives pinta los avisos en una región propia dentro del body.
  const region = () => document.querySelector('[data-ngp-toast-container="bottom-end"]')!;

  it('announces errors assertively with their trace', async () => {
    const fixture = await render(Toaster);
    TestBed.inject(Toasts).error('Algo ha fallado', 'abc123');
    await fixture.whenStable();
    const alert = region().querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('Algo ha fallado');
    expect(alert.textContent).toContain('abc123');
  });

  it('can be dismissed', async () => {
    const fixture = await render(Toaster);
    const toasts = TestBed.inject(Toasts);
    toasts.success('Guardado');
    await fixture.whenStable();
    expect(region().textContent).toContain('Guardado');
    (region().querySelector('button[aria-label="Cerrar aviso"]') as HTMLButtonElement).click();
    expect(toasts.items()).toEqual([]);
  });
});

describe('Search', () => {
  @Component({
    imports: [Search],
    template: `<app-search [(value)]="query" label="Buscar empresas" />`,
  })
  class Host {
    readonly query = signal('acme');
  }

  it('clears the text with Escape', async () => {
    const fixture = await render(Host);
    const input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    await fixture.whenStable();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.query()).toBe('');
  });
});

describe('Sidebar', () => {
  @Component({
    imports: [Sidebar],
    template: `<app-sidebar
      [groups]="groups"
      [(collapsed)]="collapsed"
      label="Navegación principal"
      homeLabel="Inicio"
      collapseLabel="Contraer menú"
      expandLabel="Expandir menú"
    />`,
  })
  class Host {
    readonly collapsed = signal(false);
    groups = [
      {
        items: [{ label: 'shell.nav.home', icon: 'lucideHouse' as const, route: '/', exact: true }],
      },
    ];
  }

  it('collapses with Ctrl+B and keeps labels for screen readers', async () => {
    const fixture = await render(Host);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.collapsed()).toBe(true);
    const label = (fixture.nativeElement as HTMLElement).querySelector('a span.truncate')!;
    expect(label.classList).toContain('sr-only');
    expect(label.textContent).toContain('Inicio');
  });
});

describe('History', () => {
  const events: HistoryEvent[] = [
    {
      id: '3',
      occurredAt: '2026-11-25T10:21:00Z',
      action: 'updated',
      actor: 'Ana García',
      changes: [
        { label: 'la razón social', from: 'Acme S.L.', to: 'Acme Ibérica S.L.' },
        { label: 'el país', from: null, to: 'ES' },
      ],
    },
    { id: '1', occurredAt: '2026-11-24T09:30:00Z', action: 'created', changes: [] },
  ];

  @Component({
    imports: [History],
    template: `<app-history
      [events]="events()"
      [status]="status()"
      [hasMore]="hasMore()"
      subject="la empresa"
      (more)="more = more + 1"
    />`,
  })
  class Host {
    readonly events = signal<HistoryEvent[]>(events);
    readonly status = signal<HistoryStatus>('ready');
    readonly hasMore = signal(false);
    more = 0;
  }

  it('describes each change with who made it and strikes the old value', async () => {
    const fixture = await render(Host);
    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('li');

    expect(items).toHaveLength(2);
    expect(items[0].textContent?.replace(/\s+/g, ' ')).toContain(
      'Ana García cambió la razón social de Acme S.L. a Acme Ibérica S.L. y cambió el país de (vacío) a ES',
    );
    expect(items[0].querySelector('del')?.textContent).toBe('Acme S.L.');
    expect(items[0].querySelector('time')?.getAttribute('datetime')).toBe('2026-11-25T10:21:00Z');
    // Sin autor, el cambio lo hizo el sistema.
    expect(items[1].textContent?.replace(/\s+/g, ' ')).toContain('El sistema creó la empresa');
  });

  it('shows loading, empty and error states', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.events.set([]);
    fixture.componentInstance.status.set('loading');
    await fixture.whenStable();
    expect(element.querySelector('[aria-busy="true"]')).not.toBeNull();

    fixture.componentInstance.status.set('error');
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'No se ha podido cargar el historial',
    );

    fixture.componentInstance.status.set('ready');
    await fixture.whenStable();
    expect(element.textContent).toContain('Todavía no hay cambios registrados');
  });

  it('asks for more while keeping what it already shows', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.hasMore.set(true);
    await fixture.whenStable();

    const more = [...element.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Ver más'),
    )!;
    more.click();
    expect(fixture.componentInstance.more).toBe(1);

    fixture.componentInstance.status.set('loading');
    await fixture.whenStable();
    expect(element.querySelectorAll('li')).toHaveLength(2);
    expect(more.getAttribute('aria-busy')).toBe('true');
  });
});

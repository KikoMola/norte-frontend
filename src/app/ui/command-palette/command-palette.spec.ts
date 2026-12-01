import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { type CommandGroup, type CommandItem, CommandPalette } from './command-palette';

@Component({
  imports: [CommandPalette],
  template: `
    <app-command-palette
      [groups]="groups()"
      [(query)]="query"
      label="Buscar"
      emptyText="Nada"
      (picked)="picked.set($event)"
    />
  `,
})
class Host {
  readonly query = signal('');
  readonly picked = signal<CommandItem | null>(null);
  readonly groups = signal<CommandGroup[]>([
    {
      label: 'Acciones',
      items: [{ id: 'new', label: 'Nueva oportunidad', icon: 'lucidePlus' }],
    },
    {
      label: 'Empresas',
      items: [
        { id: 'acme', label: 'Acme Ibérica S.L.', detail: 'B12345674', icon: 'lucideBuilding2' },
        { id: 'globex', label: 'Globex Levante S.A.', icon: 'lucideBuilding2' },
      ],
    },
  ]);
}

async function render() {
  TestBed.configureTestingModule({ imports: [Host] });
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return fixture;
}

describe('CommandPalette', () => {
  it('is an ARIA combobox with a grouped listbox', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input')!;
    const listbox = element.querySelector('[role="listbox"]')!;
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-controls')).toBe(listbox.id);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelectorAll('[role="group"]').length).toBe(2);
    const first = element.querySelector('[role="option"]')!;
    expect(input.getAttribute('aria-activedescendant')).toBe(first.id);
    expect(first.getAttribute('aria-selected')).toBe('true');
  });

  it('moves with the arrows, wraps around and picks with Enter', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input')!;
    const press = async (key: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await fixture.whenStable();
    };
    await press('ArrowDown');
    await press('ArrowDown');
    await press('Enter');
    expect(fixture.componentInstance.picked()?.id).toBe('globex');
    await press('ArrowDown');
    await press('Enter');
    expect(fixture.componentInstance.picked()?.id).toBe('new');
    await press('End');
    await press('Enter');
    expect(fixture.componentInstance.picked()?.id).toBe('globex');
  });

  it('reports what is typed and shows the empty text without options', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input')!;
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.query()).toBe('zzz');
    fixture.componentInstance.groups.set([]);
    await fixture.whenStable();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('[role="status"]')?.textContent?.trim()).toBe('Nada');
  });
});

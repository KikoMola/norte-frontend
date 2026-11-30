import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';

import { provideTestTranslations } from '../../testing/i18n';
import { Breadcrumbs } from './breadcrumbs/breadcrumbs';
import { Checkbox } from './checkbox/checkbox';
import { Description, DescriptionList } from './description-list/description-list';
import { Field } from './field/field';
import { Select } from './select/select';
import { Tabs } from './tabs/tabs';

/** Componentes de ui/ del paso 1.10 sobre Angular Primitives: select, pestañas, migas y lista de datos. */
async function render<T>(component: new () => T) {
  TestBed.configureTestingModule({
    imports: [component],
    providers: [provideTestTranslations(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(component);
  await fixture.whenStable();
  return fixture;
}

describe('Select', () => {
  @Component({
    imports: [Field, ReactiveFormsModule, Select],
    template: `
      <app-field label="País" required>
        <app-select [formControl]="country" [options]="options" />
      </app-field>
    `,
  })
  class Host {
    readonly country = new FormControl('ES');
    readonly options = [
      { value: 'DE', label: 'Alemania' },
      { value: 'ES', label: 'España' },
      { value: 'FR', label: 'Francia' },
    ];
  }

  it('shows the form value, links the label and picks options by typing', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('app-select') as HTMLElement;
    expect(select.getAttribute('role')).toBe('combobox');
    expect(select.getAttribute('aria-labelledby')).toBe(element.querySelector('label')!.id);
    expect(select.getAttribute('aria-required')).toBe('true');
    expect(select.textContent).toContain('España');

    // Como el nativo: con la lista cerrada, la inicial elige la opción.
    select.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.country.value).toBe('FR');
    expect(select.textContent).toContain('Francia');

    fixture.componentInstance.country.setValue('DE');
    await fixture.whenStable();
    expect(select.textContent).toContain('Alemania');

    fixture.componentInstance.country.disable();
    await fixture.whenStable();
    expect(select.hasAttribute('data-disabled')).toBe(true);
  });
});

describe('Checkbox', () => {
  @Component({
    imports: [Checkbox, ReactiveFormsModule],
    template: `<app-checkbox [formControl]="byDefault">Por defecto</app-checkbox>`,
  })
  class Host {
    readonly byDefault = new FormControl(false);
  }

  it('is a named checkbox that toggles with Space and follows the form', async () => {
    const fixture = await render(Host);
    const box = (fixture.nativeElement as HTMLElement).querySelector('app-checkbox') as HTMLElement;
    expect(box.getAttribute('role')).toBe('checkbox');
    expect(box.getAttribute('aria-checked')).toBe('false');
    expect(box.textContent).toContain('Por defecto');

    box.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.byDefault.value).toBe(true);
    expect(box.getAttribute('aria-checked')).toBe('true');

    fixture.componentInstance.byDefault.setValue(false);
    await fixture.whenStable();
    expect(box.getAttribute('aria-checked')).toBe('false');
    expect(fixture.componentInstance.byDefault.dirty).toBe(true);
  });
});

describe('Tabs', () => {
  @Component({
    imports: [Tabs],
    template: `
      <app-tabs
        label="Secciones"
        [tabs]="tabs"
        [value]="active()"
        (valueChange)="active.set($event ?? 'resumen')"
      >
        <p>Contenido de {{ active() }}</p>
      </app-tabs>
    `,
  })
  class Host {
    readonly active = signal('resumen');
    readonly tabs = [
      { value: 'resumen', label: 'Resumen' },
      { value: 'contactos', label: 'Contactos', count: 3 },
    ];
  }

  it('links tabs to panels and renders the content in the active one', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    const [summary, contacts] = [...element.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(element.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Secciones');
    expect(summary.getAttribute('aria-selected')).toBe('true');
    expect(contacts.textContent).toContain('3');
    const panel = element.querySelector(`#${summary.getAttribute('aria-controls')}`)!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.textContent).toContain('Contenido de resumen');

    contacts.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.active()).toBe('contactos');
    expect(contacts.getAttribute('aria-selected')).toBe('true');
    expect(
      element.querySelector(`#${contacts.getAttribute('aria-controls')}`)?.textContent,
    ).toContain('Contenido de contactos');
    expect(element.querySelectorAll('p')).toHaveLength(1);
  });
});

describe('Breadcrumbs and DescriptionList', () => {
  @Component({
    imports: [Breadcrumbs, Description, DescriptionList],
    template: `
      <app-breadcrumbs label="Migas de pan" [items]="crumbs" />
      <dl appDescriptionList>
        <div appDescription term="NIF" numeric>B12345674</div>
        <div appDescription term="Teléfono" empty emptyText="Sin datos">x</div>
      </dl>
    `,
  })
  class Host {
    readonly crumbs = [{ label: 'Empresas', link: '/empresas' }, { label: 'Acme' }];
  }

  it('marks the current page and pairs terms with values', async () => {
    const fixture = await render(Host);
    const element = fixture.nativeElement as HTMLElement;
    const nav = element.querySelector('app-breadcrumbs')!;
    expect(nav.getAttribute('role')).toBe('navigation');
    expect(nav.getAttribute('aria-label')).toBe('Migas de pan');
    expect(nav.querySelector('a')?.getAttribute('href')).toBe('/empresas');
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toContain('Acme');

    const pairs = [...element.querySelectorAll('dl > div')].map((pair) => [
      pair.querySelector('dt')?.textContent?.trim(),
      pair.querySelector('dd')?.textContent?.trim(),
    ]);
    expect(pairs).toEqual([
      ['NIF', 'B12345674'],
      ['Teléfono', 'Sin datos'],
    ]);
  });
});

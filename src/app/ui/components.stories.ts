import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';

import { Badge } from './badge/badge';
import { Breadcrumbs } from './breadcrumbs/breadcrumbs';
import { Button } from './button/button';
import { Checkbox } from './checkbox/checkbox';
import { Description, DescriptionList } from './description-list/description-list';
import { Field } from './field/field';
import { History } from './history/history';
import { ICON_NAMES, Icon } from './icon/icon';
import { Input } from './input/input';
import { PageHeader } from './page-header/page-header';
import { Panel } from './panel/panel';
import { Search } from './search/search';
import { Select } from './select/select';
import { Tabs } from './tabs/tabs';
import { Textarea } from './textarea/textarea';
import { Tooltip } from './tooltip/tooltip';

/**
 * Componentes de ui/ (pasos 0.27 y 1.x), construidos sobre los primitivos headless de Angular Primitives. Cada story se
 * revisa en claro y oscuro y con el panel de accesibilidad.
 */
const meta: Meta = {
  title: 'Componentes',
  decorators: [
    moduleMetadata({
      imports: [
        Badge,
        Breadcrumbs,
        Button,
        Checkbox,
        Description,
        DescriptionList,
        Field,
        History,
        Icon,
        Input,
        PageHeader,
        Panel,
        ReactiveFormsModule,
        Search,
        Select,
        Tabs,
        Textarea,
        Tooltip,
      ],
    }),
  ],
};
export default meta;

type Story = StoryObj;

export const Iconos: Story = {
  render: () => ({
    props: { names: ICON_NAMES },
    template: `
      <div class="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        @for (name of names; track name) {
          <div class="flex flex-col items-center gap-2 rounded-r border border-border px-2 pb-2.5 pt-3.5 text-text">
            <app-icon [name]="name" [size]="20" />
            <code class="text-micro text-text-2">{{ name }}</code>
          </div>
        }
      </div>`,
  }),
};

export const Botones: Story = {
  render: () => ({
    template: `
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-2">
          <button appButton variant="primary"><app-icon name="lucidePlus" />Nueva empresa</button>
          <button appButton variant="secondary">Exportar CSV</button>
          <button appButton variant="ghost">Cancelar</button>
          <button appButton variant="danger">Anular factura</button>
          <button appButton variant="primary" disabled>Deshabilitado</button>
          <button appButton variant="primary" loading>Guardando…</button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button appButton variant="primary" size="sm">Pequeño</button>
          <button appButton size="sm">Secundario pequeño</button>
          <button appButton variant="ghost" iconOnly aria-label="Cerrar"><app-icon name="lucideX" /></button>
          <button appButton size="sm" iconOnly aria-label="Página siguiente"><app-icon name="lucideChevronRight" /></button>
          <a appButton variant="primary" href="#">Enlace con aspecto de botón</a>
        </div>
      </div>`,
  }),
};

/** Un NIF inválido y ya tocado, como llega a app-field en las pantallas: de ahí salen el error y aria-invalid. */
function invalidTaxId(): FormControl<string | null> {
  const control = new FormControl('B12345670', () => ({ taxId: true }));
  control.markAsTouched();
  return control;
}

export const Campos: Story = {
  render: () => ({
    props: {
      invalidTaxId: invalidTaxId(),
      languages: [
        { value: 'es', label: 'Español' },
        { value: 'en', label: 'Inglés' },
      ],
    },
    template: `
      <div class="grid max-w-[720px] grid-cols-2 gap-x-5 gap-y-4">
        <app-field label="Razón social" hint="Tal como figura en el registro mercantil." required>
          <input appInput value="Cerámicas del Turia S.L." />
        </app-field>
        <app-field label="NIF">
          <input appInput placeholder="B12345678" />
        </app-field>
        <app-field label="NIF" error="El NIF no es válido. Revisa la letra de control.">
          <input appInput [formControl]="invalidTaxId" />
        </app-field>
        <app-field label="Código de cliente" hint="Se asigna automáticamente.">
          <input appInput value="CLI-00418" disabled />
        </app-field>
        <app-field label="Límite de crédito">
          <input appInput numeric value="3.000,00" />
        </app-field>
        <app-field label="Idioma de los documentos" hint="Lista propia sobre ngpSelect (app-select).">
          <app-select [options]="languages" value="es" />
        </app-field>
        <app-field label="País" required>
          <app-select [options]="[{ value: 'ES', label: 'España' }]" value="ES" disabled />
        </app-field>
        <div class="col-span-2 flex flex-wrap gap-5">
          <app-checkbox [checked]="true">Cliente</app-checkbox>
          <app-checkbox>Proveedor</app-checkbox>
          <app-checkbox disabled>Bloqueada</app-checkbox>
        </div>
        <app-field label="Observaciones" hint="Texto largo (app-textarea).">
          <textarea appTextarea rows="3">Entregar por la mañana.</textarea>
        </app-field>
        <div class="flex flex-col gap-1.5">
          <span class="text-small font-medium">Buscador</span>
          <app-search label="Buscar empresas" placeholder="Buscar por nombre o NIF" value="Turia" />
        </div>
      </div>`,
  }),
};

/** Tooltip (app-tooltip): aparece al pasar el ratón o al enfocar con el teclado y se cierra con Escape. */
export const Tooltips: Story = {
  render: () => ({
    template: `
      <div class="flex flex-wrap items-center gap-3 p-10">
        <button appButton iconOnly aria-label="Editar" appTooltip="Editar"><app-icon name="lucidePencil" /></button>
        <button appButton iconOnly aria-label="Subir logo" appTooltip="Subir logo" appTooltipPlacement="bottom">
          <app-icon name="lucideUpload" />
        </button>
        <button appButton appTooltip="Se envía al correo de facturación del cliente" appTooltipPlacement="right">
          Enviar por correo
        </button>
      </div>`,
  }),
};

/** Migas, pestañas y lista de datos de la ficha de empresa (paso 1.10). Las flechas mueven entre pestañas. */
export const FichaNavegacion: Story = {
  name: 'Migas, pestañas y lista de datos',
  render: () => ({
    props: {
      crumbs: [{ label: 'Empresas', link: '/empresas' }, { label: 'Cerámicas del Turia S.L.' }],
      tabs: [
        { value: 'resumen', label: 'Resumen' },
        { value: 'contactos', label: 'Contactos', count: 4 },
        { value: 'historial', label: 'Historial' },
      ],
      active: 'resumen',
    },
    template: `
      <div class="flex max-w-[720px] flex-col gap-4">
        <app-breadcrumbs label="Migas de pan" [items]="crumbs" />
        <app-tabs label="Secciones de la empresa" [tabs]="tabs" [value]="active" (valueChange)="active = $event">
          <app-panel heading="Datos fiscales">
            <dl appDescriptionList>
              <div appDescription term="Razón social">Cerámicas del Turia S.L.</div>
              <div appDescription term="NIF" numeric>B46218734</div>
              <div appDescription term="Teléfono" empty emptyText="Sin datos"></div>
            </dl>
          </app-panel>
        </app-tabs>
      </div>`,
  }),
};

export const PanelYCabecera: Story = {
  name: 'Panel y cabecera de página',
  render: () => ({
    template: `
      <div class="flex flex-col gap-6">
        <app-page-header heading="Empresas" breadcrumb="CRM">
          <button appButton variant="primary"><app-icon name="lucidePlus" />Nueva empresa</button>
        </app-page-header>
        <app-panel heading="Datos fiscales">
          <button appButton size="sm" panelActions>Editar</button>
          <p class="text-text-2">Contenido del panel: borde completo, radio de 6 px y sin sombra.</p>
          <div panelFooter class="flex justify-end gap-2 border-t border-border px-5 py-3">
            <button appButton variant="ghost">Cancelar</button>
            <button appButton variant="primary">Guardar</button>
          </div>
        </app-panel>
      </div>`,
  }),
};

/** Historial de cambios (paso 1.4), como en la ficha de empresa del lienzo. */
export const Historial: Story = {
  render: () => ({
    props: {
      events: [
        {
          id: '3',
          occurredAt: '2026-11-24T17:05:00Z',
          action: 'updated',
          actor: 'Marta López',
          changes: [
            { label: 'la razón social', from: 'Cerámicas Turia', to: 'Cerámicas del Turia S.L.' },
          ],
        },
        {
          id: '2',
          occurredAt: '2026-11-12T09:21:00Z',
          action: 'updated',
          changes: [{ label: 'el NIF', from: null, to: 'B46218734' }],
        },
        {
          id: '1',
          occurredAt: '2024-03-03T08:47:00Z',
          action: 'created',
          actor: 'Javier Ruiz',
          changes: [],
        },
      ],
    },
    template: `
      <div class="grid max-w-[880px] grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-6">
        <app-panel heading="Historial"><app-history [events]="events" subject="la empresa" hasMore /></app-panel>
        <app-panel heading="Cargando"><app-history status="loading" /></app-panel>
        <app-panel heading="Sin cambios"><app-history /></app-panel>
        <app-panel heading="Error"><app-history status="error" /></app-panel>
      </div>`,
  }),
};

/** Etiquetas de estado y categoría (pasos 1.10 y 1.18). */
export const Etiquetas: Story = {
  render: () => ({
    template: `
      <div class="flex flex-wrap items-center gap-3">
        <app-badge tone="ok">Pagada</app-badge>
        <app-badge tone="warn">Pendiente</app-badge>
        <app-badge tone="err">Vencida</app-badge>
        <app-badge tone="info" [dot]="false">Facturación</app-badge>
        <app-badge [dot]="false">Decisor</app-badge>
      </div>`,
  }),
};

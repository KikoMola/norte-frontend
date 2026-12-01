import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';

import { Alert } from './alert/alert';
import { Button } from './button/button';
import { Chart } from './chart/chart';
import { Combobox } from './combobox/combobox';
import { DatePicker } from './date-picker/date-picker';
import { Field } from './field/field';
import { Figures } from './figures/figures';
import { Icon } from './icon/icon';
import { LineEditor, type LineGroup } from './line-editor/line-editor';
import { Menu, MenuItem, MenuTrigger } from './menu/menu';
import { Panel } from './panel/panel';
import { Totals } from './totals/totals';

/** Componentes de facturación (pasos 1.18 y 1.21), sobre Angular Primitives. */
const meta: Meta = {
  title: 'Facturación',
  decorators: [
    moduleMetadata({
      imports: [
        Alert,
        Button,
        Chart,
        Combobox,
        DatePicker,
        Field,
        Figures,
        Icon,
        LineEditor,
        Menu,
        MenuItem,
        MenuTrigger,
        Panel,
        ReactiveFormsModule,
        Totals,
      ],
    }),
  ],
};
export default meta;

type Story = StoryObj;

const customers = [
  { value: 'acme', label: 'Acme Ibérica S.L.', detail: 'B12345674' },
  { value: 'globex', label: 'Globex Levante S.A.', detail: 'A58818501' },
  { value: 'ebro', label: 'Talleres Ebro S.L.', detail: 'B50000009' },
];

export const ComboboxYFecha: Story = {
  render: () => ({
    props: {
      customers,
      customer: new FormControl<string | null>('acme'),
      date: new FormControl<string | null>('2026-11-30'),
    },
    template: `
      <div class="grid max-w-[640px] grid-cols-2 gap-5 p-6">
        <app-field label="Cliente" required>
          <app-combobox
            [formControl]="customer"
            [options]="customers"
            placeholder="Buscar cliente por nombre o NIF"
            emptyText="Ningún cliente coincide"
            toggleLabel="Ver clientes"
          />
        </app-field>
        <app-field label="Fecha de emisión" hint="Formato dd/mm/aaaa" required>
          <app-date-picker
            [formControl]="date"
            openLabel="Abrir el calendario"
            previousLabel="Mes anterior"
            nextLabel="Mes siguiente"
          />
        </app-field>
      </div>
    `,
  }),
};

const line = (description: string, quantity: string, unitPrice: string): LineGroup =>
  new FormGroup({
    productId: new FormControl<string | null>(null),
    description: new FormControl(description, { nonNullable: true }),
    quantity: new FormControl(quantity, { nonNullable: true }),
    unit: new FormControl('hour', { nonNullable: true }),
    unitPrice: new FormControl(unitPrice, { nonNullable: true }),
    discount: new FormControl('', { nonNullable: true }),
    taxTypeId: new FormControl('vat21', { nonNullable: true }),
  });

export const LineasYTotales: Story = {
  render: () => ({
    props: {
      lines: new FormArray<LineGroup>([
        line('Hora de taller', '8', '45,00'),
        line('Azulejo blanco 20×20', '10,5', '18,50'),
      ]),
      units: [
        { value: 'hour', label: 'Hora' },
        { value: 'm2', label: 'Metro cuadrado' },
      ],
      vat: [
        { value: 'vat21', label: '21 %' },
        { value: 'vat10', label: '10 %' },
      ],
      bases: ['360,00 €', '194,25 €'],
      rows: [
        { label: 'Base imponible', amount: '554,25 €' },
        { label: 'IVA 21 % s/ 554,25 €', amount: '116,39 €' },
        { label: 'Retención IRPF 15 %', amount: '-83,14 €' },
      ],
    },
    template: `
      <div class="flex flex-col gap-6 p-6">
        <app-panel heading="Líneas">
          <app-line-editor [lines]="lines" [unitOptions]="units" [vatOptions]="vat" [bases]="bases" />
        </app-panel>
        <app-panel heading="Totales">
          <app-totals [rows]="rows" totalLabel="Total" total="587,50 €" />
        </app-panel>
      </div>
    `,
  }),
};

export const CifrasYGrafico: Story = {
  render: () => ({
    props: {
      figures: [
        { label: 'Facturado en noviembre', value: '12.430,50 €', detail: '8 facturas emitidas' },
        { label: 'Pendiente de cobro', value: '4.210,00 €' },
        { label: 'Vencido', value: '980,00 €', detail: '2 facturas vencidas', tone: 'err' },
      ],
      bars: [
        { label: 'jun', value: 8200 },
        { label: 'jul', value: 6400 },
        { label: 'ago', value: 3100 },
        { label: 'sept', value: 9800 },
        { label: 'oct', value: 11250 },
        { label: 'nov', value: 12430.5 },
      ],
      euros: (value: number) =>
        new Intl.NumberFormat('es', {
          style: 'currency',
          currency: 'EUR',
          maximumFractionDigits: 0,
        }).format(value),
    },
    template: `
      <div class="flex flex-col gap-6 p-6">
        <app-figures [figures]="figures" />
        <app-panel heading="Facturación de los últimos seis meses">
          <app-chart [bars]="bars" label="Facturación de los últimos seis meses" [format]="euros" />
        </app-panel>
      </div>
    `,
  }),
};

export const AlertasYMenu: Story = {
  render: () => ({
    template: `
      <div class="flex max-w-[640px] flex-col gap-4 p-6">
        <app-alert tone="info">Los totales se calculan al guardar el borrador.</app-alert>
        <app-alert tone="ok" heading="Cobrada">La factura F2026-00001 está cobrada.</app-alert>
        <app-alert tone="warn" heading="Alguien ha cambiado este borrador">
          Recarga la página para ver la versión actual antes de guardar.
        </app-alert>
        <app-alert tone="err" heading="Factura vencida">Quedan 670,64 € por cobrar.</app-alert>
        <div>
          <button appButton type="button" [appMenuTrigger]="menu">
            Acciones <app-icon name="lucideChevronDown" />
          </button>
          <ng-template #menu>
            <app-menu>
              <button appMenuItem type="button"><app-icon name="lucideDownload" />Descargar PDF</button>
              <button appMenuItem type="button"><app-icon name="lucideSend" />Enviar</button>
              <button appMenuItem type="button" disabled><app-icon name="lucideTrash2" />Borrar</button>
            </app-menu>
          </ng-template>
        </div>
      </div>
    `,
  }),
};

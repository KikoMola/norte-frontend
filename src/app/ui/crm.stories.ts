import { signal } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';

import { CommandPalette } from './command-palette/command-palette';
import { Kanban, KanbanCard, type KanbanColumn, type KanbanMove } from './kanban/kanban';
import { Kbd } from './kbd/kbd';

/** Componentes del CRM (pasos 2.6 y 2.8), sobre Angular Primitives y el lienzo. */
const meta: Meta = {
  title: 'CRM',
  decorators: [moduleMetadata({ imports: [CommandPalette, Kanban, KanbanCard, Kbd] })],
};
export default meta;

type Story = StoryObj;

interface Deal {
  id: string;
  title: string;
  company: string;
  amount: string;
}

const deal = (id: string, title: string, company: string, amount: string): Deal => ({
  id,
  title,
  company,
  amount,
});

function initialColumns(): KanbanColumn<Deal>[] {
  return [
    {
      id: 'qualify',
      title: 'Calificación',
      count: 2,
      total: '11.300 €',
      items: [
        deal('1', 'Revisión de compresores', 'Metalúrgica Cinca S.A.', '3.400 €'),
        deal('2', 'Equipamiento de sala', 'Clínica Dental Delicias', '7.900 €'),
      ],
    },
    {
      id: 'proposal',
      title: 'Propuesta enviada',
      count: 1,
      total: '6.200 €',
      items: [deal('3', 'Mantenimiento anual 2027', 'Cerámicas del Turia', '6.200 €')],
      more: 'Ver 4 más',
    },
    { id: 'negotiation', title: 'Negociación', count: 0, total: '0 €', items: [] },
    {
      id: 'won',
      title: 'Ganadas este mes',
      count: 1,
      total: '22.000 €',
      tone: 'ok',
      droppable: false,
      items: [deal('4', 'Renovación de flota 2027', 'Grupo Alvea Logística', '22.000 €')],
    },
  ];
}

/** Arrastra una tarjeta, o enfoca su botón de mover y usa ← y →: el movimiento se anuncia. */
export const Embudo: Story = {
  render: () => {
    const columns = signal(initialColumns());
    return {
      props: {
        columns,
        id: (item: Deal) => item.id,
        moveLabel: (item: Deal) => `Mover ${item.title}`,
        movedText: (item: Deal, stage: string) => `${item.title}, movida a ${stage}`,
        move: (event: KanbanMove) =>
          columns.update((list) => {
            const item = list.flatMap((c) => c.items).find((d) => d.id === event.itemId)!;
            return list.map((column) => ({
              ...column,
              items:
                column.id === event.to
                  ? [...column.items, item]
                  : column.items.filter((d) => d.id !== event.itemId),
            }));
          }),
      },
      template: `
        <app-kanban
          [columns]="columns()"
          [itemId]="id"
          [moveLabel]="moveLabel"
          [movedText]="movedText"
          hint="Con el botón de mover enfocado, usa las flechas izquierda y derecha."
          (moved)="move($event)"
        >
          <ng-template appKanbanCard let-deal>
            <a href="#" class="font-medium text-text">{{ deal.title }}</a>
            <span class="flex justify-between text-small text-text-2">
              <span>{{ deal.company }}</span><span class="text-text tabular-nums">{{ deal.amount }}</span>
            </span>
          </ng-template>
        </app-kanban>
      `,
    };
  },
};

/** Paleta de comandos (paso 2.8): ↑ y ↓ para moverse, Intro para elegir. */
export const PaletaDeComandos: Story = {
  render: () => ({
    props: {
      groups: [
        {
          label: 'Acciones',
          items: [{ id: 'new', label: 'Nueva oportunidad', icon: 'lucidePlus' }],
        },
        {
          label: 'Empresas',
          items: [
            {
              id: 'acme',
              label: 'Acme Ibérica S.L.',
              detail: 'B12345674',
              icon: 'lucideBuilding2',
            },
            {
              id: 'turia',
              label: 'Cerámicas del Turia S.L.',
              detail: 'B46000006',
              icon: 'lucideBuilding2',
            },
          ],
        },
      ],
    },
    template: `
      <div class="flex max-w-[640px] flex-col gap-4">
        <p>Se abre con <kbd appKbd>Ctrl K</kbd>.</p>
        <div class="rounded-lg border border-border bg-surface shadow-pop">
          <app-command-palette [groups]="groups" label="Buscar o ejecutar una acción" placeholder="Buscar clientes, facturas, oportunidades…" />
        </div>
      </div>
    `,
  }),
};

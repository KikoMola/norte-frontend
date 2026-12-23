import type { Meta, StoryObj } from '@storybook/angular';

const colors = [
  ['bg', 'Piedra: el marco'],
  ['surface', 'Hoja de trabajo y controles'],
  ['surface-2', 'Relleno suave, hover'],
  ['surface-3', 'Relleno medio, esqueletos'],
  ['border', 'Filetes'],
  ['border-strong', 'Bordes de controles'],
  ['accent', 'Tinta: acción principal'],
  ['accent-soft', 'Opción resaltada en listas'],
  ['mark', 'La flecha: «estás aquí»'],
  ['mark-soft', 'La flecha, suave'],
  ['ok-bg', 'Estado correcto'],
  ['warn-bg', 'Aviso'],
  ['err-bg', 'Error'],
  ['info-bg', 'Información'],
  ['neu-bg', 'Neutro'],
] as const;

const type = [
  ['wide text-display font-semibold', 'Display 40/44'],
  ['wide text-figure font-semibold', 'Cifra 28/34'],
  ['wide text-h1 font-semibold', 'Título 1 24/30'],
  ['wide text-h2 font-semibold', 'Título 2 19/26'],
  ['wide text-h3 font-semibold', 'Título 3 15/22'],
  ['text-body', 'Cuerpo 14/20'],
  ['text-small', 'Pequeño 13/18'],
  ['text-micro', 'Micro 12/16'],
] as const;

const meta: Meta = {
  title: 'Fundamentos/Tokens',
  render: () => ({
    props: { colors, type },
    template: `
      <div class="flex flex-col gap-8">
        <section class="flex flex-col gap-3">
          <h2 class="text-h2">Color</h2>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
            @for (c of colors; track c[0]) {
              <div class="flex flex-col gap-2">
                <div class="h-14 rounded-r border border-border" [style.background]="'var(--' + c[0] + ')'"></div>
                <span class="text-small font-medium">{{ c[0] }}</span>
                <span class="text-micro text-text-2">{{ c[1] }}</span>
              </div>
            }
          </div>
        </section>
        <section class="flex flex-col gap-3">
          <h2 class="text-h2">Tipografía</h2>
          @for (t of type; track t[0]) {
            <p [class]="t[0]">{{ t[1] }} · Facturación de noviembre</p>
          }
          <p class="num">Cifras tabulares: 1.234,56 € · 98.765,40 €</p>
        </section>
        <section class="flex flex-col gap-3">
          <h2 class="text-h2">Radios</h2>
          <div class="flex gap-4">
            <div class="size-16 rounded-sm border border-border-strong bg-surface-2"></div>
            <div class="size-16 rounded-r border border-border-strong bg-surface-2"></div>
            <div class="size-16 rounded-lg border border-border-strong bg-surface-2"></div>
          </div>
        </section>
      </div>`,
  }),
};

export default meta;
export const Tokens: StoryObj = {};

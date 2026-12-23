import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { Component, OnInit, inject } from '@angular/core';

import { ConfirmDialog, type Confirmation } from './confirm-dialog';
import { Dialogs } from './dialog';

@Component({
  selector: 'app-confirm-demo',
  template: `<p class="h-[320px]">La página, debajo.</p>`,
})
class ConfirmDemo implements OnInit {
  private readonly dialogs = inject(Dialogs);
  ngOnInit(): void {
    this.dialogs.open<Confirmation, boolean>(ConfirmDialog, {
      heading: '¿Anular el albarán A2026-00012?',
      body: 'Lo entregado vuelve a quedar pendiente en el pedido y las existencias se recuperan.',
      action: 'Anular albarán',
      danger: true,
    });
  }
}

const meta: Meta = {
  title: 'Componentes/Diálogos',
  decorators: [moduleMetadata({ imports: [ConfirmDemo] })],
};
export default meta;

/** Se pregunta solo lo que no se deshace con un clic; el botón repite el verbo de la acción. */
export const Confirmacion: StoryObj = {
  name: 'Confirmación',
  render: () => ({ template: `<app-confirm-demo />` }),
};

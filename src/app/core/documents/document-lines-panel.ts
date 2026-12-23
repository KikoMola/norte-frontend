import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { LineEditor } from '../../ui/line-editor/line-editor';
import { Panel } from '../../ui/panel/panel';
import type { DocumentLines } from './document-lines';

/** El apartado «Líneas» de un formulario de documento: app-line-editor conectado a {@link DocumentLines}. */
@Component({
  selector: 'app-document-lines',
  imports: [LineEditor, Panel, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let source = lines();
    <app-panel [heading]="'documents.lines' | translate">
      <app-line-editor
        [lines]="source.lines"
        [productOptions]="source.productOptions()"
        [unitOptions]="source.unitOptions()"
        [vatOptions]="source.vatOptions()"
        [bases]="source.bases()"
        [errorFor]="errorFor()"
        (productQuery)="source.productQuery.set($event)"
        (productPicked)="source.fill($event.index, $event.option.value)"
        (add)="source.add()"
        (remove)="source.remove($event)"
      />
      @if (errorFor()('lines'); as error) {
        <p class="mt-3 text-small text-err" role="alert">{{ error }}</p>
      }
    </app-panel>
  `,
})
export class DocumentLinesPanel {
  readonly lines = input.required<DocumentLines>();
  readonly errorFor = input.required<(path: string) => string | null>();
}

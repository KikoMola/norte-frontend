import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';

import type { DownloadLink } from '../../api';

/**
 * Las acciones de una página de detalle (enviar, anular, descargar…), de una en una: `busy` dice cuál está en marcha
 * para su botón y evita el doble clic. Los errores los enseña el interceptor. Se crea en un contexto de inyección.
 */
export class Actions<Name extends string = string> {
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly running = signal<Name | null>(null);
  readonly busy = this.running.asReadonly();

  run<T>(name: Name, request: Observable<T>, done: (result: T) => void): void {
    if (this.running()) {
      return;
    }
    this.running.set(name);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.running.set(null);
        done(result);
      },
      error: () => this.running.set(null),
    });
  }

  /** Los ficheros se piden como enlace firmado de pocos minutos y se abren en otra pestaña. */
  download(name: Name, request: Observable<DownloadLink>): void {
    this.run(name, request, (link) =>
      this.document.defaultView?.open(link.url, '_blank', 'noopener'),
    );
  }
}

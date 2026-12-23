import {
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import type { FormGroup } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import type { Observable } from 'rxjs';

import type { Problem } from '../../api';
import { toProblem } from '../http/http-context';
import { applyServerErrors, controlErrorMessage, setServerError } from './server-errors';

/**
 * Envío de un formulario: valida, evita el doble envío y reparte la respuesta del servidor. Un 422 va a cada campo, un
 * 409 al campo que diga `conflicts` (código → control) y lo que no corresponde a ninguno queda en `message`; un 412
 * marca `stale`. La petición tiene que ir con `context: handles(409, 412, 422)` para que no salga además un aviso.
 *
 * Se crea en un contexto de inyección (un campo del componente) y app-form-messages pinta `message` y `stale`.
 */
export class FormSaver {
  readonly saving = signal(false);
  readonly stale = signal(false);
  readonly message = signal<string | null>(null);

  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly formEvents: Signal<unknown>;
  private readonly language = toSignal(this.translate.stream('validation.required'));
  /** La misma mientras no haya respuesta: reintentar tras un fallo de red no repite el alta. */
  private idempotencyKey = crypto.randomUUID();

  constructor(
    private readonly form: FormGroup,
    private readonly conflicts: Record<string, string> = {},
  ) {
    this.formEvents = toSignal(form.events);
  }

  /** Mensaje de error de un control, ya traducido; como campo, para pasarlo también a app-line-editor. */
  readonly errorFor = (path: string): string | null => {
    this.formEvents();
    this.language();
    return controlErrorMessage(this.form.get(path), this.translate);
  };

  submit<T>(request: (idempotencyKey: string) => Observable<T>, done: (result: T) => void): void {
    if (this.saving()) {
      return;
    }
    this.message.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.saving.set(true);
    request(this.idempotencyKey)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.saving.set(false);
          this.stale.set(false);
          done(result);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const problem = toProblem(error);
          if (problem) {
            // El servidor llegó a responder: el siguiente intento es otra petición.
            this.idempotencyKey = crypto.randomUUID();
            this.reject(problem);
          }
        },
      });
  }

  private reject(problem: Problem): void {
    if (problem.status === 412) {
      this.stale.set(true);
      return;
    }
    if (problem.status === 409) {
      const control = this.form.get(this.conflicts[problem.code] ?? '');
      if (control) {
        setServerError(control, problem.code, problem.detail);
        this.focusFirstInvalid();
      } else {
        this.message.set(this.textFor(problem.code, problem.detail ?? problem.title));
      }
      return;
    }
    if (problem.status === 422) {
      // El contrato señala el importe dentro del dinero (`lines[0].unitPrice.amount`); el campo es el dinero.
      const errors = (problem.errors ?? []).map((error) => ({
        ...error,
        field: error.field.replace(/\.amount$/, ''),
      }));
      const unmatched = applyServerErrors(this.form, { ...problem, errors }) ?? [];
      if (unmatched.length || !errors.length) {
        const [first] = unmatched;
        this.message.set(
          this.textFor(first?.code ?? problem.code, first?.message ?? problem.title),
        );
      }
      this.focusFirstInvalid();
    }
  }

  private textFor(code: string, fallback: string): string {
    for (const key of [`errors.${code}`, `validation.${code}`]) {
      const text = this.translate.instant(key) as unknown;
      if (typeof text === 'string' && text !== key) {
        return text;
      }
    }
    return fallback;
  }

  private focusFirstInvalid(): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>('[aria-invalid="true"], .ng-invalid.ng-touched input')
          ?.focus(),
      { injector: this.injector },
    );
  }
}

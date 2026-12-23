import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  tone: ToastTone;
  /** Texto ya traducido. */
  message: string;
  /** Traza del servidor, para errores (se muestra en pequeño). */
  traceId?: string;
}

/** Quien pinta los avisos: `app-toaster`, que se carga aparte (`toaster.ts`). */
export interface ToastRenderer {
  show(toast: Toast): void;
  dismiss(id: number): void;
}

/**
 * Avisos efímeros (paso 0.27). El texto llega traducido; el estado se anuncia siempre con texto, no solo color.
 *
 * Aquí solo está la lista de avisos vivos, que cualquiera puede ampliar desde el arranque; `app-toaster` los pinta
 * cuando se ha cargado, también los que llegaron antes. Un aviso sale de `items` cuando se retira de la pantalla.
 */
@Injectable({ providedIn: 'root' })
export class Toasts {
  private nextId = 0;
  private renderer: ToastRenderer | null = null;
  readonly items = signal<Toast[]>([]);

  show(tone: ToastTone, message: string, traceId?: string): number {
    const toast: Toast = { id: this.nextId++, tone, message, traceId };
    this.items.update((items) => [...items, toast]);
    this.renderer?.show(toast);
    return toast.id;
  }

  success(message: string): number {
    return this.show('success', message);
  }

  error(message: string, traceId?: string): number {
    return this.show('error', message, traceId);
  }

  dismiss(id: number): void {
    this.forget(id);
    this.renderer?.dismiss(id);
  }

  attach(renderer: ToastRenderer): void {
    this.renderer = renderer;
    this.items().forEach((toast) => renderer.show(toast));
  }

  detach(): void {
    this.renderer = null;
  }

  /** El aviso ha salido de pantalla. */
  forget(id: number): void {
    this.items.update((items) => items.filter((toast) => toast.id !== id));
  }
}

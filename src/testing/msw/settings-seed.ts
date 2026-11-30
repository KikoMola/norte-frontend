import type { PaymentMethod, TaxType, TaxTypeInput } from '../../app/api';

/** Identificadores fijos para que tests y E2E naveguen a un tipo o forma de pago concretos. */
export const VAT_GENERAL_ID = '7a1f0000-0000-4000-8000-000000000001';
export const TRANSFER_30_ID = '7b2f0000-0000-4000-8000-000000000002';

const CREATED = '2026-11-01T09:00:00Z';

/** Tramo vigente hoy de una lista de tramos (el que empieza más tarde sin pasar de hoy), como en el backend. */
export function currentRate(
  rates: TaxTypeInput['rates'],
  today = new Date(),
): TaxType['currentRate'] {
  const day = today.toISOString().slice(0, 10);
  return (
    [...rates]
      .filter((rate) => rate.validFrom <= day)
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? null
  );
}

function taxType(id: string, input: TaxTypeInput): TaxType {
  const rates = [...input.rates].sort((a, b) => b.validFrom.localeCompare(a.validFrom));
  return {
    ...input,
    id,
    isDefault: input.isDefault ?? false,
    rates,
    currentRate: currentRate(rates),
    createdAt: CREATED,
    updatedAt: CREATED,
  };
}

/** Los mismos tipos con los que nace un tenant en el backend (TaxTypeSeeder). */
export function seedTaxTypes(): TaxType[] {
  const since2012 = '2012-09-01';
  return [
    taxType(VAT_GENERAL_ID, {
      kind: 'vat',
      name: 'IVA general',
      isDefault: true,
      rates: [{ validFrom: since2012, rate: '21', equivalenceSurcharge: '5.2' }],
    }),
    taxType('7a1f0000-0000-4000-8000-000000000002', {
      kind: 'vat',
      name: 'IVA reducido',
      rates: [{ validFrom: since2012, rate: '10', equivalenceSurcharge: '1.4' }],
    }),
    taxType('7a1f0000-0000-4000-8000-000000000003', {
      kind: 'vat',
      name: 'IVA superreducido',
      rates: [{ validFrom: since2012, rate: '4', equivalenceSurcharge: '0.5' }],
    }),
    taxType('7a1f0000-0000-4000-8000-000000000004', {
      kind: 'vat',
      name: 'Exento de IVA',
      rates: [{ validFrom: since2012, rate: '0', equivalenceSurcharge: null }],
    }),
    taxType('7a1f0000-0000-4000-8000-000000000005', {
      kind: 'withholding',
      name: 'IRPF alquileres',
      rates: [{ validFrom: '2016-01-01', rate: '19' }],
    }),
    taxType('7a1f0000-0000-4000-8000-000000000006', {
      kind: 'withholding',
      name: 'IRPF nuevos profesionales',
      rates: [{ validFrom: '2015-01-01', rate: '7' }],
    }),
    taxType('7a1f0000-0000-4000-8000-000000000007', {
      kind: 'withholding',
      name: 'IRPF profesionales',
      isDefault: true,
      rates: [{ validFrom: '2015-07-12', rate: '15' }],
    }),
  ];
}

/** Las mismas formas de pago con las que nace un tenant en el backend (PaymentMethodSeeder), por nombre. */
export function seedPaymentMethods(): PaymentMethod[] {
  const method = (
    id: string,
    name: string,
    means: PaymentMethod['means'],
    installments: PaymentMethod['installments'],
    isDefault = false,
  ): PaymentMethod => ({
    id,
    name,
    means,
    isDefault,
    installments,
    createdAt: CREATED,
    updatedAt: CREATED,
  });
  return [
    method('7b2f0000-0000-4000-8000-000000000005', 'Efectivo', 'cash', [
      { days: 0, percentage: '100' },
    ]),
    method(
      '7b2f0000-0000-4000-8000-000000000003',
      'Recibo domiciliado a 30 y 60 días',
      'direct_debit',
      [
        { days: 30, percentage: '50' },
        { days: 60, percentage: '50' },
      ],
    ),
    method('7b2f0000-0000-4000-8000-000000000004', 'Tarjeta', 'card', [
      { days: 0, percentage: '100' },
    ]),
    method(TRANSFER_30_ID, 'Transferencia a 30 días', 'transfer', [
      { days: 30, percentage: '100' },
    ]),
    method(
      '7b2f0000-0000-4000-8000-000000000001',
      'Transferencia al contado',
      'transfer',
      [{ days: 0, percentage: '100' }],
      true,
    ),
  ];
}

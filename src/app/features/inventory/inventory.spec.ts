import { describe, expect, it } from 'vitest';

import { documentRoute } from './inventory-format';

describe('documentRoute', () => {
  const document = { id: 'd1', number: 'AL-1' };

  it('lleva a la recepción o al albarán', () => {
    expect(documentRoute({ kind: 'receipt', document })).toEqual(['/recepciones', 'd1']);
    expect(documentRoute({ kind: 'delivery', document })).toEqual(['/albaranes', 'd1']);
  });

  it('un recuento o un traspaso no tienen documento', () => {
    expect(documentRoute({ kind: 'adjustment', document: null })).toBeNull();
    expect(documentRoute({ kind: 'transfer' })).toBeNull();
  });
});

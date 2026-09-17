import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/errors.js';
import { siteId } from '../src/ids.js';
import type { SiteDetails } from '../src/site.js';
import * as Sites from '../src/site.js';

const details = (overrides: Partial<SiteDetails> = {}): SiteDetails => ({
  name: 'Obra Rua Inventada',
  location: 'Rua Inventada, 120',
  sheetType: 'SEMANAL',
  attendanceControl: 'ENCARREGADO_PERIODICO',
  footer: 'Confira com o encarregado antes de assinar.',
  ...overrides,
});

const ONE = siteId('obra-rua-inventada');
const OTHER = siteId('obra-travessa-ficticia');

describe('registering a site', () => {
  it('keeps what was filled in, trimmed, and starts active', () => {
    const registered = Sites.site(
      ONE,
      details({
        name: '  Obra Rua Inventada ',
        location: ' Rua Inventada, 120 ',
      }),
    );

    expect(registered).toEqual({
      id: ONE,
      name: 'Obra Rua Inventada',
      location: 'Rua Inventada, 120',
      sheetType: 'SEMANAL',
      attendanceControl: 'ENCARREGADO_PERIODICO',
      footer: 'Confira com o encarregado antes de assinar.',
      active: true,
    });
  });

  it('refuses a site with no name or no location', () => {
    expect(() => Sites.site(ONE, details({ name: '  ' }))).toThrow(
      'Nome da obra não pode ser vazio.',
    );
    expect(() => Sites.site(ONE, details({ location: '' }))).toThrow(
      'Local da obra não pode ser vazio.',
    );
  });
});

describe('two sites with the same name', () => {
  const existing = [Sites.site(ONE, details())];

  it('are refused, whatever the case and the spaces', () => {
    // O mesmo nome digitado duas vezes é a mesma obra cadastrada duas vezes.
    expect(() =>
      Sites.refuseDuplicateName('  obra rua   INVENTADA ', existing),
    ).toThrow('Já existe uma obra com o nome "Obra Rua Inventada".');
  });

  it('are not a clash when the site is keeping its own name', () => {
    expect(() =>
      Sites.refuseDuplicateName('Obra Rua Inventada', existing, ONE),
    ).not.toThrow();
    expect(() =>
      Sites.refuseDuplicateName('Obra Rua Inventada', existing, OTHER),
    ).toThrow(DomainError);
  });
});

describe('deactivating a site', () => {
  it('is refused while people are still registered there', () => {
    // O dia vazio vale presença: tirar a obra do painel com gente nela deixaria
    // a presença dessa gente correndo onde ninguém olha.
    const active = Sites.site(ONE, details());
    expect(() => Sites.refuseDeactivating(active, 3)).toThrow(
      /ainda tem 3 funcionários cadastrados/,
    );
    expect(() => Sites.refuseDeactivating(active, 1)).toThrow(
      /ainda tem 1 funcionário cadastrado:/,
    );
  });

  it('goes ahead for an empty site, and only once', () => {
    expect(() =>
      Sites.refuseDeactivating(Sites.site(ONE, details()), 0),
    ).not.toThrow();
    expect(() =>
      Sites.refuseDeactivating(Sites.site(ONE, details(), false), 0),
    ).toThrow('A obra Obra Rua Inventada já está inativa.');
  });

  it('can be undone, and only on an inactive site', () => {
    expect(() =>
      Sites.refuseReactivating(Sites.site(ONE, details(), false)),
    ).not.toThrow();
    expect(() => Sites.refuseReactivating(Sites.site(ONE, details()))).toThrow(
      'A obra Obra Rua Inventada já está ativa.',
    );
  });
});

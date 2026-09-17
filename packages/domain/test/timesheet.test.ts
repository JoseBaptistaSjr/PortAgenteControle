import { describe, expect, it } from 'vitest';
import * as Employments from '../src/employment.js';
import { siteId } from '../src/ids.js';
import type { SheetType } from '../src/site.js';
import * as Sites from '../src/site.js';
import type { SheetCandidate } from '../src/timesheet.js';
import * as Timesheets from '../src/timesheet.js';
import * as WorkDates from '../src/work-date.js';

const day = (text: string) => WorkDates.workDate(text);
const SITE = siteId('obra-1');
const OTHER = siteId('obra-2');

const site = (sheetType: SheetType = 'SEMANAL', active = true) =>
  Sites.site(
    SITE,
    {
      name: 'Obra Rua Inventada',
      location: 'Rua Inventada, 120',
      sheetType,
      attendanceControl: 'INTERNO_DIARIO',
      footer: 'Confira com o encarregado antes de assinar.',
    },
    active,
  );

const person = (
  name: string,
  history = Employments.hire(day('2026-01-05'), SITE),
): SheetCandidate => ({ name, role: 'Pedreiro', history });

describe('a semana da folha', () => {
  it('começa na segunda-feira do dia pedido', () => {
    // 23/09/2026 é uma quarta; a semana dela começa em 21/09.
    expect(Timesheets.weekOf(day('2026-09-23'))).toBe('2026-09-21');
    expect(Timesheets.weekOf(day('2026-09-21'))).toBe('2026-09-21');
    expect(Timesheets.weekOf(day('2026-09-26'))).toBe('2026-09-21');
  });

  it('manda o domingo para a semana que começa no dia seguinte', () => {
    // Quem imprime no domingo está imprimindo a semana que vem.
    expect(Timesheets.weekOf(day('2026-09-27'))).toBe('2026-09-28');
  });

  it('vai de segunda a sábado, sem o domingo', () => {
    expect(Timesheets.weekDays(day('2026-09-21'))).toEqual([
      '2026-09-21',
      '2026-09-22',
      '2026-09-23',
      '2026-09-24',
      '2026-09-25',
      '2026-09-26',
    ]);
  });
});

describe('quem entra na folha', () => {
  it('é quem está na obra em algum dia dela, com a função ao lado do nome', () => {
    const folha = Timesheets.weeklySheet(
      site(),
      [person('Alfa Fulano'), person('Bravo Beltrano')],
      day('2026-09-23'),
    );

    expect(folha.lines).toEqual([
      { workerName: 'Alfa Fulano', role: 'Pedreiro' },
      { workerName: 'Bravo Beltrano', role: 'Pedreiro' },
    ]);
    expect(folha.days).toHaveLength(6);
    expect(folha.siteName).toBe('Obra Rua Inventada');
    expect(folha.footer).toBe('Confira com o encarregado antes de assinar.');
  });

  it('inclui quem chega no meio da semana, e deixa de fora quem já saiu', () => {
    // A folha é papel em branco: quem entrou na quarta assina de quarta em
    // diante, e quem saiu antes da semana não tem o que assinar.
    const chegou = person(
      'Charlie Sicrano',
      Employments.hire(day('2026-09-23'), SITE),
    );
    const saiu = person(
      'Delta Fulano',
      Employments.dismiss(
        Employments.hire(day('2026-01-05'), SITE),
        day('2026-09-18'),
      ),
    );

    const folha = Timesheets.weeklySheet(
      site(),
      [chegou, saiu],
      day('2026-09-21'),
    );
    expect(folha.lines.map((line) => line.workerName)).toEqual([
      'Charlie Sicrano',
    ]);
  });

  it('deixa de fora quem está em outra obra naqueles dias', () => {
    const transferido = person(
      'Eco Beltrano',
      Employments.transfer(
        Employments.hire(day('2026-01-05'), SITE),
        OTHER,
        day('2026-09-21'),
      ),
    );

    expect(() =>
      Timesheets.weeklySheet(site(), [transferido], day('2026-09-21')),
    ).toThrow(
      /Ninguém está na obra Obra Rua Inventada na semana de 21\/09\/2026 a 26\/09\/2026/,
    );
  });
});

describe('a folha diária', () => {
  it('é de um dia só, e da obra que assina por dia', () => {
    const folha = Timesheets.dailySheet(
      site('DIARIA'),
      [person('Alfa Fulano')],
      day('2026-09-23'),
    );

    expect(folha.kind).toBe('DIARIA');
    expect(folha.days).toEqual(['2026-09-23']);
  });

  it('recusa o dia em que a pessoa ainda não estava na obra', () => {
    expect(() =>
      Timesheets.dailySheet(
        site('DIARIA'),
        [person('Alfa Fulano', Employments.hire(day('2026-09-24'), SITE))],
        day('2026-09-23'),
      ),
    ).toThrow(/Ninguém está na obra Obra Rua Inventada em 23\/09\/2026/);
  });
});

describe('o que a obra recusa imprimir', () => {
  it('a folha do tipo que ela não usa', () => {
    // O tipo é do canteiro: um assina por dia, o outro assina a semana inteira.
    expect(() =>
      Timesheets.weeklySheet(
        site('DIARIA'),
        [person('Alfa')],
        day('2026-09-21'),
      ),
    ).toThrow(
      'A obra Obra Rua Inventada é de folha diária: imprima a folha do dia.',
    );
    expect(() =>
      Timesheets.dailySheet(
        site('SEMANAL'),
        [person('Alfa')],
        day('2026-09-21'),
      ),
    ).toThrow(
      'A obra Obra Rua Inventada é de folha semanal: imprima a folha da semana.',
    );
  });

  it('folha nenhuma, quando a frequência chega por outro caminho', () => {
    expect(() =>
      Timesheets.weeklySheet(
        site('NENHUMA'),
        [person('Alfa')],
        day('2026-09-21'),
      ),
    ).toThrow(/não usa folha de ponto/);
  });

  it('folha de obra inativa', () => {
    expect(() =>
      Timesheets.weeklySheet(
        site('SEMANAL', false),
        [person('Alfa')],
        day('2026-09-21'),
      ),
    ).toThrow(
      'A obra Obra Rua Inventada está inativa: não há folha a imprimir.',
    );
  });
});

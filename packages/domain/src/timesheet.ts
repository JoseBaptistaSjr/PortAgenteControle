import type { EmploymentHistory } from './employment.js';
import * as Employments from './employment.js';
import { DomainError } from './errors.js';
import type { Site } from './site.js';
import type { WorkDate } from './work-date.js';
import * as WorkDates from './work-date.js';

/**
 * A folha de ponto: o papel que vai para a obra e volta assinado.
 *
 * É o caminho contrário do resto do sistema — aqui nada é apurado, e sim
 * impresso em branco para alguém preencher à mão. Por isso ela não sabe de
 * fechamento nem de lançamento: sabe quem está na obra, e em que dias.
 */
export interface Timesheet {
  readonly kind: 'SEMANAL' | 'DIARIA';
  readonly siteName: string;
  readonly location: string;
  /** O que a obra manda escrever no pé da folha. Pode ser vazio. */
  readonly footer: string;
  /** Segunda a sábado, na semanal; um dia, na diária. */
  readonly days: readonly WorkDate[];
  readonly lines: readonly TimesheetLine[];
}

/** Uma pessoa na folha: quem assina, e a função ao lado do nome. */
export interface TimesheetLine {
  readonly workerName: string;
  readonly role: string;
}

/** Quem está na obra, para a folha saber quem imprimir. */
export interface SheetCandidate {
  readonly name: string;
  readonly role: string;
  readonly history: EmploymentHistory;
}

/**
 * A segunda-feira da semana de um dia — a folha semanal começa nela.
 *
 * Domingo pertence à semana que começa no dia seguinte: a folha vai de segunda
 * a sábado, e quem imprime no domingo está imprimindo a semana que vem.
 */
export function weekOf(day: WorkDate): WorkDate {
  if (WorkDates.dayOfWeek(day) === 0) return WorkDates.nextDay(day);
  let monday = day;
  while (WorkDates.dayOfWeek(monday) !== 1) {
    monday = WorkDates.previousDay(monday);
  }
  return monday;
}

/** Segunda a sábado — o domingo não entra, porque não se trabalha nele. */
export function weekDays(monday: WorkDate): readonly WorkDate[] {
  const days = [monday];
  while (days.length < 6) {
    const last = days[days.length - 1];
    if (last === undefined) break;
    days.push(WorkDates.nextDay(last));
  }
  return days;
}

/**
 * Quem esteve na obra em algum dia da folha.
 *
 * Quem chega no meio da semana assina os dias dele, quem saiu antes não vai no
 * papel, e quem estava em outra obra naqueles dias assina lá. Exportada para
 * quem imprime várias obras de uma vez saber quais têm folha — pular uma obra
 * vazia não pode depender de ler a mensagem de uma recusa.
 */
export function linesFor(
  site: Site,
  people: readonly SheetCandidate[],
  days: readonly WorkDate[],
): readonly TimesheetLine[] {
  return people
    .filter((person) =>
      days.some(
        (day) =>
          Employments.standingOn(person.history, day) === 'EMPLOYED' &&
          Employments.siteOn(person.history, day) === site.id,
      ),
    )
    .map((person) => ({ workerName: person.name, role: person.role }));
}

export function weeklySheet(
  site: Site,
  people: readonly SheetCandidate[],
  week: WorkDate,
): Timesheet {
  const days = weekDays(weekOf(week));
  requirePrintable(site, 'SEMANAL');
  return sheet(site, people, days, 'SEMANAL');
}

export function dailySheet(
  site: Site,
  people: readonly SheetCandidate[],
  day: WorkDate,
): Timesheet {
  requirePrintable(site, 'DIARIA');
  return sheet(site, people, [day], 'DIARIA');
}

/**
 * A obra imprime a folha do tipo que ela é, e só enquanto está ativa.
 *
 * O tipo não é preferência de quem imprime: é do canteiro — um assina por dia,
 * o outro assina a semana inteira numa folha só. Imprimir o tipo errado é
 * mandar para a obra um papel que ela não sabe preencher.
 */
function requirePrintable(site: Site, wanted: 'SEMANAL' | 'DIARIA'): void {
  if (!site.active) {
    throw new DomainError(
      `A obra ${site.name} está inativa: não há folha a imprimir.`,
    );
  }
  if (site.sheetType === 'NENHUMA') {
    throw new DomainError(
      `A obra ${site.name} não usa folha de ponto: a frequência dela chega por outro caminho.`,
    );
  }
  if (site.sheetType !== wanted) {
    throw new DomainError(
      site.sheetType === 'DIARIA'
        ? `A obra ${site.name} é de folha diária: imprima a folha do dia.`
        : `A obra ${site.name} é de folha semanal: imprima a folha da semana.`,
    );
  }
}

function sheet(
  site: Site,
  people: readonly SheetCandidate[],
  days: readonly WorkDate[],
  kind: 'SEMANAL' | 'DIARIA',
): Timesheet {
  const first = days[0];
  const last = days[days.length - 1];
  /* c8 ignore next -- os dias vêm montados aqui do lado, nunca vazios */
  if (first === undefined || last === undefined) {
    throw new DomainError('A folha precisa de pelo menos um dia.');
  }

  const lines = linesFor(site, people, days);

  if (lines.length === 0) {
    throw new DomainError(
      kind === 'SEMANAL'
        ? `Ninguém está na obra ${site.name} na semana de ${WorkDates.format(first)} a ${WorkDates.format(last)}: não há folha a imprimir.`
        : `Ninguém está na obra ${site.name} em ${WorkDates.format(first)}: não há folha a imprimir.`,
    );
  }

  return {
    kind,
    siteName: site.name,
    location: site.location,
    footer: site.footer,
    days,
    lines,
  };
}

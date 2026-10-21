import type { Cents } from '@portagentecontrole/domain';
import type {
  AttendanceControl,
  Bond,
  WorkDate,
  SheetType,
} from '@portagentecontrole/domain';
import {
  DomainError,
  FoodBaskets,
  Money,
  WorkDates,
} from '@portagentecontrole/domain';

/**
 * O que chega na requisição, conferido antes de virar valor do domínio.
 *
 * Mora aqui o que confere um valor vindo de fora: a data, o dinheiro, o mês e
 * cada lista fechada de opção. São as recusas que o domínio não pode fazer,
 * porque a requisição não chega até lá — e a mensagem delas é a que o usuário
 * lê.
 */
export function dayOf(value: string | undefined, subject: string): WorkDate {
  if (value === undefined || value === '') {
    throw new DomainError(`Informe a data ${subject}.`);
  }
  return WorkDates.workDate(value);
}

export function centsOf(value: number | undefined, subject: string): Cents {
  if (value === undefined || !Number.isInteger(value) || value < 0) {
    throw new DomainError(
      `${subject} precisa ser um valor em centavos, inteiro e não negativo.`,
    );
  }
  return Money.cents(value);
}

/** O mês escrito como AAAA-MM, validado pelo calendário do domínio. */
export function monthFrom(
  text: string | undefined,
): ReturnType<typeof FoodBaskets.month> {
  const match = /^(\d{4})-(\d{2})$/.exec(text ?? '');
  if (match === null) {
    throw new DomainError('Informe o mês no formato AAAA-MM, como 2026-08.');
  }
  return FoodBaskets.month(Number(match[1]), Number(match[2]));
}

export function kindOf(
  value: string | undefined,
): 'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENCE' {
  if (value === 'SICK_NOTE') return 'SICK_NOTE';
  if (value === 'ABSENCE') return 'ABSENCE';
  if (value === 'HALF_DAY') return 'HALF_DAY';
  if (value === undefined || value === 'WORKED') return 'WORKED';
  throw new DomainError(
    `"${value}" não é um lançamento: são falta, meia diária, atestado ou dia trabalhado.`,
  );
}

export function regimeOf(
  value: string | undefined,
): 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO' {
  if (value === 'SEM_GRATIFICACAO') return 'SEM_GRATIFICACAO';
  if (value === 'FORA_DO_CALCULO') return 'FORA_DO_CALCULO';
  if (value === undefined || value === 'PROPRIO') return 'PROPRIO';
  throw new DomainError(
    `"${value}" não é um regime: são próprio, sem gratificação ou fora do cálculo.`,
  );
}

export function bondOf(value: string): Bond {
  if (
    value === 'COM_CARTEIRA' ||
    value === 'SEM_CARTEIRA' ||
    value === 'TERCEIRIZADO' ||
    value === 'DIARISTA' ||
    value === 'NAO_INFORMADO'
  ) {
    return value;
  }
  throw new DomainError(
    `"${value}" não é um vínculo: são com carteira, sem carteira, terceirizado, diarista ou não informado.`,
  );
}

export function sheetTypeOf(value: string | undefined): SheetType {
  if (value === 'SEMANAL' || value === 'DIARIA' || value === 'NENHUMA') {
    return value;
  }
  throw new DomainError(
    value === undefined
      ? 'Informe o tipo de folha da obra: semanal, diária ou sem folha.'
      : `"${value}" não é um tipo de folha: são semanal, diária ou sem folha.`,
  );
}

export function attendanceControlOf(
  value: string | undefined,
): AttendanceControl {
  if (value === 'INTERNO_DIARIO' || value === 'ENCARREGADO_PERIODICO') {
    return value;
  }
  throw new DomainError(
    value === undefined
      ? 'Informe como a frequência da obra chega: apurada no dia ou informada pelo encarregado.'
      : `"${value}" não é um controle de frequência: são apurada no dia ou informada pelo encarregado.`,
  );
}

export const SOURCES = [
  'MANUAL',
  'FOLHA_ASSINADA',
  'ENCARREGADO',
  'AJUSTE',
] as const;

/** De onde veio a informação — sem ela, é o próprio escritório: manual. */
export function sourceOf(value: string | undefined): (typeof SOURCES)[number] {
  if (value === undefined || value === '') return 'MANUAL';
  const found = SOURCES.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError(
      `Fonte "${value}" não existe: use manual, folha assinada, encarregado ou ajuste.`,
    );
  }
  return found;
}

export const CHECKPOINT_KINDS = [
  'QUINTA_PRIMEIRA_SEMANA',
  'QUINTA_SEGUNDA_SEMANA',
  'FECHAMENTO_QUINZENA',
  'AJUSTE_MANUAL',
  'OUTRO',
] as const;

export function checkpointKindOf(
  value: string | undefined,
): (typeof CHECKPOINT_KINDS)[number] {
  const found = CHECKPOINT_KINDS.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError(
      'Informe o tipo do checkpoint: quinta da primeira semana, quinta da segunda semana, fechamento da quinzena, ajuste manual ou outro.',
    );
  }
  return found;
}

export const CHECKPOINT_STATUSES = [
  'PENDENTE',
  'CONFERIDO',
  'DESCARTADO',
] as const;

export function checkpointStatusOf(
  value: string | undefined,
): (typeof CHECKPOINT_STATUSES)[number] {
  const found = CHECKPOINT_STATUSES.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError(
      'A situação de um checkpoint é pendente, conferido ou descartado.',
    );
  }
  return found;
}

export const LEAVE_KINDS = ['AFASTADO', 'FERIAS', 'SUMIDO'] as const;

export function leaveKindOf(
  value: string | undefined,
): (typeof LEAVE_KINDS)[number] {
  const found = LEAVE_KINDS.find((each) => each === value);
  if (found === undefined) {
    throw new DomainError('Informe o tipo: afastado, férias ou sumido.');
  }
  return found;
}

/** Uma linha da tabela de recibos manuais, ainda sem o cadastro da pessoa. */
export interface ManualLineRequest {
  readonly workerId: string;
  readonly amount: Cents | undefined;
  readonly bonus: Cents | undefined;
}

/**
 * As linhas dos recibos manuais, como vêm no endereço:
 * `func-01:120000:30000,func-02:90000` — a pessoa, o salário e a
 * gratificação, em centavos. O salário vazio (`func-01::30000`) pede só a
 * gratificação.
 *
 * Vai no endereço, e não num corpo, porque gerar o PDF não grava nada: é uma
 * leitura, aberta pelo navegador como os outros documentos.
 */
export function manualLinesOf(
  text: string | undefined,
): readonly ManualLineRequest[] {
  const seen = new Set<string>();
  return (text ?? '')
    .split(',')
    .filter((each) => each.trim() !== '')
    .map((each) => {
      const [workerId = '', amount, bonus, ...rest] = each.split(':');
      if (workerId === '' || rest.length > 0) {
        throw new DomainError(
          `"${each}" não é uma linha de recibo: use pessoa:salário:gratificação, em centavos.`,
        );
      }
      if (seen.has(workerId)) {
        throw new DomainError(
          `A pessoa ${workerId} aparece duas vezes na tabela de recibos.`,
        );
      }
      seen.add(workerId);
      return {
        workerId,
        amount: optionalCentsOf(amount, workerId),
        bonus: optionalCentsOf(bonus, workerId),
      };
    });
}

function optionalCentsOf(
  text: string | undefined,
  workerId: string,
): Cents | undefined {
  if (text === undefined || text === '') return undefined;
  if (!/^\d+$/.test(text)) {
    throw new DomainError(
      `O valor "${text}" de ${workerId} precisa ser em centavos, só com dígitos.`,
    );
  }
  return Money.cents(Number(text));
}

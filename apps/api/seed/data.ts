import type { WorkDate } from '@portagentecontrole/domain';
import {
  BONUS_PER_DAY,
  Employments,
  WorkDates,
  siteId,
} from '@portagentecontrole/domain';
import type { EmploymentHistory } from '@portagentecontrole/domain';
import { inventedLogo } from './logo.js';
import { random } from './random.js';
import { SITE_NAMES, workerNames } from './names.js';

/**
 * The demonstration data, built by code and never read from a file.
 *
 * Pure on purpose: it decides what the database will hold without touching
 * the database, so its determinism can be tested without Postgres running.
 */

/** Fixed seed. Changing it changes every generated value, so it does not
 * change. */
export const SEED = 20260901;

/**
 * The demo calendar is fixed, not relative to today.
 *
 * A seed anchored on the real date would build a different database every
 * day, and then no test could say what anyone worked. The clock the API uses
 * is injectable for the same reason.
 */
export const CLOSED_PERIOD = {
  start: WorkDates.workDate('2026-08-01'),
  end: WorkDates.workDate('2026-08-15'),
} as const;

export const OPEN_PERIOD = {
  start: WorkDates.workDate('2026-08-16'),
  end: WorkDates.workDate('2026-08-31'),
} as const;

/** How far the open fortnight has been tallied. Past it, nobody has looked. */
export const TALLIED_UNTIL = WorkDates.workDate('2026-08-25');

export interface SeedSite {
  readonly id: string;
  readonly name: string;
  readonly location: string;
  readonly sheetType: 'SEMANAL' | 'DIARIA' | 'NENHUMA';
  readonly attendanceControl: 'INTERNO_DIARIO' | 'ENCARREGADO_PERIODICO';
  /** O que a obra manda escrever no pé da folha de ponto. */
  readonly footer: string;
  readonly active: boolean;
  /** Como a obra é chamada no dia a dia. */
  readonly nicknames: readonly string[];
}

export interface SeedWorker {
  readonly id: string;
  readonly name: string;
  /** A obra onde a pessoa foi admitida. A de cada dia está no vínculo. */
  readonly siteId: string;
  readonly role: string;
  readonly bond:
    | 'COM_CARTEIRA'
    | 'SEM_CARTEIRA'
    | 'TERCEIRIZADO'
    | 'DIARISTA'
    | 'NAO_INFORMADO';
  readonly notes: string;
  /** Como a pessoa é chamada na obra. */
  readonly nicknames: readonly string[];
  /** Como a pessoa é remunerada. Eixo próprio, não derivado do vínculo. */
  readonly regime: 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO';
  /** A diária vigente — ausente para quem está fora do cálculo, que é o
   * estado normal dela e não uma lacuna. */
  readonly dailyWageCents: number | undefined;
  readonly allowanceCents: number;
}

export interface SeedPeriod {
  readonly id: string;
  readonly start: WorkDate;
  readonly end: WorkDate;
  readonly status: 'OPEN' | 'CLOSED';
}

export interface SeedEntry {
  readonly id: string;
  readonly workerId: string;
  readonly periodId: string;
  readonly day: WorkDate;
  readonly kind: 'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENCE';
  /** Only a shortfall — an absence or half a day — is ever excused. */
  readonly waived: boolean;
}

export interface SeedWageBase {
  readonly periodId: string;
  readonly workerId: string;
  readonly regime: 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO';
  /** Cópia do cadastro, ausente inclusive — nunca zero no lugar de ausente. */
  readonly dailyWageCents: number | undefined;
  readonly bonusPerDayCents: number;
  readonly allowanceCents: number;
  /** O vínculo, congelado junto: ele decide se o dia abonado é pago. */
  readonly bond: SeedWorker['bond'];
}

/** Um trecho do vínculo de alguém, os dois dias incluídos. */
/** O recado da quinzena sobre alguém — texto livre, um por par. */
export interface SeedNote {
  readonly periodId: string;
  readonly workerId: string;
  readonly text: string;
}

/** Uns dias em outra obra, e de volta: registro, sem mexer no vínculo. */
export interface SeedMovement {
  readonly id: string;
  readonly workerId: string;
  readonly fromSiteId: string;
  readonly toSiteId: string;
  readonly start: WorkDate;
  readonly end: WorkDate;
  readonly reason: string;
  readonly reportedBy: string;
  readonly source: 'MANUAL' | 'FOLHA_ASSINADA' | 'ENCARREGADO' | 'AJUSTE';
}

/** Uma coleta de informação do encarregado de uma obra. */
export interface SeedCheckpoint {
  readonly id: string;
  readonly siteId: string;
  readonly collectedOn: WorkDate;
  readonly kind:
    | 'QUINTA_PRIMEIRA_SEMANA'
    | 'QUINTA_SEGUNDA_SEMANA'
    | 'FECHAMENTO_QUINZENA'
    | 'AJUSTE_MANUAL'
    | 'OUTRO';
  readonly coversFrom: WorkDate;
  readonly coversTo: WorkDate;
  readonly reportedBy: string;
  readonly receivedBy: string;
  readonly summary: string;
  readonly notes: string;
  readonly status: 'PENDENTE' | 'CONFERIDO' | 'DESCARTADO';
}

/** Afastado, de férias ou sumido: um período em que a pessoa não trabalha. */
export interface SeedLeave {
  readonly id: string;
  readonly workerId: string;
  readonly kind: 'AFASTADO' | 'FERIAS' | 'SUMIDO';
  readonly start: WorkDate;
  readonly end: WorkDate | undefined;
  readonly note: string;
}

/** Uma linha da agenda do escritório. */
export interface SeedReminder {
  readonly id: string;
  readonly day: WorkDate;
  readonly text: string;
  readonly done: boolean;
}

export interface SeedEmployment {
  readonly workerId: string;
  readonly siteId: string;
  readonly start: WorkDate;
  readonly end: WorkDate | undefined;
}

/**
 * Quando todo mundo foi admitido, e as três exceções que a demonstração
 * precisa mostrar.
 *
 * Bravo sai no meio da quinzena fechada, e perde a gratificação dela. Quilo
 * entra no meio da aberta, e ganha a dele pelos dias trabalhados. Os dois são
 * do regime próprio — sem gratificação a diferença não apareceria —, da mesma
 * obra, que não é a da captura da apuração, e nenhum tem adiantamento.
 *
 * Tango, da mesma obra, é transferido para a Obra Rua Inventada no meio da
 * quinzena aberta: cada obra lança os dias dele, e só a de destino o paga.
 */
export const ADMITTED_ON = WorkDates.workDate('2026-01-05');
export const LEAVES = {
  workerId: 'func-02',
  on: WorkDates.workDate('2026-08-07'),
};
export const ARRIVES = {
  workerId: 'func-11',
  on: WorkDates.workDate('2026-08-19'),
};
export const MOVES = {
  workerId: 'func-20',
  to: 'obra-1',
  on: WorkDates.workDate('2026-08-24'),
};

function historyFor(worker: {
  readonly id: string;
  readonly siteId: string;
}): EmploymentHistory {
  const where = siteId(worker.siteId);
  if (worker.id === ARRIVES.workerId)
    return Employments.hire(ARRIVES.on, where);
  const hired = Employments.hire(ADMITTED_ON, where);
  if (worker.id === LEAVES.workerId) {
    return Employments.dismiss(hired, LEAVES.on);
  }
  if (worker.id === MOVES.workerId) {
    return Employments.transfer(hired, siteId(MOVES.to), MOVES.on);
  }
  return hired;
}

/** Um adiantamento, com o valor cheio. O saldo não existe como campo. */
export interface SeedAdvance {
  readonly id: string;
  readonly workerId: string;
  readonly totalCents: number;
}

/** Uma parcela, cobrada num fechamento escolhido. */
export interface SeedInstalment {
  readonly id: string;
  readonly advanceId: string;
  readonly periodId: string;
  readonly amountCents: number;
}

/** A empresa que emite os recibos da demonstração, inventada como o resto. */
export interface SeedCompany {
  readonly name: string;
  readonly city: string;
  readonly logo: Uint8Array;
  readonly logoType: string;
}

export interface SeedData {
  readonly company: SeedCompany;
  readonly sites: readonly SeedSite[];
  readonly workers: readonly SeedWorker[];
  readonly periods: readonly SeedPeriod[];
  readonly advances: readonly SeedAdvance[];
  readonly instalments: readonly SeedInstalment[];
  readonly entries: readonly SeedEntry[];
  readonly bases: readonly SeedWageBase[];
  readonly employments: readonly SeedEmployment[];
  readonly notes: readonly SeedNote[];
  readonly reminders: readonly SeedReminder[];
  readonly movements: readonly SeedMovement[];
  readonly checkpoints: readonly SeedCheckpoint[];
  readonly leaves: readonly SeedLeave[];
}

export function buildSeedData(): SeedData {
  const dice = random(SEED);

  /**
   * As três obras, com os dois jeitos de a frequência chegar e os três tipos de
   * folha — sem sorteio, para o resto da demonstração não mudar de valor.
   */
  const SHEETS = ['SEMANAL', 'DIARIA', 'NENHUMA'] as const;
  const CONTROLS = [
    'INTERNO_DIARIO',
    'ENCARREGADO_PERIODICO',
    'ENCARREGADO_PERIODICO',
  ] as const;
  /** Só a primeira tem recado no pé da folha: vazio é o caso comum. */
  const FOOTERS = [
    'Entregar ao escritório toda segunda-feira, com todas as assinaturas.',
    '',
    '',
  ] as const;
  const sites = SITE_NAMES.map((name, index) => ({
    id: `obra-${index + 1}`,
    name,
    location: `${name.replace(/^Obra /, '')}, ${(index + 1) * 120} — Bairro Exemplo`,
    sheetType: SHEETS[index % SHEETS.length] ?? 'SEMANAL',
    attendanceControl: CONTROLS[index % CONTROLS.length] ?? 'INTERNO_DIARIO',
    footer: FOOTERS[index % FOOTERS.length] ?? '',
    active: true,
    // Um apelido só, na primeira: o bastante para a busca mostrar o que faz.
    nicknames: index === 0 ? ['a da esquina'] : [],
  }));

  /**
   * Os três regimes, distribuídos de propósito: sem alguém em cada um, a
   * demonstração mostraria a regra sem mostrar o efeito dela.
   *
   * O comprimento é **cinco**, e isso não é arbitrário: as obras são três, e
   * um padrão de comprimento múltiplo de três daria a cada obra sempre as
   * mesmas posições — a primeira delas ficou inteira em `PROPRIO` antes de
   * alguém medir. Cinco e três não têm divisor comum, então o padrão passeia
   * por todas as obras.
   */
  const REGIMES = [
    'PROPRIO',
    'PROPRIO',
    'SEM_GRATIFICACAO',
    'FORA_DO_CALCULO',
    'SEM_GRATIFICACAO',
  ] as const;

  /**
   * Vínculo e função, sem sorteio.
   *
   * O vínculo anda num ciclo de **sete**, e não de cinco como o regime: com o
   * mesmo comprimento, cada regime cairia sempre no mesmo vínculo, e a
   * demonstração ensinaria que os dois eixos são um só — que é exatamente o
   * erro que a separação existe para evitar.
   */
  const BONDS = [
    'COM_CARTEIRA',
    'COM_CARTEIRA',
    'SEM_CARTEIRA',
    'TERCEIRIZADO',
    'COM_CARTEIRA',
    'DIARISTA',
    'NAO_INFORMADO',
  ] as const;
  const ROLES = ['Pedreiro', 'Servente', 'Carpinteiro', 'Armador'] as const;

  const registered = workerNames().map((name, index) => {
    const regime = REGIMES[index % REGIMES.length] ?? 'PROPRIO';
    // Cêntimo ímpar de propósito: é o que faz meia diária cair em meio centavo
    // e exercitar o arredondamento do ADR 0002.
    const dailyWage = dice.between(2400, 3600) * 5 + 5;

    return {
      id: `func-${String(index + 1).padStart(2, '0')}`,
      name,
      siteId: sites[index % sites.length]?.id ?? '',
      role: ROLES[index % ROLES.length] ?? 'Servente',
      bond: BONDS[index % BONDS.length] ?? 'NAO_INFORMADO',
      notes: index === 6 ? 'Prefere receber na obra, não no escritório.' : '',
      nicknames: index === 0 ? ['Alfinha'] : [],
      regime,
      // Quem está fora do cálculo não tem diária, e isso não é lacuna de
      // cadastro: é o estado normal dessa marcação.
      dailyWageCents: regime === 'FORA_DO_CALCULO' ? undefined : dailyWage,
      allowanceCents: dice.chance(0.4) ? dice.between(20, 90) * 100 : 0,
    };
  });

  // Two periods for the whole company, not two per site: the dates are chosen
  // once and every site is tallied inside them.
  const periods: SeedPeriod[] = [
    {
      id: 'quinzena-1',
      start: CLOSED_PERIOD.start,
      end: CLOSED_PERIOD.end,
      status: 'CLOSED',
    },
    {
      id: 'quinzena-2',
      start: OPEN_PERIOD.start,
      end: OPEN_PERIOD.end,
      status: 'OPEN',
    },
  ];

  const entries: SeedEntry[] = [];
  /** Quem recebeu aumento depois de a primeira quinzena fechar. */
  const raised = new Set<string>();

  for (const period of periods) {
    const days = WorkDates.range(period.start, period.end);

    for (const worker of registered) {
      // O sorteio acontece aqui, e nesta ordem, porque é onde sempre
      // aconteceu: mudar a ordem mudaria todos os valores sorteados depois, e
      // a demonstração inteira junto.
      if (period.status === 'OPEN' && dice.chance(0.25)) raised.add(worker.id);

      for (const day of days) {
        if (period.status === 'OPEN' && WorkDates.isAfter(day, TALLIED_UNTIL)) {
          continue;
        }
        if (WorkDates.isWeekend(day)) continue;

        // Only the exception is written down. The overwhelming majority of
        // days produce no row at all, and that silence is what the tally
        // reads as presence.
        const exception = exceptionOf(dice);
        if (exception === undefined) continue;

        entries.push({
          id: `${period.id}-${worker.id}-${day}`,
          workerId: worker.id,
          periodId: period.id,
          day,
          kind: exception.kind,
          waived: exception.waived,
        });
      }
    }
  }

  /**
   * Adiantamentos, em parcelas que atravessam os dois fechamentos.
   *
   * Três casos, de propósito, porque são os três que a regra tem: um já
   * quitado, um com saldo aberto e cobrando parcela agora, e um com saldo
   * aberto e **nada cobrado neste fechamento** — que é o caso que prova que a
   * cobrança não é automática.
   */
  /**
   * O cadastro de hoje, e as bases que o fechamento congelou.
   *
   * O seed só grava o que o sistema produz pelo próprio caminho
   * (`docs/dados-ficticios.md`). A base nasce no fechamento, como cópia do
   * cadastro daquele dia — então só a quinzena fechada tem base, e a aberta
   * lê o cadastro como prévia. Quem recebeu aumento depois do fechamento tem
   * o valor novo no cadastro e o antigo na base: é assim que a quinzena
   * fechada mostra que não mudou.
   */
  const workers = registered.map((worker) =>
    worker.dailyWageCents !== undefined && raised.has(worker.id)
      ? { ...worker, dailyWageCents: worker.dailyWageCents + 1500 }
      : worker,
  );
  const histories = new Map(
    registered.map((worker) => [worker.id, historyFor(worker)] as const),
  );
  const historyOf = (worker: string): EmploymentHistory =>
    histories.get(worker) ?? [];

  // O fechamento congela a base de quem pertencia em algum dia da quinzena.
  const bases: SeedWageBase[] = periods
    .filter((period) => period.status === 'CLOSED')
    .flatMap((period) =>
      registered
        .filter((worker) => Employments.overlaps(historyOf(worker.id), period))
        .map((worker) => ({
          periodId: period.id,
          workerId: worker.id,
          regime: worker.regime,
          dailyWageCents: worker.dailyWageCents,
          // Valor único do projeto, congelado aqui como a diária. Ninguém
          // escolhe quanto é, então ninguém escolhe errado — ADR 0009.
          bonusPerDayCents: BONUS_PER_DAY,
          allowanceCents: worker.allowanceCents,
          bond: worker.bond,
        })),
    );

  const employments: SeedEmployment[] = registered.flatMap((worker) =>
    historyOf(worker.id).map((stretch) => ({
      workerId: worker.id,
      siteId: stretch.siteId,
      start: stretch.start,
      end: stretch.end,
    })),
  );

  const advances: SeedAdvance[] = [];
  const instalments: SeedInstalment[] = [];
  const [closed, open] = periods;

  for (const [index, worker] of registered.entries()) {
    if (index % 4 !== 0 || closed === undefined || open === undefined) continue;

    const id = `adiantamento-${worker.id}`;
    const shape = (index / 4) % 3;
    const parcela = dice.between(10, 30) * 1000;

    advances.push({
      id,
      workerId: worker.id,
      totalCents: shape === 0 ? parcela * 2 : parcela * 3,
    });
    instalments.push({
      id: `${id}-1`,
      advanceId: id,
      periodId: closed.id,
      amountCents: parcela,
    });
    // shape 0: a segunda parcela quita. shape 1: cobra e ainda sobra saldo.
    // shape 2: não cobra nada agora — dívida sem desconto, que é normal.
    if (shape !== 2) {
      instalments.push({
        id: `${id}-2`,
        advanceId: id,
        periodId: open.id,
        amountCents: parcela,
      });
    }
  }

  return {
    company: {
      name: 'Construtora Exemplo Ltda',
      city: 'Cidade Inventada',
      // Desenhado por código: arquivo de imagem versionado seria arquivo de
      // dados, e logo de empresa de verdade é dado real.
      logo: inventedLogo(),
      logoType: 'image/png',
    },
    sites,
    workers,
    periods,
    advances,
    instalments,
    // O sorteio acima continua na mesma ordem; o que cai fora do vínculo é
    // descartado aqui, porque um lançamento ali é o que a tela recusa.
    entries: entries.filter(
      (entry) =>
        Employments.standingOn(historyOf(entry.workerId), entry.day) ===
        'EMPLOYED',
    ),
    bases,
    employments,
    // Dois recados, do tipo que o sistema não modela: é para isso que a
    // observação existe.
    notes: [
      {
        // Na quinzena em que ele ainda estava: é dela que o recado fala.
        periodId: 'quinzena-1',
        workerId: LEAVES.workerId,
        text: 'Saiu em 07/08; acerto combinado com o escritório.',
      },
      {
        periodId: 'quinzena-2',
        workerId: 'func-03',
        text: 'Empréstimo em folha: descontar a partir da próxima quinzena.',
      },
    ],
    // A agenda do fim de agosto: um compromisso já cumprido e dois por vir,
    // do tipo que não sai de cadastro nenhum.
    // Uma movimentação temporária, do tipo que o encarregado avisa: dois dias
    // emprestado a outra obra, e de volta. O vínculo não muda.
    movements: [
      {
        id: 'movimentacao-2026-08-10-1',
        workerId: 'func-07',
        fromSiteId: 'obra-1',
        toSiteId: 'obra-2',
        start: WorkDates.workDate('2026-08-10'),
        end: WorkDates.workDate('2026-08-11'),
        reason: 'Reforço na concretagem da laje.',
        reportedBy: 'Encarregado da Obra Rua Inventada',
        source: 'ENCARREGADO',
      },
    ],
    // As duas coletas da quinzena aberta numa obra em que a frequência vem do
    // encarregado: a da quinta da primeira semana, já conferida, e a da
    // segunda, ainda pendente.
    checkpoints: [
      {
        id: 'checkpoint-obra-2-2026-08-20-1',
        siteId: 'obra-2',
        collectedOn: WorkDates.workDate('2026-08-20'),
        kind: 'QUINTA_PRIMEIRA_SEMANA',
        coversFrom: WorkDates.workDate('2026-08-16'),
        coversTo: WorkDates.workDate('2026-08-20'),
        reportedBy: 'Encarregado da Obra Travessa Fictícia',
        receivedBy: 'Escritório',
        summary: 'Semana sem falta; uma meia diária na terça.',
        notes: '',
        status: 'CONFERIDO',
      },
      {
        id: 'checkpoint-obra-2-2026-08-27-1',
        siteId: 'obra-2',
        collectedOn: WorkDates.workDate('2026-08-27'),
        kind: 'QUINTA_SEGUNDA_SEMANA',
        coversFrom: WorkDates.workDate('2026-08-21'),
        coversTo: WorkDates.workDate('2026-08-27'),
        reportedBy: 'Encarregado da Obra Travessa Fictícia',
        receivedBy: 'Escritório',
        summary: 'Uma falta na segunda; atestado a confirmar.',
        notes: 'Ligar de volta para confirmar o atestado.',
        status: 'PENDENTE',
      },
    ],
    // Alguém que sumiu na quinzena aberta, e ninguém sabe até quando: o período
    // fica em aberto, zera a gratificação e aparece no quadro de atenção.
    leaves: [
      {
        id: 'situacao-2026-08-24-1',
        workerId: 'func-05',
        kind: 'SUMIDO',
        start: WorkDates.workDate('2026-08-24'),
        end: undefined,
        note: 'Não aparece desde segunda; o encarregado não tem notícia.',
      },
    ],
    reminders: [
      {
        id: 'lembrete-2026-08-24-1',
        day: WorkDates.workDate('2026-08-24'),
        text: 'Levar as folhas assinadas da semana para o escritório.',
        done: true,
      },
      {
        id: 'lembrete-2026-08-28-1',
        day: WorkDates.workDate('2026-08-28'),
        text: 'Reunião com o encarregado da Obra Rua Inventada.',
        done: false,
      },
      {
        id: 'lembrete-2026-09-01-1',
        day: WorkDates.workDate('2026-09-01'),
        text: 'Vencimento do contrato de aluguel do andaime.',
        done: false,
      },
    ],
  };
}

/**
 * What departed from the ordinary on one day, if anything.
 *
 * `undefined` is the common case by a wide margin — the person came, worked
 * the day, and nobody had to write anything down.
 */
function exceptionOf(
  dice: ReturnType<typeof random>,
):
  | { kind: 'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENCE'; waived: boolean }
  | undefined {
  if (dice.chance(0.06)) {
    // Parte das faltas é abonada, que é o caso do feriado. Sem nenhuma, a
    // demonstração mostraria a regra do ADR 0004 sem o escape que a torna
    // praticável — e a gratificação pareceria mais frágil do que é.
    return { kind: 'ABSENCE', waived: dice.chance(0.5) };
  }
  if (dice.chance(0.04)) {
    return { kind: 'SICK_NOTE', waived: false };
  }
  if (dice.chance(0.05)) {
    // Meia diária zera o período como a falta, e também pode ser abonada.
    return { kind: 'HALF_DAY', waived: dice.chance(0.4) };
  }
  return undefined;
}

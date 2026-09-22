import type {
  AdvanceCharge,
  Checkpoint,
  CheckpointStatus,
  ColumnChange,
  ColumnMark,
  DailyEntry,
  EmploymentHistory,
  Findable,
  Leave,
  Movement,
  Period,
  SheetCandidate,
  Company,
  Site,
  SiteDetails,
  SitePeriod,
  WageBase,
  Worker,
  WorkerRegistration,
  WorkDate,
} from '@portagentecontrole/domain';
import {
  Advances,
  BONUS_PER_DAY,
  company as buildCompany,
  DomainError,
  Employments,
  Entries,
  Money,
  Periods,
  site as buildSite,
  siteId,
  wageBase,
  worker as buildWorker,
  workerId,
} from '@portagentecontrole/domain';
import { Prisma } from './generated/prisma/client.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { toColumnDate, toWorkDate } from './db/mapping.js';

/**
 * Everything that reads and writes. The domain receives data already loaded and
 * gives back a result; fetching and storing is this file's job, and only this
 * file's.
 */

/** Um período fora do trabalho guardado, com o identificador dele. */
export interface LeaveRecord extends Leave {
  readonly id: string;
}

/** Uma movimentação temporária guardada, com o identificador dela. */
export interface MovementRecord extends Movement {
  readonly id: string;
}

/** Um checkpoint guardado, com o identificador dele. */
export interface CheckpointRecord extends Checkpoint {
  readonly id: string;
}

/** Um lembrete da agenda, como sai para a tela. */
export interface ReminderRecord {
  readonly id: string;
  readonly day: WorkDate;
  readonly text: string;
  readonly done: boolean;
}

/** Uma linha do histórico, como sai para a tela. */
export interface HistoryRecord {
  readonly id: number;
  /** O instante, em ISO: quem mostra é a tela, no fuso de quem olha. */
  readonly at: string;
  readonly action: string;
  readonly label: string;
  readonly params: unknown;
  readonly body: unknown;
}

/** The company's period, as it is stored. */
export interface PeriodRecord {
  readonly id: string;
  readonly period: Period;
  /**
   * The day it left the day-to-day list, when it did. Not a status: an
   * archived period is closed in every respect (ADR 0018).
   */
  readonly archivedOn: WorkDate | undefined;
}

/** That period seen from one site: the grid and the receipts are a site's. */
export interface SitePeriodRecord {
  readonly id: string;
  readonly siteName: string;
  readonly sitePeriod: SitePeriod;
  readonly archivedOn: WorkDate | undefined;
}

/** A linha única da empresa: só existe uma, e o id dela é fixo. */
const COMPANY_ID = 'empresa';

/** A empresa e, se houver, o logo que o recibo imprime. */
export interface CompanyRecord {
  readonly company: Company;
  readonly logo?: { readonly bytes: Uint8Array; readonly type: string };
}

/** O cadastro de uma pessoa, como está guardado. */
export interface RegistrationRecord extends WorkerRegistration {
  readonly id: string;
  readonly siteId: string;
  /** O vínculo, do mais antigo ao mais recente. */
  readonly history: EmploymentHistory;
  /** Como a pessoa é chamada na obra. */
  readonly nicknames: readonly string[];
}

export interface WorkerTallyInput {
  /** O recado da quinzena sobre esta pessoa, ou vazio quando não há. */
  readonly note: string;
  /** `worker.siteId` é a obra que paga a quinzena dela. */
  readonly worker: Worker;
  /**
   * Se é esta obra que paga. Quem foi transferido no meio aparece nas duas
   * obras, e só a do fim da quinzena faz a conta e emite o recibo.
   */
  readonly paidHere: boolean;
  readonly entries: readonly DailyEntry[];
  /** Os dias em que a pessoa pertencia — antes e depois disso ninguém a paga. */
  readonly history: EmploymentHistory;
  /** Afastada, de férias ou sumida: os períodos preenchem os dias sem lançamento. */
  readonly leaves: readonly Leave[];
  /**
   * What this person is priced by in this period.
   *
   * The copy frozen at closing, when there is one — a closed period, or one
   * reopened to be corrected, keeps the wage of its time. Otherwise the
   * registration as it is right now: while the period is open everything can
   * still change, and the price is a preview that follows it (ADR 0014).
   */
  readonly base: WageBase;
  readonly advance: AdvanceCharge;
}

export class Repository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * A empresa que emite o recibo, com o logo se houver.
   *
   * Uma linha só, de id fixo: o sistema atende uma empresa. Ausente até alguém
   * cadastrar — e ausente não é erro aqui, é o que bloqueia o recibo com
   * explicação.
   */
  async company(): Promise<CompanyRecord | undefined> {
    const row = await this.prisma.company.findUnique({
      where: { id: COMPANY_ID },
    });
    if (row === null) return undefined;
    return {
      company: buildCompany(row.name, row.city),
      ...(row.logo !== null && row.logoType !== null
        ? { logo: { bytes: row.logo, type: row.logoType } }
        : {}),
    };
  }

  /**
   * Gravar a empresa. `logo` ausente mantém o que estava; `null` tira o logo.
   */
  async saveCompany(
    subject: Company,
    logo:
      { readonly bytes: Uint8Array; readonly type: string } | null | undefined,
  ): Promise<void> {
    const image =
      logo === undefined
        ? {}
        : logo === null
          ? { logo: null, logoType: null }
          : { logo: Buffer.from(logo.bytes), logoType: logo.type };

    await this.prisma.company.upsert({
      where: { id: COMPANY_ID },
      create: {
        id: COMPANY_ID,
        name: subject.name,
        city: subject.city,
        ...image,
      },
      update: { name: subject.name, city: subject.city, ...image },
    });
  }

  /** Every site, active or not, by name. */
  async sites(): Promise<readonly Site[]> {
    const rows = await this.prisma.site.findMany({ orderBy: { name: 'asc' } });
    return rows.map((row) => toSite(row));
  }

  async site(id: string): Promise<Site> {
    const row = await this.prisma.site.findUnique({ where: { id } });
    if (row === null) {
      throw new DomainError(`Obra ${id} não encontrada.`);
    }
    return toSite(row);
  }

  /** Os checkpoints de uma obra, da coleta mais recente para a mais antiga. */
  async checkpointsOf(site: string): Promise<readonly CheckpointRecord[]> {
    const rows = await this.prisma.checkpoint.findMany({
      where: { siteId: site },
      orderBy: [{ collectedOn: 'desc' }, { id: 'desc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      collectedOn: toWorkDate(row.collectedOn),
      kind: row.kind,
      coversFrom: toWorkDate(row.coversFrom),
      coversTo: toWorkDate(row.coversTo),
      reportedBy: row.reportedBy,
      receivedBy: row.receivedBy,
      summary: row.summary,
      notes: row.notes,
      status: row.status,
    }));
  }

  async createCheckpoint(
    id: string,
    site: string,
    subject: Checkpoint,
  ): Promise<void> {
    await this.prisma.checkpoint.create({
      data: {
        id,
        siteId: site,
        collectedOn: toColumnDate(subject.collectedOn),
        kind: subject.kind,
        coversFrom: toColumnDate(subject.coversFrom),
        coversTo: toColumnDate(subject.coversTo),
        reportedBy: subject.reportedBy,
        receivedBy: subject.receivedBy,
        summary: subject.summary,
        notes: subject.notes,
        status: subject.status,
      },
    });
  }

  async setCheckpointStatus(
    site: string,
    id: string,
    status: CheckpointStatus,
  ): Promise<void> {
    const changed = await this.prisma.checkpoint.updateMany({
      where: { id, siteId: site },
      data: { status },
    });
    if (changed.count === 0) {
      throw new DomainError('Checkpoint não encontrado.');
    }
  }

  /** Apagar é para o que foi registrado errado; o que não serviu se descarta. */
  async deleteCheckpoint(site: string, id: string): Promise<void> {
    const removed = await this.prisma.checkpoint.deleteMany({
      where: { id, siteId: site },
    });
    if (removed.count === 0) {
      throw new DomainError('Checkpoint não encontrado.');
    }
  }

  /** Os períodos fora do trabalho de alguém, do mais antigo ao mais novo. */
  async leavesOf(workerId: string): Promise<readonly LeaveRecord[]> {
    const rows = await this.prisma.leave.findMany({
      where: { workerId },
      orderBy: { startsOn: 'asc' },
    });
    return rows.map((row) => ({ id: row.id, ...toLeave(row) }));
  }

  async createLeave(
    id: string,
    workerId: string,
    subject: Leave,
  ): Promise<void> {
    await this.prisma.leave.create({
      data: {
        id,
        workerId,
        kind: subject.kind,
        startsOn: toColumnDate(subject.start),
        endsOn: subject.end === undefined ? null : toColumnDate(subject.end),
        note: subject.note,
      },
    });
  }

  /** Dar fim a um período em aberto — ou corrigir o fim. */
  async setLeaveEnd(id: string, end: WorkDate): Promise<void> {
    await this.prisma.leave.update({
      where: { id },
      data: { endsOn: toColumnDate(end) },
    });
  }

  /** Apagar é para o que foi registrado errado. */
  async deleteLeave(workerId: string, id: string): Promise<void> {
    const removed = await this.prisma.leave.deleteMany({
      where: { id, workerId },
    });
    if (removed.count === 0) {
      throw new DomainError('Período não encontrado.');
    }
  }

  /** As movimentações temporárias de alguém, da mais antiga à mais nova. */
  async movementsOf(workerId: string): Promise<readonly MovementRecord[]> {
    const rows = await this.prisma.movement.findMany({
      where: { workerId },
      orderBy: { startsOn: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      from: siteId(row.fromSiteId),
      to: siteId(row.toSiteId),
      start: toWorkDate(row.startsOn),
      end: toWorkDate(row.endsOn),
      reason: row.reason,
      reportedBy: row.reportedBy,
      source: row.source,
    }));
  }

  async createMovement(
    id: string,
    workerId: string,
    subject: Movement,
  ): Promise<void> {
    await this.prisma.movement.create({
      data: {
        id,
        workerId,
        fromSiteId: subject.from,
        toSiteId: subject.to,
        startsOn: toColumnDate(subject.start),
        endsOn: toColumnDate(subject.end),
        reason: subject.reason,
        reportedBy: subject.reportedBy,
        source: subject.source,
      },
    });
  }

  /** Apagar é para o que foi registrado errado. */
  async deleteMovement(workerId: string, id: string): Promise<void> {
    const removed = await this.prisma.movement.deleteMany({
      where: { id, workerId },
    });
    if (removed.count === 0) {
      throw new DomainError('Movimentação não encontrada.');
    }
  }

  /** Os apelidos de uma obra. */
  async siteNicknames(id: string): Promise<readonly string[]> {
    const row = await this.prisma.site.findUnique({
      where: { id },
      select: { nicknames: true },
    });
    if (row === null) {
      throw new DomainError(`Obra ${id} não encontrada.`);
    }
    return row.nicknames;
  }

  /**
   * Tudo o que se busca pelo nome ou pelo apelido: obras e pessoas juntas,
   * porque dividem a mesma busca e a mesma regra de apelido único.
   */
  async findables(): Promise<readonly Findable[]> {
    const [sites, workers] = await Promise.all([
      this.prisma.site.findMany({
        select: { id: true, name: true, nicknames: true },
      }),
      this.prisma.worker.findMany({
        select: { id: true, name: true, nicknames: true },
      }),
    ]);
    return [
      ...sites.map((row) => ({ kind: 'SITE' as const, ...row })),
      ...workers.map((row) => ({ kind: 'WORKER' as const, ...row })),
    ];
  }

  async setNicknames(
    kind: Findable['kind'],
    id: string,
    nicknames: readonly string[],
  ): Promise<void> {
    const data = { nicknames: [...nicknames] };
    if (kind === 'SITE') {
      await this.prisma.site.update({ where: { id }, data });
    } else {
      await this.prisma.worker.update({ where: { id }, data });
    }
  }

  async createSite(subject: Site): Promise<void> {
    await this.prisma.site.create({ data: { ...subject } });
  }

  /** Muda o que a obra é. O identificador fica: endereço que muda quebra link. */
  async updateSite(id: string, details: SiteDetails): Promise<void> {
    await this.prisma.site.update({ where: { id }, data: { ...details } });
  }

  async setSiteActive(id: string, active: boolean): Promise<void> {
    await this.prisma.site.update({ where: { id }, data: { active } });
  }

  /**
   * Quantas pessoas estão na obra de hoje em diante: vínculo aberto nela, ou
   * que ainda não terminou. Quem saiu ou foi transferido já não conta.
   */
  async peopleOnSite(
    site: string,
    from: WorkDate,
    to: WorkDate,
  ): Promise<ReadonlyArray<SheetCandidate>> {
    const rows = await this.prisma.worker.findMany({
      where: {
        employments: {
          some: {
            siteId: site,
            startsOn: { lte: toColumnDate(to) },
            OR: [{ endsOn: null }, { endsOn: { gte: toColumnDate(from) } }],
          },
        },
      },
      orderBy: { name: 'asc' },
      include: { employments: { orderBy: { startsOn: 'asc' } } },
    });
    return rows.map((row) => ({
      name: row.name,
      role: row.role,
      history: historyOf(row.employments),
    }));
  }

  async workersOnSite(id: string, today: WorkDate): Promise<number> {
    return this.prisma.worker.count({
      where: {
        employments: {
          some: {
            siteId: id,
            OR: [{ endsOn: null }, { endsOn: { gte: toColumnDate(today) } }],
          },
        },
      },
    });
  }

  /** Every period of the company, oldest first. They are the same for all
   * sites, and so is their status. */
  async periods(): Promise<readonly PeriodRecord[]> {
    const rows = await this.prisma.period.findMany({
      orderBy: { startsOn: 'asc' },
    });
    return rows.map((row) => this.toPeriodRecord(row));
  }

  async period(id: string): Promise<PeriodRecord> {
    const row = await this.prisma.period.findUnique({ where: { id } });
    if (row === null) {
      throw new DomainError(`Período ${id} não encontrado.`);
    }
    return this.toPeriodRecord(row);
  }

  async sitePeriod(periodId: string, site: string): Promise<SitePeriodRecord> {
    const record = await this.period(periodId);
    const row = await this.prisma.site.findUnique({ where: { id: site } });
    if (row === null) {
      throw new DomainError(`Obra ${site} não encontrada.`);
    }
    return {
      id: record.id,
      siteName: row.name,
      sitePeriod: Periods.sitePeriod(record.period, siteId(site)),
      archivedOn: record.archivedOn,
    };
  }

  /**
   * Everyone on the site, with what was recorded for them in this period.
   *
   * A closed period holds the people it was closed with — the ones whose base
   * it froze. Somebody registered afterwards was not there to be settled, and
   * does not show up in a fortnight that was already reviewed.
   *
   * An open one holds whoever was on this site on any of its days: somebody
   * admitted after it, gone before it, or on another site the whole time, is
   * not in it at all. Somebody who moved partway is in both sites — each
   * records its own days — and is paid on one (ADR 0016).
   */
  async tallyInputs(
    record: SitePeriodRecord,
  ): Promise<readonly WorkerTallyInput[]> {
    const period = record.sitePeriod.period;
    const closed = period.status === 'CLOSED';
    const site = record.sitePeriod.siteId;
    const rows = await this.prisma.worker.findMany({
      where: {
        employments: { some: { siteId: site } },
        ...(closed ? { bases: { some: { periodId: record.id } } } : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        employments: { orderBy: { startsOn: 'asc' } },
        leaves: true,
        periodNotes: { where: { periodId: record.id } },
        entries: { where: { periodId: record.id }, orderBy: { onDay: 'asc' } },
        bases: { where: { periodId: record.id } },
        // O adiantamento inteiro, com todas as parcelas: o saldo é derivado
        // aqui e agora, e não existe coluna para ele em lugar nenhum.
        advances: { include: { instalments: { include: { period: true } } } },
      },
    });

    const startsOn = toColumnDate(period.start);
    const workers = rows.filter((row) =>
      Employments.presentAt(historyOf(row.employments), site, period),
    );

    return workers.map((row) => {
      const frozen = row.bases[0];
      const source = frozen ?? {
        regime: row.regime,
        dailyWageCents: row.dailyWageCents,
        bonusPerDayCents: BONUS_PER_DAY,
        allowanceCents: row.allowanceCents,
        bond: row.bond,
      };
      const history = historyOf(row.employments);
      const paying = Employments.payingSite(history, period) ?? site;
      return {
        worker: buildWorker(workerId(row.id), row.name, paying),
        paidHere: paying === site,
        note: row.periodNotes[0]?.text ?? '',
        history,
        leaves: row.leaves.map(toLeave),
        entries: row.entries.map((entry) => {
          const worker = workerId(entry.workerId);
          const onDay = toWorkDate(entry.onDay);
          if (entry.kind === 'SICK_NOTE')
            return Entries.sickNote(worker, onDay);
          if (entry.kind === 'ABSENCE')
            return Entries.absence(worker, onDay, entry.waived);
          if (entry.kind === 'HALF_DAY')
            return Entries.halfDay(worker, onDay, entry.waived);
          return Entries.worked(worker, onDay);
        }),
        base: wageBase(
          source.dailyWageCents === null
            ? undefined
            : Money.cents(source.dailyWageCents),
          Money.cents(source.bonusPerDayCents),
          Money.cents(source.allowanceCents),
          source.regime,
          source.bond,
        ),
        advance: chargeOf(row.advances, record.id, startsOn),
      };
    });
  }

  async recordEntry(input: {
    readonly periodId: string;
    readonly workerId: string;
    readonly day: WorkDate;
    readonly kind: 'WORKED' | 'HALF_DAY' | 'SICK_NOTE' | 'ABSENCE';
    readonly waived: boolean;
  }): Promise<void> {
    await this.prisma.dailyEntry.upsert({
      where: {
        workerId_onDay: {
          workerId: input.workerId,
          onDay: toColumnDate(input.day),
        },
      },
      create: {
        id: `${input.periodId}-${input.workerId}-${input.day}`,
        periodId: input.periodId,
        workerId: input.workerId,
        onDay: toColumnDate(input.day),
        kind: input.kind,
        waived: input.waived,
      },
      // Um clique à mão toma o lançamento para si: a marca do abono da coluna
      // sai, e o desfazer da coluna deixa de tocar nele.
      update: { kind: input.kind, waived: input.waived, columnMark: null },
    });
  }

  /**
   * Gravar a observação do período — ou apagá-la, quando o texto ficou vazio.
   *
   * Observação em branco não é observação: guardar a linha vazia faria a tela
   * mostrar um recado que ninguém escreveu.
   */
  async saveNote(
    periodId: string,
    worker: string,
    text: string,
  ): Promise<void> {
    if (text === '') {
      await this.prisma.periodNote.deleteMany({
        where: { periodId, workerId: worker },
      });
      return;
    }
    await this.prisma.periodNote.upsert({
      where: { periodId_workerId: { periodId, workerId: worker } },
      create: { periodId, workerId: worker, text },
      update: { text },
    });
  }

  /** Apagar um lançamento é desfazer, não esconder: o dia volta a não ter nada
   * registrado, que é um estado com significado próprio. */
  /**
   * O dia de uma obra inteira, de uma vez: tudo ou nada.
   *
   * Metade da coluna abonada seria um feriado que valeu para uns e não para
   * outros — e ninguém saberia dizer onde parou.
   */
  async applyColumn(
    periodId: string,
    day: WorkDate,
    changes: readonly ColumnChange[],
  ): Promise<void> {
    const onDay = toColumnDate(day);
    await this.prisma.$transaction(
      changes.map((change) =>
        'remove' in change
          ? this.prisma.dailyEntry.deleteMany({
              where: { workerId: change.workerId, onDay },
            })
          : this.prisma.dailyEntry.upsert({
              where: { workerId_onDay: { workerId: change.workerId, onDay } },
              create: {
                id: `${periodId}-${change.workerId}-${day}`,
                periodId,
                workerId: change.workerId,
                onDay,
                kind: change.record.kind,
                waived: waivedOf(change.record),
                columnMark: change.mark ?? null,
              },
              update: {
                kind: change.record.kind,
                waived: waivedOf(change.record),
                columnMark: change.mark ?? null,
              },
            }),
      ),
    );
  }

  /** O que o abono da coluna fez em cada lançamento do dia, quando fez. */
  async columnMarks(day: WorkDate): Promise<ReadonlyMap<string, ColumnMark>> {
    const rows = await this.prisma.dailyEntry.findMany({
      where: { onDay: toColumnDate(day), columnMark: { not: null } },
      select: { workerId: true, columnMark: true },
    });
    return new Map(
      rows.flatMap((row) =>
        row.columnMark === null
          ? []
          : [[row.workerId, row.columnMark] as const],
      ),
    );
  }

  async removeEntry(worker: string, day: WorkDate): Promise<void> {
    await this.prisma.dailyEntry.deleteMany({
      where: { workerId: worker, onDay: toColumnDate(day) },
    });
  }

  /**
   * O cadastro de quem é da obra: a obra do último trecho do vínculo. Quem foi
   * transferido aparece na obra nova; quem saiu, na obra de onde saiu.
   */
  async registrationOfSite(
    site: string,
  ): Promise<ReadonlyArray<RegistrationRecord>> {
    const rows = await this.prisma.worker.findMany({
      where: { employments: { some: { siteId: site } } },
      orderBy: { name: 'asc' },
      include: { employments: { orderBy: { startsOn: 'asc' } } },
    });
    return rows
      .map((row) => toRegistrationRecord(row))
      .filter((person) => person.siteId === site);
  }

  async registrationOf(id: string): Promise<RegistrationRecord> {
    const row = await this.prisma.worker.findUnique({
      where: { id },
      include: { employments: { orderBy: { startsOn: 'asc' } } },
    });
    if (row === null) {
      throw new DomainError(`Funcionário ${id} não encontrado.`);
    }
    return toRegistrationRecord(row);
  }

  /** O cadastro de todo mundo, de toda obra, com o histórico de vínculo. */
  async registrations(): Promise<ReadonlyArray<RegistrationRecord>> {
    const rows = await this.prisma.worker.findMany({
      orderBy: { name: 'asc' },
      include: { employments: { orderBy: { startsOn: 'asc' } } },
    });
    return rows.map((row) => toRegistrationRecord(row));
  }

  /** Todo identificador de funcionário já usado, para o novo não repetir. */
  async workerIds(): Promise<ReadonlySet<string>> {
    const rows = await this.prisma.worker.findMany({ select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  async createWorker(
    id: string,
    values: WorkerRegistration,
    history: EmploymentHistory,
  ): Promise<void> {
    await this.prisma.worker.create({
      data: {
        id,
        ...toColumns(values),
        employments: { create: employmentRows(id, history) },
      },
    });
  }

  /**
   * Trocar o histórico de vínculo inteiro de uma vez.
   *
   * Apagar e escrever de novo, numa transação: o histórico é pequeno, e quem
   * decide se a troca é válida — datas em ordem, quinzena fechada intocada — é
   * o domínio, antes de chegar aqui.
   */
  async replaceHistory(
    worker: string,
    history: EmploymentHistory,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.employment.deleteMany({ where: { workerId: worker } }),
      this.prisma.employment.createMany({
        data: employmentRows(worker, history).map((row) => ({
          ...row,
          workerId: worker,
        })),
      }),
    ]);
  }

  /** Transferir, ou qualquer mudança que precise conferir a obra de destino. */
  async siteIsActive(id: string): Promise<boolean> {
    return (await this.site(id)).active;
  }

  /** Os dias em que há algo lançado para a pessoa, em qualquer fechamento. */
  async recordedDaysOf(worker: string): Promise<readonly WorkDate[]> {
    const rows = await this.prisma.dailyEntry.findMany({
      where: { workerId: worker },
      select: { onDay: true },
    });
    return rows.map((row) => toWorkDate(row.onDay));
  }

  /** Os fechamentos fechados que congelaram a base desta pessoa. */
  async closedPeriodsOf(worker: string): Promise<readonly Period[]> {
    const rows = await this.prisma.period.findMany({
      where: { status: 'CLOSED', bases: { some: { workerId: worker } } },
    });
    return rows.map((row) => this.toPeriodRecord(row).period);
  }

  /**
   * Mudar o cadastro de alguém.
   *
   * Vale para a quinzena aberta e **dali para a frente**: as quinzenas já
   * fechadas guardam a cópia que congelaram, e nada aqui as alcança. É o
   * motivo inteiro de a cópia existir.
   */
  async updateRegistration(
    id: string,
    values: WorkerRegistration,
  ): Promise<void> {
    await this.prisma.worker.update({
      where: { id },
      data: toColumns(values),
    });
  }

  /**
   * Os adiantamentos que uma obra cobra neste fechamento, com o que cada
   * fechamento já cobrou: os de quem ela paga na quinzena. O desconto sai no
   * recibo, e o recibo é um só (ADR 0016).
   */
  async advancesOfSite(
    site: string,
    period: Period,
  ): Promise<
    ReadonlyArray<{
      readonly id: string;
      readonly workerId: string;
      readonly workerName: string;
      readonly totalCents: number;
      readonly instalments: ReadonlyArray<{
        readonly periodId: string;
        readonly amountCents: number;
      }>;
    }>
  > {
    const rows = await this.prisma.advance.findMany({
      where: { worker: { employments: { some: { siteId: site } } } },
      include: {
        worker: {
          include: { employments: { orderBy: { startsOn: 'asc' } } },
        },
        instalments: true,
      },
      orderBy: { id: 'asc' },
    });

    return rows
      .filter(
        (row) =>
          Employments.payingSite(historyOf(row.worker.employments), period) ===
          site,
      )
      .map((row) => ({
        id: row.id,
        workerId: row.workerId,
        workerName: row.worker.name,
        totalCents: row.totalCents,
        instalments: row.instalments.map((each) => ({
          periodId: each.periodId,
          amountCents: each.amountCents,
        })),
      }));
  }

  async advance(id: string): Promise<{
    readonly id: string;
    readonly workerId: string;
    readonly totalCents: number;
    readonly instalments: ReadonlyArray<{
      readonly periodId: string;
      readonly amountCents: number;
    }>;
  }> {
    const row = await this.prisma.advance.findUnique({
      where: { id },
      include: { instalments: true },
    });
    if (row === null) {
      throw new DomainError(`Adiantamento ${id} não encontrado.`);
    }
    return {
      id: row.id,
      workerId: row.workerId,
      totalCents: row.totalCents,
      instalments: row.instalments.map((each) => ({
        periodId: each.periodId,
        amountCents: each.amountCents,
      })),
    };
  }

  async recordAdvance(input: {
    readonly id: string;
    readonly workerId: string;
    readonly totalCents: number;
  }): Promise<void> {
    await this.prisma.advance.create({ data: input });
  }

  /**
   * Cobrar uma parcela neste fechamento — ou trocar a que já estava cobrada.
   *
   * `upsert` porque a decisão é do operador e ele pode mudá-la: uma parcela
   * por adiantamento e fechamento, e mexer nela é mexer na mesma linha.
   */
  async chargeInstalment(input: {
    readonly advanceId: string;
    readonly periodId: string;
    readonly amountCents: number;
  }): Promise<void> {
    await this.prisma.advanceInstalment.upsert({
      where: {
        advanceId_periodId: {
          advanceId: input.advanceId,
          periodId: input.periodId,
        },
      },
      create: {
        id: `${input.advanceId}-${input.periodId}`,
        advanceId: input.advanceId,
        periodId: input.periodId,
        amountCents: input.amountCents,
      },
      update: { amountCents: input.amountCents },
    });
  }

  /** Descobrar: o fechamento volta a não descontar nada deste adiantamento. */
  async dropInstalment(advanceId: string, periodId: string): Promise<void> {
    await this.prisma.advanceInstalment.deleteMany({
      where: { advanceId, periodId },
    });
  }

  /** Um fechamento novo, com as datas que o operador escolheu. */
  async createPeriod(input: {
    readonly id: string;
    readonly start: WorkDate;
    readonly end: WorkDate;
  }): Promise<void> {
    await this.prisma.period.create({
      data: {
        id: input.id,
        startsOn: toColumnDate(input.start),
        endsOn: toColumnDate(input.end),
        status: 'NOT_OPENED',
      },
    });
  }

  /**
   * Abrir, reabrir, arquivar e desarquivar trocam o estado **uma vez só**,
   * como o fechamento: a condição da troca vai no próprio `UPDATE`, e o pedido
   * que chega depois de outro encontra a quinzena já mudada e é recusado.
   *
   * A condição é a mesma que a rota confere, inteira — e é isso que impede
   * arquivar e reabrir ao mesmo tempo de deixarem a quinzena aberta **e**
   * arquivada: cada um exige "fechada e não arquivada", e só um dos dois
   * encontra a quinzena assim.
   */
  async openPeriod(id: string): Promise<void> {
    await this.changeOnce(id, { status: 'NOT_OPENED' }, { status: 'OPEN' });
  }

  /** Os fechamentos que se sobrepõem a este intervalo. */
  async periodsOverlapping(
    start: WorkDate,
    end: WorkDate,
  ): Promise<readonly PeriodRecord[]> {
    const rows = await this.prisma.period.findMany({
      where: {
        startsOn: { lte: toColumnDate(end) },
        endsOn: { gte: toColumnDate(start) },
      },
      orderBy: { startsOn: 'asc' },
    });
    return rows.map((row) => this.toPeriodRecord(row));
  }

  /**
   * Fechar a quinzena: é a revisão da empresa inteira, e **é aqui que a base
   * congela**.
   *
   * Os valores vigentes do cadastro viram cópia daquele período — inclusive a
   * diária ausente, que é copiada como ausente e não como zero. Depois disto o
   * cadastro pode mudar à vontade: a quinzena fechada já não muda com ele.
   *
   * A cópia é de quem ainda não tem base, e não de todo mundo: uma quinzena
   * reaberta para correção e fechada de novo mantém a diária da época dela, e
   * um aumento dado depois não entra numa quinzena antiga.
   *
   * **Fecha uma vez só**, mesmo com dois pedidos ao mesmo tempo — dois cliques,
   * ou a quinzena aberta em duas abas. A primeira coisa da transação é trocar
   * o estado de aberta para fechada; o Postgres segura a linha até o fim, e o
   * pedido que chega depois encontra a quinzena já fechada e é recusado. Antes
   * a leitura vinha fora da transação: os três pedidos respondiam "fechou", e
   * o histórico dizia que a quinzena tinha sido fechada três vezes.
   *
   * O histórico em si não entra nesta transação: é gravado depois de a
   * resposta ter sido decidida, e se falhar vai para o log sem desfazer o
   * fechamento — ADR 0019.
   */
  async closePeriod(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.period.updateMany({
        where: { id, status: 'OPEN' },
        data: { status: 'CLOSED' },
      });
      if (flipped.count === 0) {
        throw new DomainError(
          'Esta quinzena acabou de ser fechada: outro pedido chegou antes deste. Atualize a tela.',
        );
      }

      const row = await tx.period.findUniqueOrThrow({ where: { id } });
      const { period } = this.toPeriodRecord(row);
      // Só quem pertencia em algum dia da quinzena: quem saiu antes dela, ou
      // entrou depois, não tem o que congelar ali.
      const workers = (
        await tx.worker.findMany({
          where: { bases: { none: { periodId: id } } },
          include: { employments: { orderBy: { startsOn: 'asc' } } },
        })
      ).filter((worker) =>
        Employments.overlaps(historyOf(worker.employments), period),
      );

      await tx.periodWageBase.createMany({
        data: workers.map((worker) => ({
          periodId: id,
          workerId: worker.id,
          regime: worker.regime,
          dailyWageCents: worker.dailyWageCents,
          bonusPerDayCents: BONUS_PER_DAY,
          allowanceCents: worker.allowanceCents,
          bond: worker.bond,
        })),
      });
    });
  }

  /**
   * Reabrir para corrigir. A base congelada fica: reabrir é para mexer na
   * grade e nas parcelas, não para trocar a diária de uma quinzena antiga.
   */
  async reopenPeriod(id: string): Promise<void> {
    await this.changeOnce(
      id,
      { status: 'CLOSED', archivedOn: null },
      { status: 'OPEN' },
    );
  }

  /** Os lembretes de um intervalo, por dia e na ordem em que foram anotados. */
  async reminders(
    from: WorkDate,
    to: WorkDate,
  ): Promise<readonly ReminderRecord[]> {
    const rows = await this.prisma.reminder.findMany({
      where: { onDay: { gte: toColumnDate(from), lte: toColumnDate(to) } },
      orderBy: [{ onDay: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      day: toWorkDate(row.onDay),
      text: row.text,
      done: row.done,
    }));
  }

  async createReminder(input: {
    readonly id: string;
    readonly day: WorkDate;
    readonly text: string;
  }): Promise<void> {
    await this.prisma.reminder.create({
      data: { id: input.id, onDay: toColumnDate(input.day), text: input.text },
    });
  }

  /** Concluir, ou voltar atrás. Concluir não apaga: é histórico da agenda. */
  async setReminderDone(id: string, done: boolean): Promise<void> {
    const changed = await this.prisma.reminder.updateMany({
      where: { id },
      data: { done },
    });
    if (changed.count === 0) {
      throw new DomainError('Lembrete não encontrado.');
    }
  }

  /** Apagar é para o que foi anotado errado. */
  async deleteReminder(id: string): Promise<void> {
    const removed = await this.prisma.reminder.deleteMany({ where: { id } });
    if (removed.count === 0) {
      throw new DomainError('Lembrete não encontrado.');
    }
  }

  /** Uma linha no histórico. Só se acrescenta: nada aqui atualiza nem apaga. */
  async recordHistory(input: {
    readonly action: string;
    readonly label: string;
    readonly params: Record<string, unknown>;
    readonly body: unknown;
  }): Promise<void> {
    await this.prisma.historyEntry.create({
      data: {
        action: input.action,
        label: input.label,
        params: input.params as Prisma.InputJsonObject,
        body:
          input.body === null || input.body === undefined
            ? Prisma.JsonNull
            : (input.body as Prisma.InputJsonValue),
      },
    });
  }

  /**
   * O histórico, do mais recente para o mais antigo, uma página por vez:
   * `before` é o id da última linha da página anterior.
   */
  async history(
    limit: number,
    before: number | undefined,
  ): Promise<readonly HistoryRecord[]> {
    const rows = await this.prisma.historyEntry.findMany({
      where: before === undefined ? {} : { id: { lt: before } },
      orderBy: { id: 'desc' },
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      at: row.at.toISOString(),
      action: row.action,
      label: row.label,
      params: row.params,
      body: row.body,
    }));
  }

  /**
   * Every line written about one period, newest first: the ones whose route
   * named it. Which site each line is about is decided by the caller.
   */
  async historyOfPeriod(periodId: string): Promise<readonly HistoryRecord[]> {
    const rows = await this.prisma.historyEntry.findMany({
      where: { params: { path: ['periodId'], equals: periodId } },
      orderBy: { id: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      at: row.at.toISOString(),
      action: row.action,
      label: row.label,
      params: row.params,
      body: row.body,
    }));
  }

  /** Takes a closed period off the day-to-day list. Nothing else changes. */
  async archivePeriod(id: string, day: WorkDate): Promise<void> {
    await this.changeOnce(
      id,
      { status: 'CLOSED', archivedOn: null },
      { archivedOn: toColumnDate(day) },
    );
  }

  async unarchivePeriod(id: string): Promise<void> {
    await this.changeOnce(
      id,
      { archivedOn: { not: null } },
      { archivedOn: null },
    );
  }

  /** A troca condicional: só muda se a quinzena ainda estiver como se leu. */
  private async changeOnce(
    id: string,
    expected: Prisma.PeriodWhereInput,
    change: Prisma.PeriodUpdateManyMutationInput,
  ): Promise<void> {
    const changed = await this.prisma.period.updateMany({
      where: { id, ...expected },
      data: change,
    });
    if (changed.count === 0) {
      throw new DomainError(
        'Esta quinzena acabou de mudar: outro pedido chegou antes deste. Atualize a tela.',
      );
    }
  }

  private toPeriodRecord(row: {
    id: string;
    startsOn: Date;
    endsOn: Date;
    status: 'NOT_OPENED' | 'OPEN' | 'CLOSED';
    archivedOn: Date | null;
  }): PeriodRecord {
    return {
      id: row.id,
      period: Periods.period(
        toWorkDate(row.startsOn),
        toWorkDate(row.endsOn),
        row.status,
      ),
      archivedOn:
        row.archivedOn === null ? undefined : toWorkDate(row.archivedOn),
    };
  }
}

/** Só falta e meia diária carregam o abono; o resto nunca é abonado. */
function waivedOf(entry: DailyEntry): boolean {
  return entry.kind === 'ABSENCE' || entry.kind === 'HALF_DAY'
    ? entry.waived
    : false;
}

function toLeave(row: {
  kind: Leave['kind'];
  startsOn: Date;
  endsOn: Date | null;
  note: string;
}): Leave {
  return {
    kind: row.kind,
    start: toWorkDate(row.startsOn),
    end: row.endsOn === null ? undefined : toWorkDate(row.endsOn),
    note: row.note,
  };
}

function historyOf(
  rows: ReadonlyArray<{ siteId: string; startsOn: Date; endsOn: Date | null }>,
): EmploymentHistory {
  return rows.map((row) => ({
    siteId: siteId(row.siteId),
    start: toWorkDate(row.startsOn),
    end: row.endsOn === null ? undefined : toWorkDate(row.endsOn),
  }));
}

function employmentRows(
  worker: string,
  history: EmploymentHistory,
): Array<{ id: string; siteId: string; startsOn: Date; endsOn: Date | null }> {
  return history.map((stretch, index) => ({
    id: `${worker}-vinculo-${index + 1}`,
    siteId: stretch.siteId,
    startsOn: toColumnDate(stretch.start),
    endsOn: stretch.end === undefined ? null : toColumnDate(stretch.end),
  }));
}

function toRegistrationRecord(row: {
  id: string;
  employments: ReadonlyArray<{
    siteId: string;
    startsOn: Date;
    endsOn: Date | null;
  }>;
  name: string;
  role: string;
  bond: WorkerRegistration['bond'];
  notes: string;
  regime: WorkerRegistration['regime'];
  dailyWageCents: number | null;
  allowanceCents: number;
  nicknames: readonly string[];
}): RegistrationRecord {
  const history = historyOf(row.employments);
  return {
    id: row.id,
    nicknames: row.nicknames,
    // A obra de agora é a do último trecho, e não uma coluna à parte.
    siteId: Employments.currentSite(history) ?? '',
    history,
    name: row.name,
    role: row.role,
    bond: row.bond,
    notes: row.notes,
    regime: row.regime,
    // Ausente atravessa como ausente, e não como zero.
    dailyWage:
      row.dailyWageCents === null ? undefined : Money.cents(row.dailyWageCents),
    allowance: Money.cents(row.allowanceCents),
  };
}

function toColumns(values: WorkerRegistration): {
  name: string;
  role: string;
  bond: WorkerRegistration['bond'];
  notes: string;
  regime: WorkerRegistration['regime'];
  dailyWageCents: number | null;
  allowanceCents: number;
} {
  return {
    name: values.name,
    role: values.role,
    bond: values.bond,
    notes: values.notes,
    regime: values.regime,
    dailyWageCents: values.dailyWage ?? null,
    allowanceCents: values.allowance,
  };
}

function toSite(row: {
  id: string;
  name: string;
  location: string;
  sheetType: 'SEMANAL' | 'DIARIA' | 'NENHUMA';
  attendanceControl: 'INTERNO_DIARIO' | 'ENCARREGADO_PERIODICO';
  footer: string;
  active: boolean;
}): Site {
  return buildSite(
    siteId(row.id),
    {
      name: row.name,
      location: row.location,
      sheetType: row.sheetType,
      attendanceControl: row.attendanceControl,
      footer: row.footer,
    },
    row.active,
  );
}

/**
 * O adiantamento desta pessoa, visto deste fechamento.
 *
 * Uma pessoa pode ter mais de um adiantamento em aberto, e o que interessa ao
 * cálculo é a soma: quanto foi adiantado ao todo, quanto os fechamentos
 * anteriores já cobraram, e quanto este cobra. O "anterior" é decidido pela
 * data de início do período, e não pela ordem em que as linhas foram escritas.
 */
function chargeOf(
  advances: ReadonlyArray<{
    totalCents: number;
    instalments: ReadonlyArray<{
      periodId: string;
      amountCents: number;
      period: { startsOn: Date };
    }>;
  }>,
  periodId: string,
  startsOn: Date,
): AdvanceCharge {
  let total = 0;
  let before = 0;
  let now = 0;

  for (const advance of advances) {
    total += advance.totalCents;
    for (const instalment of advance.instalments) {
      if (instalment.periodId === periodId) {
        now += instalment.amountCents;
      } else if (instalment.period.startsOn < startsOn) {
        before += instalment.amountCents;
      }
    }
  }

  return Advances.advanceCharge(
    Money.cents(total),
    Money.cents(before),
    Money.cents(now),
  );
}

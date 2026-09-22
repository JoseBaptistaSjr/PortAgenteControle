/** The shapes the API sends. Money arrives twice: cents to add up, text to read. */
export interface Amount {
  readonly cents: number;
  readonly formatted: string;
}

export type DayStatus =
  | 'WORKED'
  | 'HALF_DAY'
  | 'SICK_NOTE'
  | 'ABSENT'
  | 'PENDING'
  | 'WEEKEND'
  | 'BEFORE_ADMISSION'
  | 'AFTER_DEPARTURE'
  | LeaveKind;

/** Afastado, de férias ou sumido: um período em que a pessoa não trabalha. */
export type LeaveKind = 'AFASTADO' | 'FERIAS' | 'SUMIDO';

export interface LeaveView {
  readonly id: string;
  readonly kind: LeaveKind;
  readonly start: string;
  /** Nulo: em aberto. */
  readonly end: string | null;
  readonly formatted: string;
  readonly note: string;
}

export interface DayTally {
  readonly day: string;
  readonly formatted: string;
  readonly status: DayStatus;
  readonly halfDays: number;
  /** Saturday or Sunday. Decided by the domain, never by the screen. */
  readonly weekend: boolean;
  /** Whether a shortfall on this day was excused. */
  readonly waived: boolean;
  /** Whether this day wipes the bonus of the whole period. */
  readonly forfeits: boolean;
  /** Dia passado em outra obra: conta para a pessoa, e é lançado por lá. */
  readonly elsewhere: boolean;
}

export interface Tally {
  readonly days: readonly DayTally[];
  readonly workedDays: string;
  readonly sickNoteDays: number;
  readonly fullWorkedDays: number;
  readonly absentDays: number;
  readonly partialDays: number;
  readonly waivedDays: number;
  readonly forfeitingDays: number;
  readonly pendingDays: number;
  readonly weekendDays: number;
  /** Dias antes da admissão ou depois da saída. */
  readonly outsideDays: number;
}

export interface PeriodSummary {
  readonly id: string;
  readonly start: string;
  readonly end: string;
  readonly formatted: string;
  readonly status: 'NOT_OPENED' | 'OPEN' | 'CLOSED';
}

/** Uma obra aberta no cadastro: os dados dela, com os apelidos. */
export interface SiteDetailView extends SiteView {
  readonly nicknames: readonly string[];
}

/** O que a busca achou: uma obra, ou uma pessoa com a obra de agora. */
export interface FoundView {
  readonly kind: 'SITE' | 'WORKER';
  readonly id: string;
  readonly name: string;
  /** O apelido pelo qual achou, quando foi por apelido. */
  readonly matchedBy: string | null;
  readonly siteId: string;
}

/** Um pedaço de onde a pessoa esteve: um trecho do vínculo, ou uns dias fora. */
export type WhereaboutView =
  | {
      readonly kind: 'VINCULO';
      readonly site: string;
      readonly start: string;
      readonly end: string | null;
      readonly formatted: string;
    }
  | {
      readonly kind: 'TEMPORARIA';
      readonly id: string;
      readonly from: string;
      readonly site: string;
      readonly start: string;
      readonly end: string;
      readonly formatted: string;
      readonly reason: string;
      readonly reportedBy: string;
      readonly source: MovementSource;
    };

export type MovementSource =
  'MANUAL' | 'FOLHA_ASSINADA' | 'ENCARREGADO' | 'AJUSTE';

export interface WhereaboutsView {
  readonly worker: {
    readonly id: string;
    readonly name: string;
    readonly siteId: string;
  };
  readonly leaves: readonly LeaveView[];
  readonly whereabouts: readonly WhereaboutView[];
}

export type CheckpointKind =
  | 'QUINTA_PRIMEIRA_SEMANA'
  | 'QUINTA_SEGUNDA_SEMANA'
  | 'FECHAMENTO_QUINZENA'
  | 'AJUSTE_MANUAL'
  | 'OUTRO';

export type CheckpointStatus = 'PENDENTE' | 'CONFERIDO' | 'DESCARTADO';

/** Uma coleta de informação do encarregado, como a API manda. */
export interface CheckpointView {
  readonly id: string;
  readonly collectedOn: string;
  readonly collectedOnFormatted: string;
  readonly kind: CheckpointKind;
  /** "16/08/2026 a 20/08/2026". */
  readonly covers: string;
  readonly reportedBy: string;
  readonly receivedBy: string;
  readonly summary: string;
  readonly notes: string;
  readonly status: CheckpointStatus;
}

/** Um lembrete da agenda. */
export interface ReminderView {
  readonly id: string;
  /** AAAA-MM-DD. */
  readonly day: string;
  /** DD/MM/AAAA. */
  readonly formatted: string;
  readonly text: string;
  readonly done: boolean;
}

/** O mês da agenda, com o "hoje" da instância para marcar no calendário. */
export interface AgendaView {
  readonly month: string;
  readonly today: string;
  readonly reminders: readonly ReminderView[];
}

/** Uma linha do histórico de alterações. */
export interface HistoryLine {
  readonly id: number;
  /** O instante, em ISO. */
  readonly at: string;
  readonly label: string;
  /** Os detalhes já redigidos pela API: "dia: 21/08/2026". */
  readonly details: readonly string[];
}

/** Uma alteração da obra na quinzena, já numa frase: a coluna da apuração. */
export interface SiteChange {
  readonly id: number;
  /** O instante, em ISO. */
  readonly at: string;
  readonly text: string;
}

/** Um fechamento da empresa, arquivado ou não — a lista inteira. */
export interface CompanyPeriod extends PeriodSummary {
  readonly archivedOn: string | null;
}

export type SheetType = 'SEMANAL' | 'DIARIA' | 'NENHUMA';

export type AttendanceControl = 'INTERNO_DIARIO' | 'ENCARREGADO_PERIODICO';

/** O que o escritório preenche sobre uma obra. */
export interface SiteDetails {
  readonly name: string;
  readonly location: string;
  readonly sheetType: SheetType;
  readonly attendanceControl: AttendanceControl;
  /** O que a obra manda escrever no pé da folha de ponto. */
  readonly footer: string;
}

export interface SiteView extends SiteDetails {
  readonly id: string;
  /** Inativa sai do painel e não perde nada. */
  readonly active: boolean;
}

export interface SiteSummary extends SiteView {
  readonly periods: readonly PeriodSummary[];
}

export interface WorkerTally {
  readonly id: string;
  readonly name: string;
  /** O recado da quinzena sobre a pessoa. Vazio quando não há. */
  readonly note: string;
  readonly tally: Tally;
}

export interface PeriodTallyView {
  readonly period: {
    readonly id: string;
    readonly site: string;
    readonly siteId: string;
    readonly start: string;
    readonly end: string;
    readonly status: PeriodSummary['status'];
    /** O dia em que saiu da lista do dia a dia. Nulo: não arquivado. */
    readonly archivedOn: string | null;
  };
  readonly today: string;
  readonly workers: readonly WorkerTally[];
}

export type WageRegime = 'PROPRIO' | 'SEM_GRATIFICACAO' | 'FORA_DO_CALCULO';

export interface Breakdown {
  /** Quem está fora do cálculo aparece marcado, nunca omitido. */
  readonly outOfCalculation: boolean;
  readonly workedDays: string;
  readonly paidDays: string;
  readonly sickNoteDays: number;
  readonly wages: Amount;
  readonly bonus: Amount;
  /** True when an absence wiped the bonus, as opposed to there being none. */
  readonly bonusForfeited: boolean;
  readonly allowance: Amount;
  readonly gross: Amount;
  readonly advance: Amount;
  /** O que ainda falta do adiantamento. Derivado, nunca guardado. */
  readonly advanceBalance: Amount;
  readonly toReceive: Amount;
}

export interface CalculationView {
  readonly period: {
    readonly id: string;
    readonly site: string;
    /** Quinzena ainda aberta: a conta é prévia e pode mudar até o fechamento. */
    readonly provisional: boolean;
  };
  readonly workers: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly regime: WageRegime;
    readonly dailyWage: Amount | null;
    /** `null` para quem é pago em outra obra nesta quinzena. */
    readonly breakdown: Breakdown | null;
    /** A obra que paga a quinzena, quando não é esta. */
    readonly paidAt?: string;
    /** A conta aberta em frases. Nula fora do cálculo; ausente se paga fora. */
    readonly explanation?: ExplanationView | null;
  }>;
}

/** Como a conta de uma pessoa chega ao valor, em frases prontas da API. */
export interface ExplanationView {
  /** "7,5 × R$ 157,95 — 5,5 trabalhadas + 2 de atestado". */
  readonly wages: string;
  /** Só quando a diária arredondou meio centavo. */
  readonly rounding: string | null;
  readonly bonus: string;
  readonly bonusLost: boolean;
}

/**
 * Os números de uma obra na quinzena, prontos: a tela não soma nada. São as
 * mesmas seções dos relatórios de fechamento e de remuneração.
 */
export interface SiteSummaryView {
  readonly dates: string;
  readonly today: string;
  readonly people: number;
  readonly calculated: number;
  readonly outOfCalculation: number;
  readonly missingWage: number;
  readonly paidElsewhere: number;
  readonly workedDays: string;
  readonly sickNoteDays: number;
  readonly absentDays: number;
  readonly waivedDays: number;
  readonly partialDays: number;
  readonly bonusForfeited: number;
  readonly toReceive: Amount;
  readonly advance: Amount;
  /** Dias úteis até poder fechar — a mesma medida da recusa da API. */
  readonly workdaysLeft: number;
  readonly closableFrom: string;
  readonly closableNow: boolean;
  /** Quem pede um olhar antes de fechar, numa frase — a mesma do relatório. */
  readonly attention: ReadonlyArray<{
    readonly workerName: string;
    readonly text: string;
    readonly bonusLost: boolean;
  }>;
}

/** Quem emite o recibo. Sem ela, não há recibo a emitir. */
export interface CompanyView {
  readonly configured: boolean;
  readonly name: string;
  readonly city: string;
  readonly hasLogo: boolean;
}

export interface ReceiptView {
  readonly company: string;
  readonly worker: string;
  readonly site: string;
  readonly lines: ReadonlyArray<{
    readonly label: string;
    readonly amount: Amount;
  }>;
  readonly gross: Amount;
  readonly advance?: Amount;
  readonly total: Amount;
  readonly totalInWords: string;
  readonly statement: string;
  /** A praça e a data: "CIDADE INVENTADA, 19/09/2026". */
  readonly place: string;
  readonly notice: string;
  /** Presente enquanto a quinzena está aberta: o recibo é prévia e diz isso. */
  readonly provisional?: string;
  readonly text: string;
}

/** Um adiantamento, visto de um fechamento. O saldo vem derivado. */
export interface AdvanceView {
  readonly id: string;
  readonly workerId: string;
  readonly worker: string;
  readonly total: Amount;
  readonly before: Amount;
  readonly now: Amount;
  readonly balance: Amount;
}

export type Bond =
  | 'COM_CARTEIRA'
  | 'SEM_CARTEIRA'
  | 'TERCEIRIZADO'
  | 'DIARISTA'
  | 'NAO_INFORMADO';

/** O cadastro de uma pessoa: quem ela é, e os valores vigentes. */
export interface RegistrationView {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  /** A relação com a empresa. Não é como a pessoa é paga: isso é o regime. */
  readonly bond: Bond;
  readonly notes: string;
  readonly regime: WageRegime;
  /** Ausente atravessa como ausente: `null` não é R$ 0,00. */
  readonly dailyWage: Amount | null;
  readonly allowance: Amount;
  /** Como a pessoa é chamada na obra. */
  readonly nicknames: readonly string[];
  /** O vínculo, do mais antigo ao mais recente. Saída `null` é vínculo aberto. */
  readonly employments: ReadonlyArray<{
    readonly siteId: string;
    readonly start: string;
    readonly end: string | null;
  }>;
}

/** Uma pessoa na lista da empresa: o cadastro, e onde está ou esteve. */
export interface PersonView extends RegistrationView {
  /** A obra de agora, ou a última, para quem saiu. */
  readonly siteId: string;
  readonly siteName: string;
  /** Ainda no vínculo. */
  readonly employed: boolean;
  /** "20/08/2026", para quem saiu. */
  readonly leftOn: string | null;
}

/** A quinzena da empresa no painel, pronta: a tela não soma nada. */
export type CompanyDashboard =
  | { readonly period: null }
  | {
      readonly period: {
        readonly id: string;
        /** "16 a 31 de agosto". */
        readonly title: string;
        readonly dates: string;
        readonly status: PeriodSummary['status'];
      };
      /** Outras quinzenas abertas ao mesmo tempo; o painel mostra a mais antiga. */
      readonly alsoOpen: number;
      readonly today: string;
      readonly workdays: number;
      readonly workdaysPassed: number;
      readonly workdaysLeft: number;
      readonly closableFrom: string;
      readonly closableNow: boolean;
      readonly people: number;
      readonly toReceive: Amount;
      readonly advanceBalance: Amount;
      readonly attention: ReadonlyArray<{
        readonly reason: string;
        readonly label: string;
        readonly count: number;
        /** "Charlie Fulano, Foxtrote Beltrano e mais 4". */
        readonly names: string;
      }>;
      /** Cada obra ativa, com os números dela nesta quinzena. */
      readonly sites: readonly SiteCardView[];
    };

/** Uma obra no painel: os números do cartão e a presença dia a dia. */
export interface SiteCardView {
  readonly siteId: string;
  readonly people: number;
  readonly absentDays: number;
  readonly sickNoteDays: number;
  readonly toReceive: Amount;
  readonly daily: ReadonlyArray<{
    readonly day: string;
    /** "26/08". */
    readonly formatted: string;
    /** As diárias do dia, no formato do sistema: "5,5". */
    readonly workedDays: string;
    readonly halfDays: number;
    readonly weekend: boolean;
    readonly pending: boolean;
    readonly today: boolean;
  }>;
}

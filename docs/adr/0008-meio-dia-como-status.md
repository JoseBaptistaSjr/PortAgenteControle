# ADR 0008 — Meio dia é status próprio, e zera o período

**Data:** 2026-09-06
**Estado:** aceito
**Decide:** o que meia diária é, e o que ela custa.

---

## Contexto

Meia diária era `WORKED` com `halfDays: 1` — um dia trabalhado **menor**. Ela
pagava metade da diária e gerava metade da gratificação, e não zerava nada.

No negócio é outra coisa ([`dominio.md`](../dominio.md) §3, divergência 11.4):
meia diária tem status próprio, paga meia diária, **não gera gratificação** e
**zera a gratificação do período inteiro** — como a falta.

A diferença é de natureza, não de grau. Meia diária não é uma presença menor: é
**não ter comparecido**, e a gratificação premia ter comparecido à quinzena
inteira. Quem sai no meio do dia não cumpriu a quinzena, e a regra do
[ADR 0004](0004-a-falta-zera-a-gratificacao.md) incide igual.

Este item esperou o [ADR 0007](0007-o-abono.md): endurecer a regra antes de
existir escape deixaria o sistema mais severo que a empresa em dois pontos em
vez de um.

## Decisão

### 1. `HALF_DAY` é status do dia e tipo de lançamento

Não é `WORKED` com quantidade. Um status próprio, porque o que ele faz não é
"trabalhar menos": é uma falha de assiduidade que por acaso paga metade.

### 2. Paga metade, gera nada, zera o período

| | Salário | Gratificação daquele dia | Gratificação do período |
|---|---|---|---|
| `WORKED` | 1 diária | sim | — |
| `SICK_NOTE` | 1 diária | **não** | — |
| `HALF_DAY` | meia diária | **não** | **zera** |
| `ABSENT` | nada | **não** | **zera** |

A gratificação passou a ser contada por **dias trabalhados inteiros**
(`fullWorkedDays`), e não pela quantidade de meias diárias. Antes, meia diária
rendia metade da gratificação daquele dia; agora não rende nada — nem quando
abonada, porque o abono tira a zeragem e mais nada.

### 3. Pode ser abonada, pelo mesmo gesto da falta

A marca do ADR 0007 já estava no lugar certo. `waived` deixou de ser exclusiva
da falta e passou a valer para os dois — que é exatamente o que a especificação
diz: *"um dia de `FALTA` ou `MEIO_DIA` pode ser marcado como abonado"*.

### 4. Quem decide o que zera é a apuração, não o cálculo

`DayTally.forfeits` diz, por dia, se aquele dia zera o período. O cálculo lê a
contagem e não repete a regra:

```ts
const bonusForfeited = tally.forfeitingDays > 0;
```

Isso importa por causa do caso seguinte.

### 5. Meia diária de sábado não zera nada

Nada era esperado num sábado. Quem trabalhou metade dele trabalhou **a mais**,
não a menos — e cobrar a gratificação da quinzena por isso seria punir quem
apareceu num dia em que ninguém precisava aparecer.

A apuração sabe o que é dia útil, então é ela quem faz essa distinção. O
cálculo não poderia: ele recebe contagens, e uma contagem não sabe em que dia
da semana caiu.

### 6. O `amount` do lançamento sumiu

Com meia diária virando tipo próprio, `WORKED` passou a ser sempre um dia
inteiro — ele só existe para o dia em que a presença **não** é o padrão, que é
o turno de sábado. A coluna `amount` e o enum `DayAmount` saíram: campo que
sobra é campo que alguém preenche errado.

## Alternativas consideradas

**Manter `WORKED` com quantidade e só mudar o cálculo.** Menos mexida. Descartada
porque deixaria a contradição no tipo: um valor chamado "trabalhou" que zera a
gratificação por não ter trabalhado. O tipo passaria a mentir, e alguém leria
`WORKED` e concluiria o contrário do que a regra faz.

**Zerar também com meia diária de sábado.** Uma regra a menos. Descartada por
punir quem apareceu a mais — e por ser o tipo de canto que ninguém nota até
sair num recibo.

**Manter meia diária gerando metade da gratificação quando abonada.** Parece
generoso e simétrico com o salário. Descartada porque contraria o limite escrito
no ADR 0007: o abono tira a zeragem e **nada mais**. Gratificação de meia diária
seria o abono fazendo uma segunda coisa.

## Consequências

**Ganha-se:** a última divergência da seção 11 com código pendente fecha. O
`dominio.md` e o código passam a dizer a mesma coisa sobre os quatro status do
dia.

**Paga-se:** o ciclo do clique na tela ficou com seis passos — presente, falta,
falta abonada, atestado, meia diária, meia abonada. É longo, e é o preço de o
vocabulário estar completo. Um gesto melhor para o abono está no roadmap.

**Barreira ativa, e é a terceira vez que ela paga:** o teste do seed exige que a
demonstração contenha alguém que perdeu a gratificação **por meia diária**. Sem
isso a regra existiria sem aparecer, como quase aconteceu com o abono — e como
de fato aconteceu antes do ADR 0005.

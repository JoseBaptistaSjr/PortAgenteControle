# ADR 0020 — Afastado, férias e sumido: o período que tira a presença do dia vazio

**Data:** 2026-09-19
**Estado:** aceito
**Decide:** o que acontece com os dias de quem está afastado, de férias ou
sumido — e a exceção que isso abre na regra do dia vazio.

---

## Contexto

O [ADR 0005](0005-o-dia-vazio-e-presenca.md) fez do dia útil sem lançamento
uma **presença**: só a exceção se lança. É o que torna a grade rápida — e é
também o que faz **quem some continuar sendo pago**, se ninguém lançar falta
por falta, dia por dia. Com a instância real em uso, o dono do produto pediu
estados para isso: afastado, de férias, sumido ("sem informação").

## Decisão

Tomada com o dono do produto em 2026-09-19.

### 1. São períodos da pessoa, com início e fim

O fim pode ficar **em aberto** — o sumido continua sumido até alguém decidir;
o afastado, até a alta —, e se dá depois. Marcar por período, e não dia a dia,
é o que permite "férias de 01 a 30" e "sumido desde segunda" num gesto.

### 2. O período preenche o dia vazio; o dia lançado vence

Nos dias **sem lançamento**, o período toma o lugar da presença. O que foi
lançado à mão num dia continua valendo: nada lançado some por baixo de um
período. Na grade, o primeiro clique num dia desses lança que a pessoa **veio
trabalhar** — a exceção provável —, e o ciclo segue o de sempre.

### 3. O que cada um faz

| Estado | Paga a diária | Zera a gratificação | Tira a cesta |
|---|---|---|---|
| **afastado** | não | não | **sim** |
| **férias** | não | não | não |
| **sumido** | não | **sim**, como a falta | **sim** |

Férias e afastamento de carteira se pagam na folha oficial, fora deste sistema.
O sumido é ausência sem justificativa, e custa como a falta — em dia útil;
sábado e domingo não custam nada, porque nada era esperado ali.

### 4. Não alcança quinzena fechada

Um período que cobre dias de uma quinzena fechada mudaria o valor dela depois
de fechada. Marcar, mudar o fim ou apagar um período que alcança uma quinzena
fechada é recusado — reabre-se a quinzena, como para as datas do vínculo
([ADR 0015](0015-vinculo-com-datas.md)). Um período em aberto pode atravessar
uma quinzena que fechou com ele: ao dar o fim, só os dias que mudam são
conferidos.

### 5. Aparece onde alguém vai olhar

O relatório de fechamento põe no quadro de atenção quem esteve afastado, de
férias ou sumido na quinzena; a cesta diz os dias de afastamento e de sumiço.
Dois períodos da mesma pessoa não se sobrepõem.

## Alternativas consideradas

**Dia a dia na grade**, como mais estados do ciclo do clique. Descartada: férias
de trinta dias seriam trinta cliques por pessoa, e o sumido — que só se percebe
depois de alguns dias — precisaria ser marcado para trás, dia por dia.

**O período vence o lançamento.** Descartada: esconderia o que alguém lançou à
mão, e quem veio trabalhar num dia de férias não teria como ter o dia pago.

**Dar saída sozinho a quem fica sumido por muito tempo.** Descartada pelo dono
do produto: a saída é decisão, e continua sendo o gesto de sempre, no cadastro.

## Consequências

**A regra do dia vazio ganha uma exceção**, escrita no ADR 0005: vazio é
presença **fora** de um período. Toda a apuração passa a receber os períodos da
pessoa, junto do vínculo.

## Revisto em 2026-09-21 — do clique para o menu

O item 2 diz que o primeiro clique num dia de afastamento, férias ou sumiço
lança que a pessoa veio trabalhar. O clique agora abre o menu do dia; a regra
continua a mesma na forma nova: nesses dias, "presente" (`P`) lança que a
pessoa veio trabalhar, em vez de apagar o lançamento. [ADR 0026](0026-menu-do-dia.md).

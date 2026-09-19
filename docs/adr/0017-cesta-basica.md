# ADR 0017 — A cesta básica olha o mês, e só pune o que foi lançado

**Data:** 2026-09-18
**Estado:** aceito
**Decide:** quem recebe a cesta básica ao fim do mês — `dominio.md` §7 —, nos
pontos em que o sistema original e a especificação não bastavam.

---

## Contexto

O sistema original decide a cesta sobre um intervalo digitado: recebe quem tem
carteira, não tem falta nem atestado no intervalo e não foi admitido depois do
dia 10 do mês. Quem está sem registro nenhum é elegível — a regra pune
ocorrência, não silêncio. Quatro coisas mudaram desde que essa regra foi
escrita, ou nunca foram decididas:

- a **meia diária** virou status (ADR 0008) e zera a gratificação como a falta,
  mas a cesta do original não a enxergava;
- o **abono** existe (ADR 0007), e no original a cesta o ignorava: falta
  abonada tirava a cesta;
- o vínculo virou **histórico com datas** (ADR 0015), com saída, readmissão e
  troca de obra (ADR 0016) — o original só tinha "ativo agora";
- o período aqui é a **quinzena da empresa**, com datas livres, e a cesta é
  entregue por **mês**.

## Decisão

Tomada com o dono do produto em 2026-09-16 (meia diária) e 2026-09-18 (o
resto).

### 1. O mês é o do calendário

A cesta é avaliada do dia 1 ao último dia do mês, sobre os dias de toda
quinzena que encosta nele. Cada pessoa é apurada uma vez por quinzena, na obra
que paga a quinzena, onde a apuração dela está inteira. Dia que nenhuma
quinzena cobre não aparece, e não pune ninguém.

### 2. Tiram a cesta

| Motivo | Quando |
|---|---|
| vínculo | qualquer vínculo que não seja com carteira |
| admissão recente | admitido — ou **readmitido** — depois do dia 10 do mês |
| saída no mês | saiu antes do último dia do mês |
| falta | falta **não abonada** em dia útil |
| meia diária | meia diária **não abonada** em dia útil |
| atestado | qualquer atestado |

Cada pessoa sai com **todos** os motivos e os dias de cada um. É a lista sobre a
qual alguém vai perguntar "por que eu não?", e a resposta tem de estar no
papel.

### 3. A meia diária tira a cesta

No original, não tirava. Aqui ela zera a gratificação por ser ausência não
abonada (ADR 0008), e passa a pesar na cesta pela mesma razão.

### 4. O abono poupa a cesta

Falta e meia diária abonadas **não** tiram a cesta. O abono, na maior parte das
vezes, é feriado: lançado como falta abonada para todo mundo, ele tiraria a
cesta da empresa inteira no mês que tem feriado. A falta que conta aqui é
exatamente a que zera a gratificação — lançada, em dia útil, sem abono — e é
isso que o código lê: a mesma marca `forfeits` da apuração, e não uma segunda
definição de falta.

Isto **revê o ADR 0007**, que dizia que o abono não faz mais nada além de
poupar a gratificação. Agora ele faz duas coisas, e as duas pelo mesmo motivo.

### 5. Quem saiu no mês aparece, e não recebe

A cesta é entregue no fim do mês, a quem ainda está. Quem saiu antes do último
dia aparece entre os que não recebem, com a data da saída — não some da lista.
Quem saiu no próprio último dia cumpriu o mês. Quem saiu antes de o mês começar
não entra no relatório.

### 6. Troca de obra não é admissão, e a pessoa aparece uma vez

Trechos encostados — o fim de um na véspera do começo do outro — são um vínculo
só: a transferência não reinicia a contagem do dia 10. A pessoa aparece na obra
onde terminou o mês, ou, tendo saído, na última em que esteve.

## Alternativas consideradas

**Falta abonada tira a cesta, como no original.** Mantinha o ADR 0007 intacto.
Descartada porque o abono é quase sempre feriado, e a regra tiraria a cesta de
todos no mês de um feriado — o que ninguém quer, e que obrigaria o escritório a
deixar de lançar o feriado para proteger a cesta, perdendo a informação.

**Quem saiu no mês fica fora do relatório, como no original**, que olhava só os
ativos. Descartada porque o relatório é conferido contra a folha, e uma pessoa
que desaparece da lista vira a pergunta "e fulano?". Aparecer com o motivo
responde.

**Avaliar a cesta pelas quinzenas do mês, e não pelo calendário.** Descartada
porque a quinzena tem datas livres e pode cruzar a virada do mês; a cesta é do
mês, e os dias fora dele não são dela.

## Consequências

**Ganha-se:** a cesta usa a mesma noção de falta que a gratificação. Uma pessoa
não pode ter perdido a gratificação por uma falta que a cesta não viu, nem o
contrário.

**O vínculo é o do cadastro de hoje**, como no original: mudar o vínculo de
alguém muda a cesta de meses passados. É aceitável enquanto o relatório é tirado
no fim do mês a que se refere; se passar a ser consultado para meses antigos,
o vínculo precisa entrar no histórico com datas, como a obra entrou.

## Revisto em 2026-09-18 — o fechamento mensal usa o mesmo mês

O fechamento mensal chegou depois desta decisão e usa **o mesmo mês do
calendário**, com as mesmas regras de quem entra e em que obra aparece: os dois
papéis do mês falam das mesmas pessoas, no mesmo lugar.

A especificação dá como datas reais uma primeira quinzena de setembro de 31/08
a 11/09 e uma segunda de 14/09 a 25/09 — as quinzenas do negócio **não seguem o
calendário**. Por isso a pergunta voltou ao dono do produto, com três opções:
juntar as quinzenas que **terminam** no mês (setembro seria 31/08 a 25/09), um
intervalo digitado a cada vez, como no original, ou o mês do calendário. A
escolha foi o **mês do calendário**.

A consequência é aceita e fica escrita: quando uma quinzena cruza a virada, os
dias dela se dividem entre os dois meses, e o mensal **não é** a soma dos
relatórios de fechamento das quinzenas que o tocam — é a soma deles **dia a
dia, dentro do mês**. Quando as quinzenas cabem inteiras no mês, as duas coisas
coincidem, e o teste de integração verifica exatamente isso sobre agosto no
seed.

## Revisto em 2026-09-19 — afastado e sumido tiram a cesta

Com os períodos do [ADR 0020](0020-afastado-ferias-sumido.md), dois motivos
novos tiram a cesta do mês: dias de **afastamento** e dias de **sumiço**, com os
dias escritos, como a falta. **Férias não tiram** — decisão do dono do produto.

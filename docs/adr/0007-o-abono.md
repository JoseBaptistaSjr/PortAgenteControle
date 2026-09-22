# ADR 0007 — O abono, e exatamente até onde ele vai

**Data:** 2026-09-06
**Estado:** aceito
**Decide:** como uma falta deixa de custar a gratificação, e o que o abono
**não** faz.

---

## Contexto

O [ADR 0004](0004-a-falta-zera-a-gratificacao.md) decidiu que uma falta zera a
gratificação do período inteiro. A regra é a do negócio, e está certa — mas
ficou **aplicada pela metade**: no negócio a falta pode ser abonada, e sem esse
escape uma falta única custa a quinzena inteira **sem exceção possível**.

O sistema estava mais duro que a empresa que ele modela. E não é um caso raro:
o uso principal do abono é **feriado** — um dia em que ninguém trabalhou, todo
mundo consta ausente, e nada disso deveria custar nada a ninguém.

## Decisão

### 1. O abono é uma marca na falta

```ts
{ kind: 'ABSENCE', workerId, date, waived: boolean }
```

Uma coluna, não uma tabela. Isso é consequência direta do
[ADR 0005](0005-o-dia-vazio-e-presenca.md): **enquanto a falta era inferida do
silêncio, não havia linha nenhuma onde pendurar a marca**, e o abono teria
exigido uma tabela própria de (pessoa, dia) só para dizer que uma ausência que
não existia como registro estava justificada. Inverter o padrão primeiro
transformou este ADR num campo booleano.

### 2. O efeito é um só, e é isto

**Uma falta abonada não zera a gratificação do período.**

```ts
const bonusForfeited = tally.absentDays > tally.waivedDays;
```

### 3. E o abono não faz mais nada — o limite, escrito

Não transforma o dia em trabalhado. Não acrescenta diária. Não mexe no
auxílio, no adiantamento, na contagem de dias pagos, em nada.

**A falta abonada continua sendo falta**, continua aparecendo como falta e
continua contando na coluna de faltas. O que ela deixa de fazer é uma coisa só.

Abono que faz mais do que isso é a forma óbvia de errar aqui, e por isso o
limite é **afirmado por teste**, não apenas escrito: `wage.test.ts` compara uma
falta abonada com uma não abonada e exige que salário, dias trabalhados, dias
pagos, auxílio e adiantamento sejam **idênticos**, e que a única diferença
esteja na gratificação.

### 4. Só falta se abona

Atestado e dia trabalhado não zeram a gratificação, então não há o que abonar
neles. A API recusa a marca em qualquer outro lançamento — guardá-la seria
guardar um estado que o domínio nunca vai ler, e estado que ninguém lê é estado
que diverge em silêncio.

### 5. Na tela, o abono vem logo depois da falta

O ciclo do clique passa a ser: presente → falta → **falta abonada** → atestado →
meia diária → presente. É o gesto de quem acabou de lançar um feriado.

A falta abonada tem marca própria — `⊘` contra `—` —, porque as duas custam
coisas diferentes e não podem parecer a mesma. E a coluna de faltas mostra
quantas são abonadas: `3 (1 abonada)`.

## Alternativas consideradas

**Um status próprio, `ABSENT_WAIVED`.** Seria mais fácil de desenhar na tela.
Descartada porque não é o que a coisa é: a especificação lista quatro status do
dia, e o abono é uma **marcação sobre um deles**. Um status a mais duplicaria
todos os lugares que hoje perguntam "isto é falta?" e criaria a chance de um
deles esquecer o novo caso.

**Abonar o período inteiro, e não o dia.** Mais simples de operar. Descartada
porque perde a informação: abonar o período não diz *qual* dia foi o feriado, e
no ano seguinte ninguém sabe dizer por que aquela quinzena não zerou.

**Abonar a coluna inteira de uma vez.** É como o feriado realmente funciona —
um dia, todo mundo. Não descartada, **adiada**: a marca é por pessoa e por dia,
como o negócio já a guarda, e um gesto de tela que abone a coluna se constrói
em cima dela sem mudar o modelo. Fica anotado no roadmap.

## Consequências

**Ganha-se:** o ADR 0004 deixa de estar aplicado pela metade. Na demonstração,
das oito pessoas com gratificação na base numa obra conferida, uma mantém a
gratificação **por causa** do abono — que é o caso que prova que a regra faz
alguma coisa.

**Uma barreira que nasceu junto, e é a mais importante daqui:** um teste do seed
exige que a demonstração contenha os três desfechos — quem perdeu a
gratificação, quem a manteve sem nada a abonar, e quem a manteve só porque a
falta foi abonada. A primeira versão deste ADR passava em todos os testes e
produzia **zero** pessoas no terceiro caso: a regra existia e o efeito dela não
aparecia em tela nenhuma. Regra que a vitrine não mostra é regra que ninguém
acredita que existe.

**Fica em aberto:** **meio dia** ainda não zera a gratificação, e no negócio
zera, como a falta. Quando passar a zerar, ele também precisa poder ser
abonado — a marca já está no lugar certo para isso.

## Revisto em 2026-09-19 — o dia abonado paga a diária a quem tem carteira

A primeira linha deste ADR dizia que o abono **não acrescenta dia ao salário**.
Com a instância real em uso, o dono do produto disse como o negócio paga o
feriado, e não é igual para todos:

- regime **próprio** e **com carteira**: o dia abonado **paga a diária
  inteira** — a falta abonada vale o dia, e a meia diária abonada é completada
  ao dia inteiro;
- **todos os outros** — sem gratificação, terceirizado, sem carteira, diarista:
  o dia abonado é um dia a menos, e a meia abonada continua pagando meia.

O que não muda: o dia abonado não ganha a gratificação dele, que premia o dia
trabalhado; e para ninguém ele zera a gratificação da quinzena.

**O vínculo passa a ser congelado** com a base da quinzena, junto da diária e do
regime: agora ele muda dinheiro, e lido do cadastro de hoje, mudar o vínculo de
alguém mudaria uma quinzena já fechada. A migração preenche as bases que já
existiam com o vínculo de hoje. O recibo diz quantas das diárias são de abono,
para um dia que ninguém trabalhou não parecer erro de conta.

## Revisto em 2026-09-18 — abonar a coluna inteira

A alternativa **adiada** acima — abonar a coluna inteira de uma vez — foi feita,
e a previsão de que ela se construiria **sem mudar o modelo** estava errada.

Abonar a coluna cabe na marca que existe. **Desfazer, não.** A primeira versão
desfazia pela marca: falta abonada voltava a presença, meia abonada a meia. O
teste de integração, abonando e desfazendo um dia do seed, pegou o que isso
fazia: uma **falta de verdade**, que já estava no dia antes do feriado, voltava
como **presença** — um dia de salário pago a quem faltou. Com uma falta abonada
à mão, o mesmo: ela não paga o dia, a presença paga. A marca não sabe quem a
pôs, e um desfazer que não sabe o que desfaz muda dinheiro.

Por isso o lançamento ganhou uma marca opcional, `columnMark`: **CREATED** quando
o gesto escreveu num dia vazio, **WAIVED** quando abonou uma falta ou meia diária
que já estava lá. Desfazer apaga o que ele criou e tira o abono do que ele
abonou; o resto não é dele. Um clique à mão apaga a marca, e o lançamento passa
a ser de quem clicou. O efeito do abono sobre a conta não muda em nada.

## Revisto em 2026-09-18 — a cesta

O abono passou a fazer **duas** coisas: poupa a gratificação, como antes, e
**poupa a cesta básica** — falta e meia diária abonadas não a tiram. O motivo é
o mesmo do começo deste ADR: o abono é quase sempre feriado, e um feriado
lançado como falta abonada para todo mundo tiraria a cesta da empresa inteira no
mês. A marca continua uma só, por pessoa e por dia; o que mudou é quem a lê. A
decisão, com as alternativas, está no [ADR 0017](0017-cesta-basica.md).

## Revisto em 2026-09-21 — o ciclo do clique saiu

O item 5 descreve o ciclo do clique, com o abono logo depois da falta. O ciclo
deu lugar a um menu do dia e a uma letra por opção — a falta abonada é `B`, e
a meia abonada, `N` —, e o gesto de quem lança um feriado passou a ser uma
tecla só. A marca própria da falta abonada (`⊘` contra `—`) continua valendo.
[ADR 0026](0026-menu-do-dia.md).

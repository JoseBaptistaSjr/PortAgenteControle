# ADR 0010 — O regime de remuneração, e o que "fora do cálculo" obriga

**Data:** 2026-09-06
**Estado:** aceito — revisto em 2026-09-17, ver o fim
**Decide:** como uma pessoa é remunerada, e o que o sistema faz com quem não é
calculado.

---

## Contexto

A especificação descreve o **regime de remuneração** desde sempre
([`dominio.md`](../dominio.md) §2) e o código não tinha nada disso: todo mundo
recebia diária e gratificação.

| Regime | Efeito |
|---|---|
| `proprio` | diária + gratificação |
| `sem_gratificacao` | diária, sem gratificação |
| `fora_do_calculo` | presença registrada; remuneração **não calculada** |

E ele é **eixo independente do vínculo**: o vínculo diz que relação a pessoa tem
com a empresa, o regime diz como ela é remunerada. Um terceirizado pode estar
fora do cálculo, e um registrado também. Confundir os dois é o erro clássico
aqui, e é por isso que são campos separados.

Isto não estava na seção 11 do `dominio.md`. Apareceu ao resolver a 11.2: **while
a gratificação era campo por pessoa, dar zero a alguém imitava
`sem_gratificacao` por acidente**, e a falta do conceito não incomodava. Com a
gratificação virando valor único do projeto ([ADR 0009](0009-gratificacao-valor-unico.md)),
a muleta caiu.

## Decisão

### 1. O regime é congelado, como o resto da base

`WageBase.regime`. Ele é copiado para o período quando a obra é conferida, pelo
mesmo motivo da diária: quem mudou de regime este mês não pode ver a quinzena
passada mudar de valor.

### 2. `SEM_GRATIFICACAO` nunca soma a parcela, nem no período limpo

Não é gratificação perdida — é gratificação que **não existe** para aquela
pessoa. A distinção sobrevive no `bonusForfeited`, que continua falso aqui: as
duas situações mostram R$ 0,00 e a razão é oposta.

Este é o campo que o ADR 0009 deixou órfão de caso real na demonstração. Ele
voltou a ter um.

### 3. `FORA_DO_CALCULO` zera tudo e **diz que zerou**

`WageBreakdown.outOfCalculation`. Todos os valores saem zero, e nenhum deles
significa "ganhou nada": significam **ninguém fez esta conta**.

A distinção tem de sobreviver até a tela, e é aqui que está a regra em letras
miúdas da especificação — *"quem está assim aparece no relatório **marcado**,
nunca omitido. Sumir com alguém seria o sistema esquecendo uma pessoa."*

Três consequências caem daí, e nenhuma é opcional:

* **A apuração continua sendo feita.** A presença é registrada; o que não
  acontece é a remuneração. `workedHalfDays`, atestados e faltas continuam
  contados e visíveis.
* **A tela mostra "fora do cálculo"**, não `R$ 0,00` e não uma célula vazia.
  Zero afirmaria que a pessoa não tem nada a receber, que é uma afirmação
  diferente — e mais forte — do que a verdade.
* **Não há recibo.** Um papel com R$ 0,00 para assinar diria a mesma mentira, em
  documento. `Receipts.receipt` recusa, e o **maço da obra pula essas pessoas**
  em vez de falhar inteiro: o maço é o que vai para a impressora, e quem não tem
  o que assinar não tem folha nele.

O maço pular não contradiz "nunca omitido": a apuração é o relatório, e é lá que
ninguém some. O maço é uma pilha de recibos.

## Alternativas consideradas

**Derivar o regime do vínculo.** Menos um campo. Descartada porque é exatamente
o erro que a especificação nomeia: são eixos independentes, e um terceirizado
tanto pode estar no cálculo quanto fora dele.

**`FORA_DO_CALCULO` lançar erro no cálculo.** Simples, e o tipo ficaria menor.
Descartada porque empurraria para cada chamador a decisão de o que fazer com a
exceção — e o caminho de menor esforço de qualquer chamador é filtrar a pessoa
para fora da lista. O sistema esqueceria a pessoa por conveniência, que é
literalmente o que a especificação proíbe.

**Não congelar o regime.** Ele muda pouco. Descartada pelo motivo de sempre:
"muda pouco" não é "não muda", e o dia em que mudar reescreveria o passado.

## Consequências

**Ganha-se:** a última divergência aberta da seção 11 sobre regra de cálculo
fecha, e a demonstração ganha os três casos — cada uma das três obras tem
alguém em cada regime.

**Uma barreira que nasceu de um erro real deste PR:** o padrão que distribui os
regimes tem comprimento **cinco**, e isso não é arbitrário. As obras são três, e
o primeiro padrão que escrevi tinha comprimento seis — múltiplo de três —, então
cada obra recebia sempre as mesmas posições e a primeira delas ficou **inteira
em `PROPRIO`**. Só apareceu ao medir a demonstração, não nos testes. Hoje um
teste exige que **cada obra** tenha os três regimes.

**Paga-se:** o maço de recibos de uma obra passou a ter menos folhas que
pessoas, e isso agora precisa ser explicado a quem confere. O teste do PDF
afirma a relação certa em vez de um número.

**Fica em aberto:** o **vínculo** (`com_carteira`, `sem_carteira`,
`terceirizado`) continua não existindo. Ele não muda cálculo nenhum — entra na
elegibilidade à cesta básica, que está fora de escopo — mas é o outro eixo da
mesma seção da especificação, e agora é o único dela que falta.

---

## Revisto em 2026-09-17

O regime continua congelado por período. O momento do congelamento mudou: é o
**fechamento**, e não mais a conferência da obra —
[ADR 0014](0014-fechar-e-a-revisao.md).

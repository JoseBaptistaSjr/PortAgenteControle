# ADR 0011 — Adiantamento em parcelas, e o saldo que não se guarda

**Data:** 2026-09-07
**Estado:** aceito
**Decide:** como um adiantamento é cobrado, e onde mora o saldo devedor.

---

## Contexto

`Wages.calculate` recebia `advance: Cents` e o subtraía do bruto. Era um número
por pessoa e por período, congelado na base junto com a diária.

No negócio é outra coisa ([`dominio.md`](../dominio.md) §6, divergência 11.3):
um adiantamento é registrado com **valor cheio** e cobrado em **parcelas**, cada
uma vinculada a um fechamento específico. E há duas frases na especificação que
não são detalhe:

> **A cobrança nunca é automática.** Só entra no desconto a parcela que o
> operador decidiu cobrar naquele período.

> O saldo devedor é **derivado** das parcelas cobradas, **nunca armazenado** —
> saldo guardado é saldo que desencontra.

O modelo antigo não conseguia dizer nenhuma das duas. Um número por período não
sabe de que adiantamento veio, quanto ainda falta, nem distingue *"não devia
nada"* de *"devia e ninguém cobrou este mês"*.

## Decisão

### 1. O adiantamento tem valor cheio; as parcelas têm fechamento

```
Advance           { total }
AdvanceInstalment { advance, período, valor }
```

Uma linha de parcela existe porque **alguém decidiu cobrar** naquele período.
Fechamento sem linha não desconta nada, e isso é um mês normal — não um erro,
não uma lacuna.

### 2. O saldo é derivado, e não existe coluna para ele

```ts
balance = total − (cobrado antes + cobrado agora)
```

Não há campo `saldo` no banco nem no domínio. É a subtração, feita toda vez.

O motivo é o da especificação, e vale repetir porque é fácil de perder: um saldo
guardado é um saldo que **desencontra**. No dia em que alguém corrigir uma
parcela e esquecer de corrigir o saldo, os dois passam a discordar — e não há
como saber qual está mentindo, porque os dois parecem dado bom.

### 3. O domínio recebe as três quantidades, não o saldo

`AdvanceCharge { total, before, now }`. O cálculo desconta `now` e deriva o
saldo; nenhum chamador pode passar um saldo pronto, porque o tipo não tem onde
recebê-lo.

O construtor recusa a soma das parcelas passar do total. Sem isso, o saldo —
sendo derivado — ficaria **negativo** em vez de errado em voz alta, e um número
negativo é fácil de formatar e difícil de notar.

### 4. O saldo viaja junto do número, até a tela

`WageBreakdown.advanceBalance`. Ele não muda o que a pessoa recebe neste
fechamento, e é justamente por isso que precisa aparecer: é o que vai mudar o
das próximas, e quem confere precisa saber que existe **antes** de abrir o
recibo. Na tela ele entra no aviso do valor a receber, ao lado da gratificação
perdida.

**Inclusive para quem está fora do cálculo.** A remuneração não é calculada; a
dívida continua existindo. Sumir com ela ali seria fingir que foi paga.

### 5. O recibo não mudou

Ele continua dizendo o que foi descontado neste período, e não o saldo. O recibo
é o documento do que está sendo pago agora — acrescentar a dívida futura mudaria
o que a pessoa assina, e a especificação não pede isso.

## Alternativas consideradas

**Guardar o saldo e atualizar a cada cobrança.** É o caminho que todo mundo
escreve primeiro, e a especificação o proíbe pelo nome. Descartada: dois números
que deveriam concordar sempre acabam não concordando, e o derivado nunca mente.

**Cobrar automaticamente uma fração fixa por fechamento.** Menos operação
manual. Descartada porque não é o que a empresa faz — e porque transformaria
"ter dívida" em "ter desconto", que são coisas diferentes. O mês em que o
escritório decide não cobrar existe.

**Manter um valor por período, sem o adiantamento por trás.** Era o que estava
lá. Descartada porque não responde *"quanto ainda falta?"*, que é a pergunta que
o escritório faz em voz alta — e responder isso somando colunas de períodos
passados é derivar o saldo por fora, mal.

## Consequências

**Ganha-se:** a última divergência da seção 11 que mudava uma conta fecha. A
demonstração passou a ter os três casos que a regra tem: adiantamento quitado,
adiantamento com parcela cobrada e saldo aberto, e **adiantamento com saldo e
nada cobrado neste fechamento** — que é o caso que prova que a cobrança não é
automática.

**Paga-se:** duas tabelas onde havia uma coluna, e uma consulta que carrega as
parcelas de todos os adiantamentos da pessoa para somar três números. É o preço
de conseguir responder ao escritório sem inventar.

**Fica em aberto:** não há como **registrar** um adiantamento nem **cobrar** uma
parcela pelo sistema — o seed escreve os dois. É a mesma lacuna que o fechamento
tem desde o [ADR 0006](0006-periodo-da-empresa.md), e agora são duas telas
faltando pelo mesmo motivo.

# ADR 0012 — O ciclo do fechamento, e o cadastro de onde a base é copiada

**Data:** 2026-09-07
**Estado:** aceito — revisto em 2026-09-17, ver o fim
**Decide:** como um fechamento nasce, e de onde a conferência copia os valores
que congela.

---

## Contexto

Não havia como **criar** um fechamento. O seed escrevia os dois que existiam, e
`NOT_OPENED` era um estado presente no enum, no domínio, nos testes e nos
rótulos da tela — e **inalcançável**: nenhum período jamais nascia nele.

Ao começar pela criação, apareceu o motivo pelo qual ela não existia: **não há
de onde copiar a base.** A especificação
([`dominio.md`](../dominio.md) §4) diz que a conferência copia *"os valores
vigentes no cadastro de cada funcionário"*, e o `Worker` do código tinha nome,
obra e mais nada. Os valores só existiam já congelados, escritos pelo seed.

Um fechamento novo, portanto, nascia sem base nenhuma — e a apuração recusava
por falta dela. Criar sem resolver isso entregaria um botão que produz um
período quebrado.

Junto veio uma regra da mesma seção que o código não tinha como expressar:

> Se o valor da diária estiver ausente no momento do congelamento, a base
> guarda **ausente**, não zero. O cálculo então **recusa** e diz por quê; nunca
> estima.

## Decisão

### 1. O funcionário passa a ter cadastro de remuneração

`regime`, `dailyWageCents` e `allowanceCents` no `Worker`. São os valores
**vigentes** — e o cálculo nunca os lê. Ele lê a cópia congelada, sempre.

### 2. A conferência congela a base a partir dele

É o que a especificação sempre disse que ela faz, e o que o seed fazia no lugar
dela. A cópia é de quem **ainda não tem** base naquele período, e não de todo
mundo: conferir de novo não pode reescrever o que já foi congelado.

Depois da conferência o cadastro pode mudar à vontade. A quinzena não muda com
ele — que é o motivo inteiro de congelar.

### 3. A diária pode estar ausente, e ausente não é zero

`dailyWage: Cents | undefined`, no cadastro e na cópia.

Zero seria uma **resposta**: esta pessoa ganha nada por dia. Ausente é uma
**pergunta**: o cadastro nunca teve o valor. O cálculo recusa sobre ela e diz
por quê, em vez de estimar — uma quinzena precificada sobre um palpite é um
recibo que alguém assina.

E ausente é o estado **normal** de quem está `FORA_DO_CALCULO`: ninguém ia
calcular a remuneração dessa pessoa, e é por isso que ela não tem diária. Ali o
cálculo não recusa, porque não há o que calcular de qualquer jeito.

### 4. O fechamento nasce `NOT_OPENED`, e é aberto depois

```
criar (datas escolhidas) → NOT_OPENED
                              ↓ abrir
                            OPEN ──── lançamentos
                              ↓ conferência por obra
                            CLOSED
```

O estado deixou de ser inalcançável e passou a significar o que a documentação
dele sempre disse: o fechamento existe e ainda não recebe lançamento. Lançar
num período não aberto é recusado, e a mensagem diz o que fazer.

### 5. Dois fechamentos não podem cobrir o mesmo dia

Não é preferência de organização: é dinheiro. O lançamento é único por pessoa e
por dia — o banco garante isso desde a fase 2 —, então um dia coberto por dois
fechamentos teria lançamento em **um** deles. O outro leria o dia como vazio, e
sob a regra do [ADR 0005](0005-o-dia-vazio-e-presenca.md) um dia útil vazio de
obra conferida é **presença**. A pessoa seria paga duas vezes pelo mesmo dia, e
nada falharia.

A recusa nomeia os fechamentos que conflitam, porque recusa que não diz onde
está o conflito manda o operador procurar.

### 6. As datas são escolhidas, não calculadas

Dois campos de data, e não um seletor de mês. Uma quinzena pode começar em
31/08 e terminar em 11/09 — o período é do operador, não do calendário, e a
tela não pode sugerir o contrário.

## Alternativas consideradas

**Criar o fechamento já aberto.** Um passo a menos. Descartada porque apagaria o
estado que a especificação desenha e que o enum já tinha: existe um momento em
que o fechamento foi planejado e ainda não recebe lançamento, e ele é útil —
criar as datas de setembro em agosto sem abrir a porta para lançar nelas.

**Congelar a base na criação do fechamento, e não na conferência.** Mais simples
de implementar. Descartada por contrariar a especificação e por congelar cedo
demais: entre criar e conferir há dias de operação, e um aumento nesse intervalo
tem de valer.

**Deixar a diária ausente virar zero.** Menos um caso no tipo. Descartada porque
é a diferença entre o sistema dizer *"esta pessoa ganha nada"* e *"eu não sei
quanto esta pessoa ganha"*. A primeira é uma afirmação, e o sistema não a tem.

**Permitir fechamentos sobrepostos e resolver na apuração.** Descartada: não há
como resolver. O dia pertence a um lançamento só, e qualquer regra que
escolhesse um dos períodos estaria inventando.

## Consequências

**Ganha-se:** o ciclo de vida do fechamento existe inteiro no sistema, e
`NOT_OPENED` deixa de ser código morto. A conferência passou a fazer o que a
documentação dela diz — o seed deixou de fazer o trabalho dela por baixo.

**Paga-se:** o seed ficou com uma responsabilidade a menos e o `Worker` com três
campos a mais, e passa a haver dois lugares com diária: o cadastro e a cópia. É
a duplicação que o congelamento **é** — e o teste de integração afirma que a
cópia bate com o cadastro no ato, inclusive quando o valor está ausente.

**Fica em aberto:** não há tela para **editar o cadastro**. Ele é escrito pelo
seed, como os adiantamentos. É a mesma lacuna de operação de sempre, e agora a
lista dela está completa: cadastro, adiantamento e parcela.

---

## Revisto em 2026-09-17

Criar e abrir continuam como estão. **A base passou a ser copiada no
fechamento**, e não na conferência, que deixou de existir: enquanto a quinzena
está aberta o cálculo lê o cadastro como prévia. A diária ausente continua
atravessando como ausente, e o cálculo continua recusando em vez de estimar.
Fechado agora reabre, mantendo a base congelada. Motivo no
[ADR 0014](0014-fechar-e-a-revisao.md).

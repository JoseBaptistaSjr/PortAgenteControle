# ADR 0004 — A falta zera a gratificação do período

**Data:** 2026-09-06
**Estado:** aceito
**Decide:** o que uma falta custa, e o que conta como falta.

---

## Contexto

A gratificação vinha sendo calculada **por dia trabalhado**:
`bonus = bonusPerDay × workedHalfDays`. Uma falta custava a gratificação
daquele dia e mais nada.

A regra do negócio é outra: **uma falta custa a gratificação do período
inteiro.** A gratificação não paga o dia — ela premia ter comparecido à
quinzena toda, e por isso é tudo ou nada.

A diferença não é pequena. Numa quinzena de dez dias com uma falta, a diária de
R$ 137,55 e gratificação de R$ 10,00 por dia:

| | Gratificação |
|---|---|
| Como estava | R$ 90,00 |
| Como deve ser | R$ 0,00 |

O número vai para um recibo que alguém assina.

### O que a correção esbarrou

`Period.daysOf` devolve **todos** os dias do intervalo, e o domínio não tinha
nenhuma noção de dia útil. Numa quinzena de 1 a 15 de agosto, os cinco dias de
sábado e domingo ficavam sem lançamento e eram contados como `ABSENT`.

Enquanto `absentDays` era só um número exibido, isso passou despercebido —
embora já estivesse errado na tela, que mostrava “Faltas: 5” para quem não
faltou nenhum dia. No instante em que a falta passa a custar dinheiro, o
defeito deixa de ser cosmético: **toda gratificação do sistema seria zerada,
sempre.**

Corrigir a gratificação sem modelar o fim de semana produziria a regra certa
aplicada ao fato errado.

## Decisão

### 1. A gratificação é do período, e uma falta a zera inteira

```ts
const bonusForfeited = tally.absentDays > 0;
const bonus = bonusForfeited ? ZERO : Money.scale(...);
```

A diária dos dias trabalhados **continua sendo paga**. A falta custa a
gratificação, não o salário.

### 2. `WEEKEND` entra como quinto status do dia

Sábado e domingo sem lançamento não são falta: nada era esperado neles.

O status vem **antes** de qualquer outro raciocínio sobre ausência, e só se
aplica a dia sem lançamento — **sábado trabalhado continua `WORKED`**. Turno de
sábado é coisa real em obra, e é o lançamento que decide.

Com isso, os quatro jeitos de um dia estar vazio ficam distintos, e só um custa
alguma coisa:

| Status | Por que está vazio | Custa |
|---|---|---|
| `PENDING` | ninguém olhou ainda | nada |
| `WEEKEND` | nada era esperado | nada |
| `SICK_NOTE` | ausência legítima | a gratificação daquele dia |
| `ABSENT` | esperava-se e não houve | **a gratificação do período** |

### 3. O motivo viaja junto com o número

`WageBreakdown.bonusForfeited` diz **por que** a gratificação é zero. Sem ele,
uma base que nunca teve gratificação e um período que a perdeu são
indistinguíveis pelo valor — os dois mostram R$ 0,00, e a tela precisa saber
qual é qual.

No recibo o efeito é o correto sem nenhum código novo: a cláusula de
gratificação já só aparece quando o valor não é zero, então ela simplesmente
não sai. Um recibo não deve mencionar gratificação que não foi ganha.

## Alternativas consideradas

**Manter a gratificação por dia.** É o que estava lá, e tem a seu favor ser
proporcional e fácil de explicar. Descartada porque não é a regra do negócio —
e uma fórmula de folha que é razoável mas não é a que a empresa pratica só
serve para produzir divergência na conferência.

**Zerar só com falta *registrada*, sem modelar o fim de semana.** Não é
possível: não existe lançamento de falta. A falta é inferida da ausência de
lançamento, então distinguir “dia sem lançamento que é falta” de “dia sem
lançamento que é sábado” exige saber que dia da semana é.

**Usar `Date` para o dia da semana.** Recusado pelo motivo já escrito em
`work-date.ts`: `Date` carrega um instante, e um instante pertence a um fuso.
O dia da semana saiu por aritmética (método de Sakamoto), como o resto do
módulo.

## Consequências

**Fica em aberto — e é a consequência mais séria:** não existe **abono**. No
negócio, uma falta pode ser abonada, e o único efeito disso é impedir que ela
zere a gratificação. Sem esse escape, uma falta única custa a gratificação da
quinzena inteira **sem exceção possível**, o que é mais duro do que a empresa
pratica.

Enquanto o abono não existir, este ADR está aplicado pela metade. Ele é o
próximo trabalho da fila, e vira ADR próprio.

**Também em aberto:** meio dia hoje é `WORKED` com meia diária e **não** zera a
gratificação. No negócio ele zera, como a falta. Modelá-lo exige transformá-lo
em status próprio, e a decisão está tomada no papel mas não no código.

**Mudou de valor:** o seed continua determinístico, mas os números que ele
produz mudaram — dois domingos que apareciam como falta agora aparecem como
fim de semana.

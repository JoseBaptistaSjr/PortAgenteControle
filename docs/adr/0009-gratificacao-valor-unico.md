# ADR 0009 — A gratificação é valor único do projeto, e mesmo assim congelada

**Data:** 2026-09-06
**Estado:** aceito — revisto em 2026-09-17, ver o fim
**Decide:** quanto vale a gratificação, quem escolhe esse valor, e o que
acontece com o histórico quando ele mudar.

---

## Contexto

`WageBase.bonusPerDay` era campo por pessoa: cada funcionário podia ter a sua
gratificação, e o seed sorteava valores diferentes — inclusive zero.

No negócio não varia ([`dominio.md`](../dominio.md) §5, divergência 11.2):
**R$ 30,00 por dia trabalhado, igual para todos.** Não varia por pessoa, por
obra nem por função.

O código era mais geral que a regra. Isso não é errado por si — mas é
generalidade que ninguém pediu, e cada campo que existe é um campo que alguém
precisa preencher certo em todo cadastro. Um valor que na verdade é único, com
um lugar para ser diferente, é um convite a ficar diferente por engano.

### A tensão que a decisão precisava resolver

O caminho óbvio é apagar o campo e ler uma constante no cálculo. Mas isso
colide com a doutrina mais forte deste projeto, escrita desde a fase 2: **a base
de remuneração congela quando a obra é conferida**, para que quem recebeu
aumento não veja a quinzena passada mudar de valor, e para que um recibo já
assinado continue somando o que diz.

Uma constante lida ao vivo tem exatamente o defeito oposto: no dia em que ela
mudar de R$ 30,00 para R$ 35,00, **toda quinzena já fechada passa a somar
diferente** — inclusive as impressas e assinadas.

## Decisão

**As duas coisas, e elas não brigam:**

1. **O valor é uma constante do domínio**, `BONUS_PER_DAY`. Ninguém escolhe
   quanto é, então ninguém escolhe errado, e não existe campo de cadastro para
   preencher.
2. **Ele continua sendo congelado por período**, como a diária e o auxílio. A
   constante é a **origem** no momento de congelar; o cálculo lê a **cópia**.

```text
PROJETO         R$ 30,00   constante do domínio
                   |
                   |  copiada quando a obra é conferida
                   v
BASE DO PERÍODO R$ 30,00   congelada, por pessoa e período
                   |
                   v
CÁLCULO         lê a cópia, nunca a constante
```

No dia em que a constante virar R$ 35,00, agosto continua valendo R$ 30,00 e
setembro passa a valer R$ 35,00 — que é o comportamento que a diária já tem, e
pelo mesmo motivo.

### O que isso custa, e por que vale

Fica um campo no banco que ninguém mais escolhe. Parece desperdício, e não é: o
campo não guarda uma *escolha*, guarda um *fato datado* — quanto o projeto
pagava naquele período. É a mesma natureza da diária congelada, e sairia pelo
mesmo motivo que ela sairia, que é nenhum.

### O atestado, afirmado em vez de acidental

A gratificação é paga por **dia inteiro trabalhado**. O atestado paga a diária e
não entra nessa contagem, então perde a gratificação **daquele dia** — e não a
da quinzena, que é o que a falta e a meia diária fazem
([ADR 0008](0008-meio-dia-como-status.md)).

Isso já era verdade, mas por consequência da forma da fórmula, não por regra
escrita. Passou a ter teste próprio: o contraste entre perder um dia de
gratificação e perder a quinzena inteira é a distinção que separa atestado de
falta, e não pode depender de ninguém reparar nela.

## Alternativas consideradas

**Manter o campo por pessoa.** É o que estava lá. Descartada porque o campo
existe para uma variação que o negócio não tem, e um lugar onde algo pode ser
diferente cedo ou tarde fica diferente.

**Constante pura, sem congelar.** Menos um campo e menos uma cópia. Descartada
pelo motivo do Contexto: reescreveria o histórico no dia em que o valor mudasse.
O sistema que serviu de referência tem esse risco e o registrou num comentário —
aqui ele simplesmente não existe.

**Constante pura, com o risco registrado num ADR.** Honesta, e ainda assim uma
escolha de conviver com o defeito. Descartada porque congelar custa um campo que
já existia: o preço de evitar o problema era menor que o preço de documentá-lo.

## Consequências

**Ganha-se:** um campo a menos para preencher errado, e a demonstração ganhou
uma gratificação de verdade — R$ 240,00 num recibo de R$ 1.548,00, em vez de um
valor sorteado que metade das pessoas não tinha.

**Paga-se:** o caso "esta pessoa nunca teve gratificação" sumiu da
demonstração, porque agora todo mundo tem. O `bonusForfeited` continua
existindo e continua sendo necessário — ele distingue "perdeu" de "nunca teve" —
e o teste que cobre essa distinção mora no domínio, onde a base é construída à
mão.

**Fica em aberto:** o que traria o caso de volta é o **regime de remuneração**
(`proprio`, `sem_gratificacao`, `fora_do_calculo`), que a especificação
descreve na seção 2 e o código não tem. Ele não estava listado como divergência,
e passa a estar.

---

## Revisto em 2026-09-17

A gratificação continua valor único e congelada por período. O momento do
congelamento mudou: é o **fechamento**, e não mais a conferência da obra —
[ADR 0014](0014-fechar-e-a-revisao.md).

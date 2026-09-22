# ADR 0026 — O dia se lança por menu e por letra, e não por ciclo

**Data:** 2026-09-21
**Estado:** aceito
**Decide:** como um dia da grade de apuração é lançado — o gesto mais repetido
do sistema.

---

## Contexto

Desde a fase 3, um clique num dia andava um passo num ciclo: presente → falta
→ falta abonada → atestado → meia diária → meia abonada → presente
([ADR 0007](0007-o-abono.md)). Com o uso real vieram os remendos: o clique
direito e o Shift+clique para voltar um passo (#68), o Shift+Enter para quem
usa o teclado (#79), e o primeiro clique especial nos dias de afastamento
([ADR 0020](0020-afastado-ferias-sumido.md)).

O ciclo é rápido para quem o decorou, e opaco para quem não: chegar ao
atestado são três cliques, e nada na tela diz qual é o próximo passo nem o que
ele custa. Uma proposta de nova interface, trazida pelo dono do produto, trocou
o ciclo por um menu com as opções escritas e uma letra para cada uma.

## Decisão

Tomada com o dono do produto em 2026-09-21.

### 1. O clique abre o menu do dia

O menu mostra o que se pode lançar — presente, falta, falta abonada, atestado,
meia diária, meia abonada —, com o símbolo de cada opção desenhado como na
grade, a opção que o dia já é marcada, e **o que a opção destacada custa**
antes de ser escolhida: *"Esta falta zera a gratificação da quinzena inteira.
Abonada, não."*

### 2. Cada opção tem uma letra, que lança direto

`P` presente, `F` falta, `B` falta abonada, `A` atestado, `M` meia diária, `N`
meia abonada. Na grade, a letra lança sem abrir menu nenhum; dentro do menu,
também. As setas andam pela grade, `Enter` abre o menu do dia e `Esc` o fecha.
Só o dia em foco entra na ordem do Tab.

Com o mouse, lançar uma falta passou de um clique para dois. É o preço
aceito: quem lança muito usa o teclado, e ali é uma tecla só, qualquer que
seja o lançamento — no ciclo, eram até cinco.

### 3. O que continua igual

- **Só a exceção se grava.** "Presente" num dia útil apaga o lançamento, porque
  o dia vazio já vale presença ([ADR 0005](0005-o-dia-vazio-e-presenca.md)).
- **No fim de semana há duas opções**, trabalhou e folga — o menu não deixa pôr
  falta num sábado.
- **Num dia de afastamento, férias ou sumiço**, "presente" lança que a pessoa
  veio trabalhar; apagar devolveria o dia ao período.
- **O dia que não aceita lançamento** — que ainda não chegou, fora do vínculo,
  em outra obra, quinzena fechada — recusa o clique e a letra. Continua
  focável e legível, e por isso é desabilitado por `aria-disabled`, e não por
  `disabled`.

### 4. O que sai

O ciclo, o clique direito, o Shift+clique e o Shift+Enter. O menu permite ir
direto a qualquer estado, e voltar um passo deixou de ter sentido.

## Alternativas consideradas

**Manter o clique que anda o ciclo e acrescentar o menu e as letras.** Duas
maneiras de fazer a mesma coisa com o mesmo gesto — o clique — não convivem:
ou ele anda, ou ele abre.

**Menu só no clique direito.** Esconderia o jeito claro atrás do gesto que
ninguém descobre sozinho.

## Consequências

O [ADR 0007](0007-o-abono.md), item 5, e o [ADR 0020](0020-afastado-ferias-sumido.md),
item 2, descreviam o ciclo; os dois ganharam uma seção "Revisto em" que aponta
para cá. É a primeira parte da nova interface da apuração; o roadmap tem as
outras.

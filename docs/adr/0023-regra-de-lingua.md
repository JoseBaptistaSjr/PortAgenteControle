# ADR 0023 — Código em inglês; o que explica o negócio, em português

**Data:** 2026-09-21
**Estado:** aceito
**Decide:** em que língua se escreve cada coisa neste repositório — e corrige
a regra que estava escrita, porque o código não a seguia.

---

## Contexto

O `CLAUDE.md` dizia: código, tipos, nomes de arquivo **e comentários** em
inglês; mensagens ao usuário em português. Uma revisão externa apontou que o
repositório não é assim. Mediu-se, em 2026-09-21, sobre `src` e `test` dos três
workspaces:

| | português | inglês |
|---|---|---|
| comentários | ~810 | ~290 |
| nomes de teste (`it`, `describe`) | ~350 | ~255 |
| identificadores declarados | ~50, quase todos variáveis locais de teste | ~1.900 |

O inglês só é maioria nos comentários de `packages/domain/src`, onde o projeto
começou. Todo o resto — a API, a tela, os testes de cada um — foi escrito em
português, inclusive o que foi escrito depois da regra.

Uma regra que três quartos do código contrariam não é regra: é documentação
mentindo com cara de verdade, que é o que o `CLAUDE.md` §10 existe para
impedir.

## Decisão

### 1. Em inglês: o que o compilador lê

Identificadores, tipos, nomes de arquivo, nomes de rota interna no código.
Isso a medição confirma, e continua.

### 2. Em português: o que explica o negócio

Comentários, nomes de teste, mensagens ao usuário, documentação, commits e PRs.

O motivo é o assunto. O que um comentário daqui explica é quinzena, diária,
abono, gratificação, cesta básica, vínculo com carteira — palavras sem
equivalente exato em inglês, e cuja tradução é onde a regra se perde. Um teste
chamado *"a falta abonada paga a diária inteira a quem é do regime próprio com
carteira"* é a regra do negócio escrita como o dono do produto a disse.

### 3. O que já existe não se reescreve por isto

Os comentários em inglês de `packages/domain` ficam como estão; os nomes de
variável em português dentro de testes também. Traduzir centenas de linhas
para cumprir uma regra de estilo custa um diff que esconde qualquer mudança de
verdade feita junto — o mesmo motivo por que histórico antigo não se reescreve.

Comentário que for reescrito por outro motivo pode mudar de língua junto. Os
nomes de variável em português nos testes são desvio, não precedente: o que for
escrito daqui em diante segue o item 1.

## Alternativas consideradas

**Manter a regra e traduzir tudo para o inglês.** Cerca de oitocentos
comentários, a maior parte sobre regra de negócio brasileira, num repositório
cujo leitor é quem opera obra no Brasil.

**Deixar cada arquivo seguir a língua que já tem.** É não ter regra, e o
próximo arquivo novo não teria de onde tirar a sua.

# ADR 0001 — Stack, fronteiras e onde o domínio mora

**Data:** 2026-09-05
**Estado:** aceito
**Decide:** linguagem, forma do repositório e a fronteira entre regra e
infraestrutura.

---

## Contexto

Controle de presença e apuração de diárias para obras. Repositório público,
desenvolvido por uma pessoa, sem prazo.

Três restrições moldam tudo o que vem abaixo:

1. **Precisa ser demonstrável.** Quem abre o repositório tem de conseguir ver o
   sistema funcionando, não ler a promessa de que funciona.
2. **Precisa caber.** Uma pessoa, sem prazo, é ótimo para qualidade e péssimo
   para escopo: nada obriga a parar de crescer, e projeto que não para de
   crescer não termina.
3. **Não pode conter dado real.** Ver [`dados-ficticios.md`](../dados-ficticios.md).

## Decisão

### 1. TypeScript nos dois lados, monorepo com o domínio isolado

```text
packages/domain/   apuração, cálculo, recibo, datas, dinheiro
apps/api/          Fastify + Prisma + PostgreSQL
apps/web/          Vite + React + TypeScript
```

`packages/domain` **não importa banco, não importa HTTP e não lê arquivo.**
Recebe dados já carregados, devolve resultado. Quem busca e quem grava é a API.

Três consequências que valem o custo do pacote extra:

- o tipo de `Recibo` é **um só**, e os dois lados usam o mesmo — contrato de
  API sem gerador de tipos no meio;
- a fórmula da remuneração é testável **sem subir banco**, o que a torna barata
  de testar e por isso de fato testada;
- trocar Prisma, Postgres ou React não toca em regra nenhuma.

A regra de negócio aqui é o que o projeto tem de interessante. Deixá-la
espalhada entre rota HTTP e componente de tela seria enterrar justamente o
argumento.

### 2. A fronteira é verificada, não combinada

Convenção que depende de lembrar dura até a terceira semana. Então:

- regra de lint proíbe `packages/domain` importar qualquer coisa de `apps/`,
  do Prisma ou de módulo de sistema de arquivos;
- os testes do domínio rodam **sem** `docker compose` no ar. Se precisarem de
  banco, a fronteira já vazou.

### 3. Escopo: uma fatia vertical completa

**Apuração diária → cálculo de remuneração → recibo em PDF.** Cadastro entra só
o suficiente para alimentar essa fatia.

O risco deste projeto nunca foi técnico, foi de ambição. Full-stack de sistema
inteiro inacabado vale menos que full-stack de uma fatia terminada — e mostra
exatamente as mesmas camadas. A tabela "fora de escopo" do
[roadmap](../roadmap.md) existe para ser obedecida, não consultada.

### 4. `docker compose up` sobe tudo, com o banco semeado

Um comando, sem passo manual. Quem abre o repositório precisa **ver o sistema
cheio**, com uma quinzena fechada e outra em aberto, sem cadastrar nada.

Isso é requisito de arquitetura, não conveniência: um projeto que exige dez
minutos de configuração antes de mostrar qualquer coisa não é avaliado.

### 5. Dinheiro em inteiro de centavos

Nunca `number` com casa decimal. `0.1 + 0.2` não fecha, e aqui as somas
precisam fechar exatamente: o saldo de um adiantamento quitado tem de ser zero,
não `0.0000000001`. O tipo entra no domínio e a conversão para texto acontece
só na borda.

## Alternativas consideradas

**Só front, sem backend** — domínio e persistência no browser, publicado como
página estática. Vantagem real, e não pequena: quem avalia clica num link e usa,
sem instalar nada. Descartada porque esconde justamente o que a maioria das
vagas procura — dado em repouso, migração de schema, concorrência — e porque o
domínio é naturalmente de servidor: escritório com várias pessoas, período que
fecha, histórico que ninguém apaga. Resolver isso no browser seria contornar a
parte difícil, e quem lê percebe.

**API em Python (FastAPI).** Menor risco técnico. Descartada porque o domínio
ficaria num lado só, os tipos do front precisariam ser gerados do OpenAPI, e
seriam dois ecossistemas para manter. A stack a demonstrar aqui é TypeScript.

**Pasta única, sem monorepo.** Mais simples de começar. Descartada porque a
fronteira do item 1 deixaria de ser verificável: sem pacote separado, nada
impede a regra de importar o banco, e a separação vira boa intenção.

## Consequências

**Ganha-se:** regra testável em milissegundos; contrato de API sem duplicação;
liberdade para trocar infraestrutura; um repositório que abre e funciona.

**Paga-se:** monorepo tem configuração inicial maior que uma pasta só. É custo
de uma vez, e a fronteira do item 2 é o que ele compra.

**Fica em aberto:** autenticação. A fatia vertical não precisa dela, e inventar
login antes de ter o que proteger é a forma mais comum de um projeto assim não
terminar. Entra na fase 5, se entrar — e vira ADR próprio.

# Roadmap

Cinco fases, e o que vier depois delas. Cada fase termina em algo que
**funciona e é demonstrável** — não em camada pronta esperando a próxima.

Não há prazo. Este projeto não tem cliente esperando, e a pressa é justamente o
que faria ele terminar pela metade.

---

## Fase 0 — Fundação

Documentação e decisões, antes de qualquer linha de código.

- [x] `README.md`, `CLAUDE.md`, este roadmap
- [x] [ADR 0001](adr/0001-stack-e-fronteiras.md) — stack, fronteiras, escopo
- [x] [Política de dados](dados-ficticios.md) e `pre-commit`
- [x] Fluxo de trabalho: git, "pronto" por PR, uma casa por fato
      (`CLAUDE.md` seções 9 a 11), `CHANGELOG.md` e
      [`retrabalhos.md`](retrabalhos.md)
- [x] `git init`, primeiro commit, repositório remoto

**Pronto quando:** alguém que abre o repositório entende o que é, por que as
decisões foram tomadas e o que ainda não existe.

---

## Fase 1 — O domínio, puro

Especificação completa em [`dominio.md`](dominio.md) — as regras estão lá, esta
fase as traduz em código.

`packages/domain`, sem banco, sem HTTP, sem arquivo. É o coração do projeto, e
cabe em pouca coisa — o que faz este domínio interessante é a densidade das
regras, não o tamanho.

- [x] tipos: obra, funcionário, período, lançamento, base de remuneração
- [x] dinheiro em inteiro de centavos, com conversão só na borda
- [x] datas sem fuso, um relógio só, injetável no teste
- [x] **apuração diária** — a regra do dia sem lançamento, que depende de o
      período estar aberto
- [x] **cálculo** — diária × dias apurados, gratificação, auxílio, desconto de
      adiantamento
- [x] **recibo** — a redação, incluindo valor por extenso e as cláusulas
      opcionais

**Pronto quando:** `npm test` roda em segundos, sem Docker, e cobre as regras
que se contradizem. Nenhuma tela ainda.

> Fase mais barata e mais valiosa do projeto. É onde mora o argumento de que
> isto não é CRUD.

---

## Fase 2 — Persistência e API

- [x] schema Prisma e primeira migração
- [x] **seed determinístico** — três obras, ~20 funcionários fictícios, uma
      quinzena fechada e outra em aberto
- [x] Fastify expondo a fatia vertical
- [x] `docker compose up` sobe API + banco semeado

**Pronto quando:** `docker compose up` num clone limpo entrega uma API
respondendo com dados, sem passo manual.

---

## Fase 3 — A web

Vite + React + TypeScript, consumindo o domínio compartilhado.

- [x] painel de obras
- [x] apuração da obra — lançar e conferir na mesma tela
- [x] fechamento do período
- [x] resultado do cálculo

**Pronto quando:** dá para apurar uma quinzena inteira pela tela, sem tocar na
API na mão.

> **Lançar e conferir moram na mesma tela, desde o começo.** Separá-las em
> telas diferentes obriga a conferir antes de poder lançar, que é a ordem
> errada: quem apura ainda não tem o que conferir.

---

## Fase 4 — O recibo

- [x] geração do PDF
- [x] valor por extenso em português — módulo pequeno, muito teste
- [x] um PDF por obra, recibos em sequência

**Pronto quando:** o recibo sai pronto para assinar e bate com o cálculo.

> **Num recibo, o valor por extenso é o que prevalece juridicamente.** Quando
> ele é digitado à mão ao lado do número, cedo ou tarde os dois discordam — e é
> o número que está certo enquanto o extenso é o que vale. Derivar o extenso do
> número elimina a classe inteira de erro por construção, e é o melhor exemplo
> de automação que este domínio oferece.

---

## Fase 5 — Vitrine ← *estamos aqui*

- [x] README com captura de tela, tirada do seed
- [ ] gravação curta — adiada por escolha, para o fim de tudo: gravar agora é
      gravar uma tela que ainda vai mudar. As três capturas cobrem as três
      telas enquanto isso
- [ ] instância publicada, se houver hospedagem gratuita que preste
- [x] autenticação — decidida: **não entra**, e o porquê está no
      [ADR 0003](adr/0003-sem-autenticacao.md)

> **CI saiu desta fase e já existe.** A seção 9 do `CLAUDE.md` manda esperar o
> CI em todo PR e a seção 10 manda tirar dele todo número que muda: as duas
> valem desde o primeiro PR, não a partir da última fase. Deixá-lo para o fim
> era escrever um fluxo que não rodava. Os jobs entraram conforme houve o que
> rodar; o que o CI cobre hoje se lê em
> [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), que é a casa única
> desse fato — repeti-lo aqui seria uma segunda cópia para desencontrar.

---

## Depois das cinco fases

As fases descrevem como este projeto foi **construído** — cada uma existia para
terminar numa fatia demonstrável, e a última termina na vitrine. O que vier
depois não ganha fase nova: numerar uma fase 6 seria fingir que o projeto ainda
está sendo montado por camadas, quando ele passa a mudar por outro motivo — uma
regra de negócio que faltava, um erro que apareceu no uso, uma decisão revista.

**Onde cada coisa se registra continua igual**, e é a seção 10 do
[`CLAUDE.md`](../CLAUDE.md) que manda: o que mudou no sistema vai para o
[`CHANGELOG.md`](../CHANGELOG.md), pelo critério que o próprio arquivo define e
que não depende mais de fase; a decisão vai para [`adr/`](adr/); o que deu
errado vai para [`retrabalhos.md`](retrabalhos.md); e o que está em andamento
vira item com checkbox aqui embaixo.

O que falta da fase 5 continua marcado na fase 5, e não se repete aqui.

**Em aberto agora:**

- [ ] **o domingo.** A apuração não conhece dia não útil: como o seed não lança
      em domingo e o período está aberto, todo domingo já passado é lido como
      falta. Não é defeito de código — é uma regra que ninguém decidiu. Ou o
      domínio passa a saber o que é domingo, ou o seed lança neles, ou fica
      como está e vira decisão escrita. Qualquer das três serve; não ter
      percebido, não.

A candidata que a tabela abaixo deixa em pé — **elegibilidade à cesta básica** —
entra aqui se for feita, não como fase.

---

## Fora de escopo

Cortado por decisão, não por esquecimento. Cada item é plausível no produto e
foi deixado de fora porque custa caro e não mostra nada que a fatia vertical já
não mostre.

| Fora | Por quê |
|---|---|
| Encargos, tributos, folha oficial, rescisão | Fronteira do produto: o número é insumo bruto, não documento legal |
| Salário-família | Idem — cabe guardar a marcação, nunca o valor |
| Importação e conferência de planilha | Muito código, domínio pouco interessante |
| Cadastro canônico e resolução de apelidos | Serve para conciliar dado sujo acumulado; aqui o dado nasce limpo |
| Alocações, movimentações, checkpoints | Superfície acumulada, sem regra nova |
| Fechamento mensal e cesta básica | Relatórios adicionais; a fatia vertical já mostra as camadas |
| Backup e restauração | Faz sentido em produção, não em vitrine |
| App mobile, notificações, integração contábil | Nunca estiveram no escopo |

Se sobrar fôlego depois da fase 5, **elegibilidade à cesta básica** é a
candidata mais interessante da lista: é regra de negócio de verdade, curta, e
depende da apuração — encaixa sem esticar o escopo.

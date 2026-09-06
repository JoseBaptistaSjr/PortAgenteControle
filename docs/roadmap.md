# Roadmap

Cinco fases. Cada uma termina em algo que **funciona e é demonstrável** — não em
camada pronta esperando a próxima.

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

`packages/domain`, sem banco, sem HTTP, sem arquivo. É o coração do projeto, e
cabe em pouca coisa — o que faz este domínio interessante é a densidade das
regras, não o tamanho.

- tipos: obra, funcionário, período, lançamento, base de remuneração
- dinheiro em inteiro de centavos, com conversão só na borda
- datas sem fuso, um relógio só, injetável no teste
- **apuração diária** — a regra do dia sem lançamento, que depende de o período
  estar aberto
- **cálculo** — diária × dias apurados, gratificação, auxílio, desconto de
  adiantamento
- **recibo** — a redação, incluindo valor por extenso e as cláusulas opcionais

**Pronto quando:** `npm test` roda em segundos, sem Docker, e cobre as regras
que se contradizem. Nenhuma tela ainda.

> Fase mais barata e mais valiosa do projeto. É onde mora o argumento de que
> isto não é CRUD.

---

## Fase 2 — Persistência e API

- schema Prisma e primeira migração
- **seed determinístico** — três obras, ~20 funcionários fictícios, uma
  quinzena fechada e outra em aberto
- Fastify expondo a fatia vertical
- `docker compose up` sobe API + banco semeado

**Pronto quando:** `docker compose up` num clone limpo entrega uma API
respondendo com dados, sem passo manual.

---

## Fase 3 — A web

Vite + React + TypeScript, consumindo o domínio compartilhado.

- painel de obras
- apuração da obra — lançar e conferir na mesma tela
- fechamento do período
- resultado do cálculo

**Pronto quando:** dá para apurar uma quinzena inteira pela tela, sem tocar na
API na mão.

> **Lançar e conferir moram na mesma tela, desde o começo.** Separá-las em
> telas diferentes obriga a conferir antes de poder lançar, que é a ordem
> errada: quem apura ainda não tem o que conferir.

---

## Fase 4 — O recibo

- geração do PDF
- valor por extenso em português — módulo pequeno, muito teste
- um PDF por obra, recibos em sequência

**Pronto quando:** o recibo sai pronto para assinar e bate com o cálculo.

> **Num recibo, o valor por extenso é o que prevalece juridicamente.** Quando
> ele é digitado à mão ao lado do número, cedo ou tarde os dois discordam — e é
> o número que está certo enquanto o extenso é o que vale. Derivar o extenso do
> número elimina a classe inteira de erro por construção, e é o melhor exemplo
> de automação que este domínio oferece.

---

## Fase 5 — Vitrine ← *estamos aqui*

- [x] README com captura de tela, tirada do seed
- [ ] gravação curta — falta ferramenta de captura de vídeo na máquina; as três
      capturas cobrem as três telas enquanto isso
- [ ] instância publicada, se houver hospedagem gratuita que preste
- [x] autenticação — decidida: **não entra**, e o porquê está no
      [ADR 0003](adr/0003-sem-autenticacao.md)

> **CI saiu desta fase e já existe.** A seção 9 do `CLAUDE.md` manda esperar o
> CI em todo PR e a seção 10 manda tirar dele todo número que muda: as duas
> valem desde o primeiro PR, não a partir da última fase. Deixá-lo para o fim
> era escrever um fluxo que não rodava. Hoje o workflow verifica a barreira da
> política de dados; teste de domínio e lint entram nele conforme existirem.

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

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

**A lista sai de [`dominio.md`](dominio.md).** A especificação do domínio tem
uma seção 11 que compara, regra a regra, o que o negócio faz com o que o código
faz. Os itens abaixo saem dela, e o **porquê** de cada um mora lá — aqui fica só
o estado e a ordem.

**Já resolvido:**

- [x] **o dia útil sem lançamento** era lido como falta, e a especificação diz
      presença. O padrão inverteu, a falta virou lançamento e a **conferência
      da obra** entrou como o ato que autoriza o padrão —
      [ADR 0005](adr/0005-o-dia-vazio-e-presenca.md).
- [x] **o domingo** — a apuração não conhecia dia não útil, e todo fim de
      semana passado era lido como falta —
      [ADR 0004](adr/0004-a-falta-zera-a-gratificacao.md).
- [x] **o período é da empresa, a conferência é por obra** — divergência 11.5.
      Duas obras do mesmo fechamento em estados opostos deixaram de ser
      impossíveis de representar —
      [ADR 0006](adr/0006-periodo-da-empresa.md).
- [x] **o abono** — divergência 11.1. Uma falta abonada deixa de zerar a
      gratificação, e **não faz mais nada**: o limite está afirmado por teste —
      [ADR 0007](adr/0007-o-abono.md).
- [x] **meio dia como status** — divergência 11.4. Deixou de ser "um dia
      trabalhado menor": paga metade, não gera gratificação e zera a do
      período, como a falta — e pode ser abonado
      ([ADR 0008](adr/0008-meio-dia-como-status.md)).
- [x] **a gratificação é valor único do projeto** — divergência 11.2. R$ 30,00
      para todos, numa constante que ninguém preenche, e **mesmo assim
      congelada por período**: a constante é a origem no ato de congelar, e o
      cálculo lê a cópia ([ADR 0009](adr/0009-gratificacao-valor-unico.md)).
- [x] **editar o cadastro pela tela** — regime, diária e auxílio vigentes, com
      a tela dizendo em voz alta que mexer neles não move quinzena já
      conferida. Com isto **tudo o que a especificação descreve é alcançável
      pela tela**.
- [x] **registrar adiantamento e cobrar parcela pela tela** — a regra do
      [ADR 0011](adr/0011-adiantamento-em-parcelas.md) passou a ser
      alcançável, inclusive o "não cobrar", que é o gesto que prova que dever e
      ser descontado são coisas diferentes.
- [x] **criar e abrir um fechamento pela tela** — e, junto, o **cadastro de
      remuneração** de onde a conferência copia a base, que não existia. A
      diária passou a poder estar ausente, e ausente não é zero: o cálculo
      recusa em vez de estimar. `NOT_OPENED` deixou de ser estado morto
      ([ADR 0012](adr/0012-o-ciclo-do-fechamento.md)).
- [x] **adiantamento em parcelas** — divergência 11.3. Valor cheio, parcelas
      cobradas num fechamento escolhido, e o saldo **derivado** — sem coluna em
      lugar nenhum ([ADR 0011](adr/0011-adiantamento-em-parcelas.md)).
- [x] **o regime de remuneração** — divergência 11.7. Os três regimes existem,
      congelados como a diária e independentes do vínculo. `fora_do_calculo`
      trouxe junto a regra em letras miúdas: a pessoa aparece **marcada**, a
      tela não mostra `R$ 0,00`, e não há recibo
      ([ADR 0010](adr/0010-regime-de-remuneracao.md)).

**Em aberto, na ordem em que compensa atacar.** Nenhuma muda uma conta, e
nenhuma é operação: a seção 11 não tem mais divergência de regra, e não há mais
nada que só o seed saiba fazer.

- [ ] **abonar a coluna inteira de uma vez** — gesto de tela em cima da marca
      que já existe. Feriado vale para todo mundo no mesmo dia, e hoje o abono
      é lançado pessoa por pessoa. O modelo não muda.
      **Pronto quando:** der para abonar o dia de uma obra inteira num gesto, e
      desfazer do mesmo jeito.

- [ ] **o vínculo** — divergência 11.8. `com_carteira`, `sem_carteira` e
      `terceirizado`, o outro eixo da seção 2 da especificação. Não muda
      cálculo nenhum: entra na elegibilidade à cesta básica, que está fora de
      escopo. Fica registrado para não parecer esquecimento.

A candidata que a tabela abaixo deixa em pé — **elegibilidade à cesta básica** —
entra aqui se for feita, não como fase. Note que ela traz uma regra que o
`dominio.md` registra e o código nunca teve: admissão depois do dia 10 do mês
desclassifica.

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

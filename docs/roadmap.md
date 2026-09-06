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
faz. Os itens abaixo são o que aquela seção deixou em aberto, na ordem em que
compensa atacá-los — o **porquê** de cada um mora lá, e não se repete aqui.

**Em aberto agora:**

- [x] **o dia útil sem lançamento.** Era lido como falta; a especificação diz
      presença. Deixou de ser questão de gosto quando a falta passou a custar a
      gratificação do período inteiro: nenhum recibo do sistema mostrava
      gratificação, para pessoa nenhuma. O padrão inverteu, a falta virou
      lançamento, e a **conferência da obra** entrou como o ato que autoriza o
      padrão — [ADR 0005](adr/0005-o-dia-vazio-e-presenca.md).

- [x] **o domingo.** Estava assim: a apuração não conhecia dia não útil, e todo
      domingo já passado era lido como falta. Deixou de ser questão de gosto no
      momento em que a falta passou a custar dinheiro — teria zerado toda
      gratificação do sistema. O domínio passou a saber o que é fim de semana:
      [ADR 0004](adr/0004-a-falta-zera-a-gratificacao.md).

- [x] **o abono** — divergência 11.1. Uma falta pode ser marcada como abonada
      e deixa de zerar a gratificação, e **não faz mais nada** — o limite está
      afirmado por teste, não só escrito. O ADR 0004 deixou de estar aplicado
      pela metade — [ADR 0007](adr/0007-o-abono.md).

- [ ] **abonar a coluna inteira de uma vez** — sobrou do abono. Feriado vale
      para todo mundo no mesmo dia, e hoje a marca é lançada pessoa por
      pessoa. O modelo não precisa mudar: é gesto de tela em cima da marca que
      já existe.
      **Pronto quando:** der para abonar o dia de uma obra inteira num gesto,
      e desfazer do mesmo jeito.

- [ ] **meio dia como status** — divergência 11.4, e agora a única da seção 11
      com código pendente. Hoje é `WORKED` com meia diária e não zera a
      gratificação; no negócio zera, como a falta. **O abono já existe**, então
      a dependência que segurava este item saiu do caminho — e a marca está no
      lugar certo para o meio dia também poder ser abonado.

- [ ] **a gratificação é valor único ou campo por pessoa?** — divergência 11.2.
      O código tem `bonusPerDay` congelado por pessoa; o negócio tem 30,00 por
      dia trabalhado, igual para todos. O código é mais geral que a regra, o
      que não está errado, mas é generalidade que ninguém pediu — e que alguém
      precisa preencher certo em todo cadastro.
      **Pronto quando:** a escolha estiver num ADR. Qualquer das duas serve;
      manter a dúvida, não.

- [ ] **adiantamento em parcelas** — divergência 11.3. `calculate` recebe um
      valor; o negócio tem parcelas, cada uma cobrada num fechamento escolhido,
      e saldo devedor **derivado** delas. Saldo guardado é saldo que
      desencontra.

- [x] **o período é da empresa, a conferência é por obra** — divergência 11.5.
      `Period` perdeu `siteId`, o fechamento passou a ter datas únicas para
      todas as obras, e a conferência ganhou tabela própria de (fechamento,
      obra). Duas obras do mesmo fechamento em estados opostos deixaram de ser
      impossíveis de representar, e passaram a ser o que a demonstração mostra
      — [ADR 0006](adr/0006-periodo-da-empresa.md).

- [ ] **criar um fechamento pela tela** — sobrou da 11.5. A especificação diz
      que o operador escolhe as datas, e um fechamento pode atravessar o mês
      (31/08 a 11/09). Hoje só o seed escreve período, e `NOT_OPENED` continua
      sendo um estado que nada alcança.
      **Pronto quando:** der para criar um fechamento com datas escolhidas, e
      o estado `NOT_OPENED` deixar de ser inalcançável.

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

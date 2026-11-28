# Roadmap

Cinco fases, e o que vier depois delas. Cada fase termina em algo que
**funciona e é demonstrável** — não em camada pronta esperando a próxima.

Não há prazo. A pressa é justamente o que faria ele terminar pela metade — e,
desde que ele passou a ser usado de verdade
([ADR 0013](adr/0013-uso-real.md)), o que faria dado real entrar antes da
barreira.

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

**A lista sai de [`dominio.md`](dominio.md)** e, desde o
[ADR 0013](adr/0013-uso-real.md), do que o sistema original faz. A
especificação tem uma seção 11 que compara, regra a regra, o que o negócio faz
com o que o código faz; o **porquê** de cada item mora lá ou no ADR — aqui fica
só o estado e a ordem.

**Já resolvido:**

- [x] **fechar é a revisão** — a conferência por obra travava o que acontece no
      meio da quinzena, e saiu. Dia útil vazio é presença desde o primeiro dia,
      como prévia; a base congela no fechamento, que só acontece a partir do
      último dia; fechado reabre para correção mantendo a diária da época; e o
      recibo de quinzena aberta sai marcado como prévia —
      [ADR 0014](adr/0014-fechar-e-a-revisao.md).
- [x] **o dia útil sem lançamento** era lido como falta, e a especificação diz
      presença. O padrão inverteu, a falta virou lançamento e a **conferência
      da obra** entrou como o ato que autoriza o padrão —
      [ADR 0005](adr/0005-o-dia-vazio-e-presenca.md). A conferência saiu depois,
      no ADR 0014.
- [x] **o domingo** — a apuração não conhecia dia não útil, e todo fim de
      semana passado era lido como falta —
      [ADR 0004](adr/0004-a-falta-zera-a-gratificacao.md).
- [x] **o período é da empresa, a conferência é por obra** — divergência 11.5.
      Duas obras do mesmo fechamento em estados opostos deixaram de ser
      impossíveis de representar —
      [ADR 0006](adr/0006-periodo-da-empresa.md). A conferência por obra saiu
      depois, no ADR 0014; o período continua da empresa.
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
      fechada. Com isto, tudo o que a especificação descreve **sobre o
      fechamento** é alcançável pela tela. Criar obra e funcionário, e admitir
      e desligar, não são — e só apareceram quando o uso real obrigou a
      começar de um banco vazio ([ADR 0013](adr/0013-uso-real.md)).
- [x] **registrar adiantamento e cobrar parcela pela tela** — a regra do
      [ADR 0011](adr/0011-adiantamento-em-parcelas.md) passou a ser
      alcançável, inclusive o "não cobrar", que é o gesto que prova que dever e
      ser descontado são coisas diferentes.
- [x] **criar e abrir um fechamento pela tela** — e, junto, o **cadastro de
      remuneração** de onde o fechamento copia a base, que não existia. A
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

**Este sistema substitui o original.** O escopo passou a ser o do sistema de
onde a especificação saiu, sem importar os dados dele —
[ADR 0013](adr/0013-uso-real.md), que diz o que entra, o que continua fora e
por quê. A fila abaixo é a casa do estado; o motivo de cada item mora no ADR ou
no [`dominio.md`](dominio.md).

Uma funcionalidade por vez, e cada uma entra **terminada**: domínio, API, tela
e teste.

### Antes da troca

**Nenhum dado real entra antes destes quatro**, e a ordem é a do ADR 0013,
item 6.

- [x] **configuração da instância real** — separada da demonstração: aplica
      migração e nunca semeia, não fixa o "hoje", senha num `.env` fora do
      repositório, Postgres sem porta publicada e a aplicação escutando só em
      `127.0.0.1`.
      **Pronto quando:** subir e descer a instância real não apaga nada, e um
      teste afirma que a configuração dela não autoriza o seed a apagar.

- [x] **cadastro de obra** — nome, local, tipo de folha (semanal, diária ou
      sem folha) e controle de frequência, pela tela; desativar e reativar. O
      nome não se repete. Obra com funcionário cadastrado não se desativa: o
      dia vazio vale presença, e ela continuaria correndo numa obra fora do
      painel.

- [x] **cadastro de funcionário** — nome, função, vínculo (divergência 11.8)
      e observações, pela tela, junto dos valores de remuneração. O nome não se
      repete na obra, e obra inativa não recebe gente. Um banco vazio, depois
      da migração, chega a uma quinzena fechada sem tocar em SQL — afirmado por
      teste de integração e conferido num banco novo.

> **O item "cadastro completo" foi dividido em dois, e perdeu duas partes.**
> Desativar, reativar e mover funcionário foram para admissão e desligamento:
> sem data, desativar no meio da quinzena some com os dias já trabalhados, e
> mover leva a quinzena inteira para a outra obra. E o **rodapé** da obra foi
> para as folhas de ponto, que são o único lugar onde ele aparece. Decidido com
> o dono do produto em 2026-09-17.

- [x] **admissão, saída e readmissão** — divergência 11.9. O vínculo virou
      histórico com datas, a admissão é obrigatória, dia fora do vínculo não
      paga, e só a saída no meio da quinzena custa a gratificação. Mudança de
      data não move quinzena fechada nem deixa lançamento solto
      ([ADR 0015](adr/0015-vinculo-com-datas.md)). Desativar e reativar da
      especificação são a saída e a readmissão. O início e a saída aparecem na
      grade e no quadro de atenção do relatório de fechamento.

- [x] **troca de obra com data** — o trecho do vínculo ganhou obra, e a coluna
      de obra do funcionário saiu. Transferir não é sair: sem dia no meio, sem
      custo na gratificação. Cada obra lança os dias em que a pessoa estava
      nela, e a quinzena é paga uma vez só, na obra onde terminou
      ([ADR 0016](adr/0016-troca-de-obra.md)).

- [x] **backup e restauração** — `scripts/backup.sh` grava fora do
      repositório e confere que o arquivo se lê; `scripts/restore.sh` substitui
      o banco numa transação só, e num banco com dados exige autorização e
      guarda o estado atual antes. `scripts/test-backup.sh` apaga o volume,
      restaura e compara os dados tabela por tabela, no CI a cada PR.

**Os quatro itens estão feitos: a instância real pode receber dado real.** O
backup não é agendado pelo sistema — uma linha de `crontab` na máquina da
instância, em [`operacao.md`](operacao.md) —, e uma cópia fora da máquina continua sendo
responsabilidade de quem opera.

**Autenticação não está nesta lista, e tem gatilho escrito:** vira
pré-requisito no dia em que a instância for aberta para outro aparelho ou uma
segunda pessoa passar a usar (ADR 0013, item 5).

**A troca acontece no início de um fechamento**, nunca no meio.

### A rotina do escritório

O que o original produz toda semana ou toda quinzena. Sem isto a troca é
possível, mas obriga a manter o original aberto ao lado.

- [x] **preenchimento em lote de diária e admissão** — a obra inteira se
      preenche na tabela do cadastro e se salva num botão, que diz quantas
      linhas vai gravar e manda **só as alteradas**. Linha recusada para a
      fila e a mensagem diz de quem ela é; as anteriores ficam gravadas.

- [x] **folhas de ponto** — `dominio.md` §8: semanal para obra de folha
      semanal, diária para obra de folha diária, de uma obra, de todas as
      ativas do tipo e a semana diária inteira. Entra quem estava na obra em
      algum dia da folha — quem chegou no meio da semana, e não quem foi
      transferido ou saiu antes. O **rodapé** da obra entrou junto.

- [x] **dados da empresa no recibo** — nome, cidade e logo, cadastrados pela
      tela e guardados no banco da instância: fora do Git, e dentro do backup.
      O nome abre o texto do recibo, a cidade é a praça que o fecha ao lado da
      data, e o logo é opcional. Sem o cadastro, não há recibo a emitir. A
      demonstração traz uma empresa inventada, com um logo **desenhado por
      código** — arquivo de imagem versionado seria arquivo de dados.

- [x] **observação de período** — texto livre por funcionário e fechamento
      (`dominio.md` §9), como coluna editável na apuração. Grava ao sair do
      campo, e só quando mudou; texto vazio apaga o recado em vez de guardar um
      em branco. Sai no relatório de fechamento, na linha da pessoa.

- [x] **relatório de fechamento** — faltas, atestados e observações por obra,
      com resumo e quadro de atenção. Sai em PDF de qualquer fechamento, aberto
      ou fechado, e o quadro de atenção é **derivado dos fatos** — gratificação
      perdida, entrada ou saída no meio, troca de obra, falta de diária, fora do
      cálculo, adiantamento em aberto —, nunca de uma marcação à mão. A
      observação do período sai inteira, na linha da pessoa.

- [x] **relatório de remuneração impresso** — a fórmula do §5, por
      funcionário, em PDF: de uma obra ou da empresa inteira, com o total de
      cada obra e o da empresa. Cada valor sai da mesma conta da tela e do
      recibo, e o teste compara os dois campo a campo. Quem ficou fora do
      cálculo, quem está sem diária e quem é pago em outra obra aparecem pelo
      nome, separados; gratificação zerada diz se foi perdida ou se o regime
      não a tem. Quinzena aberta sai marcada como prévia.

- [x] **cesta básica** — `dominio.md` §7, divergência 11.6. Por mês do
      calendário, em PDF, da empresa ou de uma obra: quem recebe, e quem não
      recebe com todos os motivos e os dias de cada um. Admissão ou readmissão
      depois do dia 10 e saída antes do fim do mês tiram a cesta; a meia
      diária passa a tirar, como a falta, e o abono passa a poupar — as duas
      com o dono do produto ([ADR 0017](adr/0017-cesta-basica.md)).

- [x] **fechamento mensal** — `dominio.md` §8, agrega as quinzenas no mês
      do calendário — o mesmo mês da cesta, escolhido com o dono do produto
      ([ADR 0017](adr/0017-cesta-basica.md)). Em PDF, da empresa ou de uma
      obra: diárias, faltas, abonos, atestados e meias diárias do mês, as
      observações das quinzenas e a cesta de cada pessoa. Bate com a soma dos
      fechamentos dia a dia, dentro do mês; quando as quinzenas cabem nele,
      com a soma dos relatórios de fechamento, e o teste verifica isso.

- [x] **arquivar fechamento** — o estado que o original tem depois de
      fechado, aqui como marca e não como status: o arquivado sai da lista das
      obras, fica numa lista de arquivados de onde abre em qualquer obra, e
      continua fechado em tudo. Arquivado não reabre — desarquiva antes
      ([ADR 0018](adr/0018-arquivar-fechamento.md)).

### Apoio

- [x] **abonar a coluna inteira de uma vez** — o feriado de uma obra num
      gesto, na linha "Feriado" da grade, e desfeito do mesmo jeito. O modelo
      mudou, ao contrário do que este item previa: o lançamento guarda o que o
      gesto fez com ele, porque sem isso desfazer transformava uma falta de
      verdade em dia pago ([ADR 0007](adr/0007-o-abono.md), revisto).

- [x] **histórico de alterações** — o que mudou e quando, consultável pela
      tela, do mais recente para o mais antigo. Quem grava é o servidor, e
      rota de escrita sem rótulo impede o servidor de subir; um teste confere
      rotas e rótulos um a um. Sem "quem": a instância é de uma pessoa, sem
      login ([ADR 0019](adr/0019-historico-de-alteracoes.md)).

- [x] **lembretes e calendário** na tela inicial — só o que foi anotado à mão;
      o calendário não repete dado que o sistema já mostra em outra tela
      (`dominio.md` §9). Vários por dia, concluir não apaga, e apagar é para o
      que foi anotado errado.

- [x] **apelidos de obra e funcionário** — achar pelo nome como ele é falado
      (`dominio.md` §2). A busca no alto de toda tela acha obra e pessoa pelo
      nome ou pelo apelido, sem acento e sem caixa, e abre o cadastro; dois
      cadastros não podem ter o mesmo apelido, nem um apelido pode ser o nome
      de outro.

- [x] **alocações, movimentações temporárias e checkpoints de encarregado** —
      a alocação principal é o vínculo com datas, que já existia; a
      **movimentação temporária** entrou como registro, com a tela de onde a
      pessoa esteve; e os **checkpoints de encarregado**, no cadastro da obra,
      sem a situação "usado no fechamento", que era da conferência por obra
      (`dominio.md` §2). Nada disso muda a obra do cadastro, a grade ou o
      pagamento.

### Pedidos do uso real

O que apareceu com a instância real em uso, pedido pelo dono do produto.

- [x] **voltar um passo no dia** — o clique direito, ou Shift+clique, desfaz o
      último clique na grade, sem dar a volta inteira no ciclo. *Substituído
      pelo menu do dia ([ADR 0026](adr/0026-menu-do-dia.md)), que vai direto a
      qualquer estado.*
- [x] **o dia abonado paga a diária a quem é do regime próprio com carteira** —
      os demais perdem o dia; o vínculo passa a ser congelado no fechamento
      ([ADR 0007](adr/0007-o-abono.md), revisto).
- [x] **afastado, férias e sumido** — períodos da pessoa que tiram a presença
      do dia vazio; nenhum paga, só o sumido zera a gratificação, e afastado e
      sumido tiram a cesta ([ADR 0020](adr/0020-afastado-ferias-sumido.md)).
- [x] **recibos manuais** — o valor digitado por pessoa, sem apuração, numa
      tabela por obra em Documentos, com a data de recebimento. O papel diz só
      o valor, por extenso, a cidade e a data; quem é do regime próprio pode
      ter um segundo recibo, de gratificação. Não grava nada. Pedido pelo dono
      do produto em 2026-10-21.

### A nova interface

Proposta pelo dono do produto em 2026-09-21, com desenhos do painel, da
apuração e da ficha da pessoa. Entra aos pedaços, a apuração primeiro — é a
tela usada o dia inteiro —, cada pedaço terminado. Só para o computador do
escritório; a tela de celular continua fora (abaixo).

- [x] **lançar o dia por menu e por letra** — o clique abre o menu do dia, as
      letras lançam direto e as setas andam pela grade; o ciclo do clique saiu
      ([ADR 0026](adr/0026-menu-do-dia.md)).
- [x] **a apuração com cabeçalho e grade nova** — os números da obra no topo,
      lidos de um resumo da API que junta os dois relatórios; o dia de hoje e
      a inicial da semana na grade, as exceções em destaque, o total da obra e
      o que houve com a gratificação de cada pessoa. "Quanto falta para
      fechar" passou a contar dias úteis, também na recusa da API.
- [x] **a coluna lateral da apuração** — atenção nesta obra, com o dia que
      custou a gratificação; os adiantamentos em cartões; e as últimas
      alterações da obra na quinzena, com o nome da pessoa.
- [x] **a ficha da pessoa**, num painel lateral — os dias, como se chega ao
      valor (com o meio centavo que arredonda e o dia que custou a
      gratificação), a observação e onde esteve na quinzena.
- [x] **o painel da empresa** — a quinzena, o que pede atenção antes de fechar,
      as obras em cartões com a presença de cada dia, os fechamentos, os
      documentos e a agenda, com o resumo calculado na API.
- [x] **Pessoas, Fechamentos e Documentos** no menu do topo — com Painel,
      Obras e Histórico, cada um com endereço próprio; Pessoas lista a
      empresa inteira, com a obra de cada um e quem saiu.
- [x] **o recibo três por folha** — no formato do recibo de papel que ele
      substitui, com o texto corrido do `dominio.md` §8. O logo vai só no
      recibo de quem é do regime próprio. Pedido no uso real: uma folha por
      pessoa gastava o triplo de papel.

---

## Fora de escopo

Cortado por decisão, não por esquecimento. O escopo é o do sistema original
([ADR 0013](adr/0013-uso-real.md)); o que está aqui ficou de fora com motivo
escrito.

| Fora | Por quê |
|---|---|
| Encargos, tributos, folha oficial, rescisão | Fronteira do produto: o número é insumo bruto, não documento legal |
| Salário-família | Idem — cabe guardar a marcação, nunca o valor |
| Análise e conferência de planilha | Exigiria dependência para ler `.xlsx`, e serve a um fluxo que este sistema substitui |
| Ferramentas de transição do original | `conferir-fontes`, scripts de migração e ligar/desligar o regime de conferência: aqui o modelo nasceu no formato final |
| Importação dos dados do original | Decisão do dono do produto — o cadastro recomeça pela tela |
| App mobile, notificações, integração contábil | Nunca estiveram no escopo |
| Tela para celular | Decisão do dono do produto: a instância é usada no computador do escritório, e a nova interface é desenhada para ele |

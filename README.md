# PortAgenteControle

[![CI](https://github.com/JoseBaptistaSjr/PortAgenteControle/actions/workflows/ci.yml/badge.svg)](https://github.com/JoseBaptistaSjr/PortAgenteControle/actions/workflows/ci.yml)

Controle de presença e apuração de diárias para obras: quem trabalhou quantos
dias, quanto cada um tem a receber, e o recibo que a pessoa assina.

**Está em uso de verdade.** Substitui o sistema que uma empreiteira usava no
escritório, numa instância à parte cujo dado nunca entra neste repositório
([ADR 0013](docs/adr/0013-uso-real.md)). Tudo o que se vê aqui — telas, PDFs,
nomes — é gerado por código, com dado inventado.

![A apuração da obra numa quinzena em aberto: os números da obra no topo, a grade de dias com as exceções em destaque, e a coluna lateral com quem pede atenção e os adiantamentos](docs/imagens/apuracao.png)

> A quinzena em apuração. O dia útil sem lançamento vale presença (`●`) desde o
> primeiro dia, e só a exceção é escrita: falta (`—`), falta abonada (`⊘`),
> atestado (`A`), meia diária (`◐`). O fim de semana (`·`) não é falta, e os
> dias hachurados ainda não chegaram — a tela não deixa lançá-los.
>
> Repare em duas pessoas. **Alfa Fulano** faltou em 18/08 e, por isso, perdeu
> a gratificação da quinzena inteira — e a coluna lateral diz exatamente isso.
> **Golfe Sicrano** tem duas faltas, as duas abonadas: elas contam, e não custam
> a gratificação. É o mesmo dia com preços opostos, e a grade mostra os dois
> sem confundi-los. Os valores são **prévia** até a quinzena ser fechada.

## Em resumo

- **TypeScript nos dois lados**, num monorepo: regra de negócio num pacote
  puro (`packages/domain`), API em Fastify + Prisma + PostgreSQL, tela em
  React + Vite, tudo de pé com um `docker compose up`.
- **O domínio não importa banco, HTTP, arquivo, ambiente nem relógio.** Isso é
  verificado, não combinado: o lint proíbe o import, e os testes do domínio
  rodam em segundos sem nada no ar.
- **Dinheiro em centavos inteiros, data sem fuso, um relógio só, injetável.**
  O meio centavo tem regra escrita, e o valor por extenso do recibo sai do
  número — nunca é digitado ao lado dele.
- **Cada decisão tem um ADR**, com o contexto, as alternativas e o que ela
  custou — e o que deu errado tem registro próprio, com o que impede de
  voltar ([`docs/retrabalhos.md`](docs/retrabalhos.md)).
- **Um PR por mudança**, com squash e o CI obrigatório na `main`. A
  [lista de PRs](https://github.com/JoseBaptistaSjr/PortAgenteControle/pulls?q=is%3Apr+is%3Amerged)
  é a história do projeto, um assunto por vez.
- **Dado real não entra, e isso também é verificado**: um `pre-commit` e um
  job do CI barram arquivo de dados e chave privada
  ([`docs/dados-ficticios.md`](docs/dados-ficticios.md)).
- **O backup da instância real sai cifrado e é restaurado de verdade no CI**, a
  cada PR: volume apagado, restauração e os dados comparados tabela por
  tabela.

---

## O problema

Uma empreiteira pequena mantém frentes de trabalho espalhadas pela cidade. Cada
canteiro tem seu regime — uns batem ponto por semana, outros por dia. No fim da
quinzena alguém precisa responder, por escrito e sem errar:

- quem trabalhou quantos dias, em qual obra;
- quanto cada um tem a receber;
- e imprimir um recibo que a pessoa vai assinar.

Na prática isso vive em planilha solta, papel e memória. O erro não aparece na
hora: aparece no recibo, depois de assinado.

## Por que o domínio é interessante

Não é CRUD. As regras se contradizem de um jeito que só a operação real revela:

- **O dia sem lançamento é presença, e a quinzena só vira pagamento no
  fechamento.** Só a exceção é registrada: falta, atestado, meia diária. Ler o
  silêncio como falta produziria falta onde não houve — e uma falta custa a
  gratificação da quinzena inteira. Lê-lo como presença é o certo, mas durante
  a quinzena tudo ainda muda: por isso a presença e os valores são **prévia**
  até o fechamento, que é a revisão feita no fim, nunca antes do último dia, e
  que se desfaz reabrindo para corrigir.
  [ADR 0005](docs/adr/0005-o-dia-vazio-e-presenca.md),
  [ADR 0014](docs/adr/0014-fechar-e-a-revisao.md).
- **Atestado paga a diária, mas não gera gratificação.** Duas regras sobre o
  mesmo dia, apontando para lados diferentes.
- **Uma falta custa a gratificação da quinzena inteira — a não ser que seja
  abonada.** Não trinta reais: quinze dias. E o abono faz uma coisa só, tira
  esse efeito e nada mais: o dia continua sendo falta, continua sem pagar
  diária e continua na contagem. Um escape que fizesse mais do que isso seria
  a forma óbvia de errar — [ADR 0007](docs/adr/0007-o-abono.md).
- **Meia diária custa o mesmo que a falta, e meia diária de sábado não custa
  nada.** Sair no meio do dia não é presença menor: é não ter comparecido, e a
  gratificação premia ter comparecido à quinzena. Mas num sábado nada era
  esperado, então quem trabalhou metade dele trabalhou a mais — e a regra que
  pune a metade não pode alcançá-lo
  ([ADR 0008](docs/adr/0008-meio-dia-como-status.md)).
- **Diária ausente não é diária zero.** Zero é uma resposta — esta pessoa ganha
  nada por dia. Ausente é uma pergunta: o cadastro nunca teve o valor. O cálculo
  recusa e diz por quê em vez de estimar, porque uma quinzena precificada sobre
  um palpite é um recibo que alguém assina
  ([ADR 0012](docs/adr/0012-o-ciclo-do-fechamento.md)).
- **O saldo do adiantamento não é guardado em lugar nenhum.** Ele é a
  subtração entre o que foi adiantado e o que já se cobrou, feita toda vez — e
  a cobrança nunca é automática: fechamento sem parcela decidida não desconta
  nada, o que é um mês normal. Saldo guardado é saldo que desencontra no dia em
  que alguém corrige uma parcela e esquece dele
  ([ADR 0011](docs/adr/0011-adiantamento-em-parcelas.md)).
- **Quem está fora do cálculo aparece marcado, e nunca some.** Há um regime em
  que a presença é apurada e a remuneração não é calculada — e a diferença entre
  isso e "ganhou R$ 0,00" é o sistema não afirmar uma coisa que não sabe. A tela
  escreve *fora do cálculo* em vez de um zero, e não emite recibo: um papel com
  R$ 0,00 para assinar diria a mesma mentira, em documento
  ([ADR 0010](docs/adr/0010-regime-de-remuneracao.md)).
- **A gratificação é valor único do projeto, e ainda assim congelada.** Ninguém
  escolhe quanto ela vale — é constante, e constante não se preenche errado. Mas
  o cálculo lê uma **cópia** congelada no período, não a constante: mudá-la
  amanhã não pode fazer uma quinzena assinada em agosto somar diferente
  ([ADR 0009](docs/adr/0009-gratificacao-valor-unico.md)).
- **O valor da diária de um período não é o do cadastro de hoje.** Quem teve
  aumento não pode ver a quinzena passada mudar de valor. A base é congelada no
  ato de abrir o período, e o histórico fica imune a edição posterior.
- **Meia diária existe**, e é por isso que o centavo nem sempre fecha. Um dia
  rende uma diária ou meia; o total da quinzena, aí sim, chega a `9,5`. E
  `2,5 × R$ 137,55` dá meio centavo, que precisa de uma regra escrita para
  alguém poder assinar embaixo — [ADR 0002](docs/adr/0002-arredondamento.md).
  Dinheiro não fecha com ponto flutuante.

São regras que só aparecem quando alguém precisa fechar uma quinzena de
verdade, e cada uma está registrada em [`docs/adr/`](docs/adr/) com o motivo —
não só com a conclusão.

## Arquitetura

```text
packages/domain/   as regras: apuração, cálculo, recibo, datas, dinheiro
                   puro — não importa banco, não importa HTTP
apps/api/          Fastify + Prisma + PostgreSQL, e a montagem dos PDFs
apps/web/          Vite + React + TypeScript
```

O domínio é um pacote à parte de propósito: o mesmo tipo de `Recibo` vale nos
dois lados, a fórmula da remuneração roda em teste sem subir nada, e trocar
banco ou tela não toca em regra. A rota não decide nada — carrega o dado,
entrega ao domínio e devolve o que ele respondeu. O motivo de cada escolha está
no [ADR 0001](docs/adr/0001-stack-e-fronteiras.md).

## Como rodar

```bash
docker compose up
```

Sobe web, API e banco **já semeado**, com o "hoje" fixado no meio de uma
quinzena. Não há passo manual, não é preciso criar usuário nem importar
planilha: abra <http://localhost:5173> e o sistema está cheio, com uma quinzena
fechada e outra em aberto.

### Um passeio pela tela

O menu do topo leva a **Painel**, **Obras**, **Pessoas**, **Fechamentos**,
**Documentos** e **Histórico**. A busca, ao lado, acha obra e pessoa pelo nome
ou pelo apelido, sem acento e sem caixa — "tiao" acha o Tião. Cada tela tem
endereço próprio, então dá para mandar o link direto para a que interessa.

![O painel da empresa: a quinzena em apuração com os dias úteis até poder fechar, o que pede atenção antes de fechar, as obras em cartões com a presença de cada dia, e a coluna de documentos](docs/imagens/painel.png)

> O **painel** abre com a quinzena da empresa: quantos dias úteis faltam para
> poder fechar, o total a receber como prévia, e o que pede atenção antes de o
> dinheiro sair — gratificação perdida, sumido, adiantamento em aberto, quem
> entrou no meio, quem trocou de obra, quem está fora do cálculo. Cada motivo é
> **derivado do que está lançado**; ninguém marca ninguém à mão. Embaixo, cada
> obra num cartão, com a presença de cada dia da quinzena.

Na **apuração** de uma obra — a primeira imagem deste README —, um clique num
dia abre o menu do dia, e no teclado as letras lançam direto (`P` presente,
`F` falta, `B` falta abonada, `A` atestado, `M` meia diária, `N` meia abonada),
com as setas andando pela grade. O feriado se abona de uma vez, na linha
**Feriado**, e se desfaz do mesmo jeito, devolvendo exatamente o que havia no
dia. O clique no nome abre a **ficha da pessoa**: os dias, como se chega ao
valor — com o meio centavo que arredonda e o dia que custou a gratificação — e
onde ela esteve na quinzena.

Na coluna lateral ficam os **adiantamentos** da obra: o total, o que já foi
cobrado e o que falta, e você decide quanto cobrar nesta quinzena — inclusive
nada, que é o botão "não cobrar" e um mês perfeitamente normal. O saldo é
derivado ali na hora; não existe coluna de saldo em lugar nenhum.

Quando a quinzena termina, **Fechar quinzena** congela os valores; antes do
último dia, o sistema recusa e diz quantos dias úteis faltam. Fechada, ela
reabre para correção, com um aviso antes — ou é **arquivada**, e sai da lista
do dia a dia sem deixar de estar fechada. Os arquivados ficam recolhidos em
**Fechamentos**, onde também se cria a próxima quinzena, com as datas que você
escolher.

O clique no valor a receber abre o recibo, que sai também em PDF, num maço por
obra.

| | |
|---|---|
| ![O maço de recibos da obra em PDF, três por folha: o logo só nos recibos do regime próprio, o valor em destaque, o texto em maiúsculas com cada parcela por extenso, a praça com a data e a assinatura](docs/imagens/recibo.png) | ![A folha de ponto semanal em PDF, com um bloco por pessoa e uma célula por dia de segunda a sábado](docs/imagens/folha.png) |
| O **recibo**, três por folha, no formato do papel que ele substitui. O valor por extenso é derivado do número — num recibo é o extenso que vale, e por isso ele nunca é digitado. O logo da empresa vai só no recibo de quem é do regime próprio. | A **folha de ponto** semanal da obra: um bloco por pessoa e uma célula por dia para assinar. É o caminho contrário do resto do sistema — sai em branco e volta preenchida à mão. No pé, o recado que a obra mandou escrever. |

Em **Documentos** saem os outros papéis, em PDF: as folhas de ponto da semana e
do dia, o relatório de remuneração da empresa, o fechamento mensal e a cesta
básica. E os **recibos manuais**: uma tabela por obra em que se digita o valor
de cada pessoa e a data de recebimento, para o pagamento que não sai da
apuração — com um recibo à parte de gratificação para quem é do regime
próprio.

Antes de fechar, o **relatório de fechamento** sai pelo link da quinzena: o
resumo do período, uma tabela por obra — diárias, faltas, abonos, atestados,
meias diárias e a observação — e, no fim, o quadro de atenção.

![O relatório de fechamento em PDF: o resumo da quinzena, as três obras com suas tabelas e totais, e o quadro de atenção com o motivo de cada pessoa](docs/imagens/relatorio.png)

> O quadro de atenção é **derivado**, como o do painel — é leitura do que já
> está lançado, e por isso o papel não consegue discordar da tela. Ele sai de
> quinzena aberta também: serve para conferir *antes* de fechar.

A conta de cada pessoa também sai impressa, no **relatório de remuneração** — de
uma obra ou da empresa inteira, com os totais de cada obra e da empresa.

![O relatório de remuneração em PDF: uma tabela por obra com dias, diária, salário, gratificação, auxílio, bruto, desconto e o valor a receber, a composição dos dias embaixo de cada nome, e quem ficou fora do cálculo listado pelo nome](docs/imagens/remuneracao.png)

> Cada número é o da tela, ao centavo — é a mesma conta, e o teste compara as
> duas linha a linha. O que o papel acrescenta é o motivo: embaixo de cada nome,
> os dias que compõem o pagamento e por que uma gratificação zerou; e quem não
> foi calculado aparece pelo nome, nunca como um zero.

No fim do mês, o **fechamento mensal** junta as quinzenas do mês do calendário,
e a **cesta básica** diz quem recebe e, para quem não recebe, todos os motivos
com os dias.

| | |
|---|---|
| ![O fechamento mensal de agosto em PDF: o resumo do mês e, por obra, as diárias, faltas, abonos, atestados e meias de cada pessoa, a cesta básica de cada um e as observações das quinzenas](docs/imagens/mensal.png) | ![A cesta básica de agosto em PDF: por obra, quem recebe e, em vermelho, quem não recebe com os motivos e os dias — falta, meia diária, atestado, sem carteira, admissão depois do dia 10, saída no mês, sumido](docs/imagens/cesta.png) |
| O **fechamento mensal** não recebe lançamento: é o que as quinzenas já registraram. Quando elas cabem no mês, os totais são a soma dos relatórios de fechamento delas — e o teste confere isso. | Na **cesta básica**, a regra pune o que foi lançado, nunca o silêncio: quem não tem registro nenhum no mês recebe. Falta e meia diária abonadas não tiram a cesta — o abono é quase sempre feriado ([ADR 0017](docs/adr/0017-cesta-basica.md)). |

O **cadastro** de cada obra fica no cartão dela: os dados da obra, desativar e
reativar, e quem trabalha nela — nome, apelidos, admissão e saída, função,
vínculo e observações, com o regime, a diária e o auxílio vigentes. Um botão
salva de uma vez as linhas alteradas, dizendo quantas são; embaixo se transfere
alguém para outra obra a partir de um dia. Em **onde esteve**, a história da
pessoa — vínculo, movimentações temporárias, e os períodos de **afastado**, **de
férias** ou **sumido**, que tomam o lugar da presença nos dias sem lançamento.

![O cadastro de uma obra: os dados dela em cima, e embaixo quem trabalha nela — nome e apelidos, admissão, saída, função, vínculo, observações e remuneração, com uma pessoa que já saiu, outra admitida no meio da quinzena, a linha de cadastrar alguém novo e o formulário de transferir para outra obra](docs/imagens/cadastro.png)

> Mexer aqui **alcança a quinzena aberta e não move nenhuma quinzena já
> fechada** — é o que a base congelada no fechamento existe para garantir, e a
> tela diz isso antes de você editar, e não depois de você descobrir.
>
> Repare em `Bravo Fulano`: saiu em 07/08, no meio da quinzena fechada, e por
> isso perdeu a gratificação dela; a linha oferece readmitir, que abre um
> vínculo novo sem apagar o antigo. E em `Quilo Fulano`, admitido em 19/08: na
> quinzena aberta, os dias antes da admissão não pagam, e a gratificação dele
> continua de pé — quem entra no meio não falhou em nada.
>
> E em `Novembro Beltrano`: campo de diária vazio, com *sem diária* escrito em
> cinza. **Ausente não é zero.** Zero seria uma resposta — esta pessoa ganha
> nada por dia. Ausente é o cadastro nunca ter tido o valor, e é o estado normal
> de quem está fora do cálculo. O cálculo recusa sobre ele em vez de estimar.

**Pessoas** lista a empresa inteira, com a obra, a função, o vínculo, o regime
e a diária de cada um, e quem saiu recolhido no pé. **Histórico** mostra cada
alteração feita no sistema, o que mudou e quando — quem grava é o servidor, e
rota de escrita sem rótulo impede o servidor de subir
([ADR 0019](docs/adr/0019-historico-de-alteracoes.md)). E o recibo é dado em
nome da empresa, cadastrada em **Empresa** — nome, cidade e logo, guardados no
banco da instância e fora do Git.

A API responde em <http://localhost:3000>, se você preferir olhar por lá:

```bash
curl localhost:3000/periodos
curl localhost:3000/obras
curl localhost:3000/periodos/quinzena-2/obras/obra-1/apuracao
curl localhost:3000/periodos/quinzena-1/obras/obra-1/funcionarios/func-01/recibo
```

### Para desenvolver

```bash
nvm use                       # a versão do node vive no .nvmrc
npm ci
npm test                      # domínio e tela, em segundos, sem banco e sem rede
npm run lint && npm run typecheck
```

Só a API e a tela ligada a ela precisam do banco de pé. Com ele, a fatia
inteira roda fora do Docker:

```bash
docker compose up -d db
cp apps/api/.env.example apps/api/.env
npm run db:generate && npm run db:migrate && npm run db:seed

# O seed apaga tudo antes de escrever. Num banco vazio ele passa direto; num
# que já tem obras, recusa — e aí você autoriza de propósito:
#   SEED_APAGA_TUDO="sim, eu sei" npm run db:seed
npm run dev --workspace @portagentecontrole/api    # :3000
npm run dev --workspace @portagentecontrole/web    # :5173, com proxy para a API
npm run test:integration                           # a API, e a tela com a API, contra o Postgres
npm run test:coverage                              # tudo, com cobertura — relatório, sem limite
```

O cliente do Prisma é gerado e não versionado: sem o `db:generate`, o
`typecheck` não acha os tipos das tabelas.

Como se trabalha aqui — um PR por assunto, o que conta como pronto, onde cada
fato da documentação mora — está no [`CLAUDE.md`](CLAUDE.md).

## O uso real

A instância real é outra configuração, que **nunca semeia**, só responde na
própria máquina e recusa subir com o que é da demonstração. Subir, atualizar,
fazer backup cifrado e restaurar estão em
[`docs/operacao.md`](docs/operacao.md).

## Dados

**Não existe dado real neste repositório, e não existe arquivo de dados
versionado.** O conteúdo de demonstração é gerado por código, com nomes e obras
fictícios, a partir de semente fixa — o mesmo comando produz sempre o mesmo
banco, e é dele que saem as imagens deste README. A regra e o porquê estão em
[`docs/dados-ficticios.md`](docs/dados-ficticios.md).

## Escopo

**Dentro:** o que o sistema que este substitui faz no dia a dia —
[ADR 0013](docs/adr/0013-uso-real.md). O que já existe e o que ainda falta
estão no [roadmap](docs/roadmap.md).

**Fora, por decisão:** encargos, tributos, folha de pagamento oficial, rescisão
e salário-família. O número que sai daqui é **insumo bruto para conferência
humana**, não documento com valor legal — e o próprio recibo diz isso.

Também fora: integração com contabilidade, app mobile, tela para celular,
notificações, análise de planilha e importação dos dados do sistema anterior.
A lista completa, com o motivo de cada corte, está no
[roadmap](docs/roadmap.md).

## Documentação

| | |
|---|---|
| [`docs/dominio.md`](docs/dominio.md) | **as regras de negócio** — a especificação do domínio |
| [`docs/roadmap.md`](docs/roadmap.md) | o que foi feito, em que ordem, e o que fica fora |
| [`docs/adr/`](docs/adr/) | decisões de arquitetura, com o motivo |
| [`docs/retrabalhos.md`](docs/retrabalhos.md) | o que deu errado, como apareceu e o que impede de voltar |
| [`docs/dados-ficticios.md`](docs/dados-ficticios.md) | política de dados e geração do seed |
| [`docs/operacao.md`](docs/operacao.md) | a instância real: subir, atualizar, backup e restauração |
| [`CHANGELOG.md`](CHANGELOG.md) | o que mudou no que o sistema faz |
| [`CLAUDE.md`](CLAUDE.md) | guia de desenvolvimento e fluxo de trabalho |

## Autor

José Baptista — [github.com/JoseBaptistaSjr](https://github.com/JoseBaptistaSjr)

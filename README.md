# PortAgenteControle

Controle de presença e apuração de diárias para obras — apuração diária,
cálculo de remuneração bruta e emissão de recibo.

> **Estado: a fatia vertical roda inteira** — domínio, banco, API, tela e o
> recibo em PDF, com um `docker compose up`. Em que fase o projeto está, e o
> que ainda falta, vive nos checkboxes do
> [`docs/roadmap.md`](docs/roadmap.md) — este README descreve o alvo, não o
> andamento.

![A apuração de uma quinzena em aberto, com a linha de abonar o feriado sobre a grade de dias, a coluna de observação e o painel de adiantamentos embaixo](docs/imagens/apuracao.png)

> A quinzena em apuração: o dia útil sem lançamento vale presença (`●`) desde o
> primeiro dia, e só a exceção foi escrita — falta (`—`), falta abonada (`⊘`),
> atestado (`A`) e meia diária (`◐`). O fim de semana (`·`) não é falta, e os
> dias hachurados à direita ainda não chegaram: ninguém olha para amanhã, e a
> tela não deixa lançá-los. Os valores a receber são **prévia** até a quinzena
> ser fechada.
>
> Na coluna **Observação**, o recado daquela quinzena sobre a pessoa —
> empréstimo em folha, um acordo, a explicação de uma falta. É onde fica o que o
> sistema não modela, e some ao ser apagado: observação em branco não é recado
> nenhum.
>
> Duas coisas ali valem mais que o resto da tela.
>
> Na coluna **Descontos**, o `1 (1 abonada)` do Romeu Sicrano: a falta conta, e
> não custa a gratificação da quinzena. Falta e falta abonada são o mesmo dia
> com preços opostos, e a grade mostra as duas sem confundi-las.
>
> No painel de baixo, o adiantamento do Índia Sicrano: **R$ 840,00 no total,
> R$ 280,00 já cobrados, R$ 0,00 cobrados aqui, R$ 560,00 faltando.** Dívida em
> aberto e nenhum desconto nesta quinzena — porque cobrar é uma decisão, e não
> consequência de dever. O saldo é derivado ali na hora; não existe coluna de
> saldo em lugar nenhum.
>
> Tudo o que se vê é gerado por código, com nomes inventados.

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
packages/domain/   as regras: apuração, cálculo, recibo
                   puro — não importa banco, não importa HTTP
apps/api/          Fastify + Prisma + PostgreSQL
apps/web/          Vite + React + TypeScript
```

O domínio é um pacote à parte de propósito: o mesmo tipo de `Recibo` vale nos
dois lados, a fórmula da remuneração roda em teste sem subir nada, e trocar
banco ou tela não toca em regra. O motivo está no
[ADR 0001](docs/adr/0001-stack-e-fronteiras.md).

## Como rodar

```bash
docker compose up
```

Sobe web, API e banco **já semeado**. Não há passo manual, não é preciso criar
usuário nem importar planilha: abre <http://localhost:5173> e o sistema está
cheio, com uma quinzena fechada e outra em aberto.

Na tela: o fechamento é criado com as datas que você escolher — dois campos, e
não um seletor de mês, porque uma quinzena pode começar em 31/08 e terminar em
11/09. Ele nasce **não aberto**, é aberto num clique, e só então recebe
lançamento.

Clique numa quinzena para abrir a apuração. A quinzena em aberto já mostra
presença em todo dia útil que passou, e o valor a receber de cada pessoa como
**prévia**.

Lance as exceções — um clique num dia abre o menu do dia, e no teclado as
letras lançam direto (`P` presente, `F` falta, `B` falta abonada, `A`
atestado, `M` meia diária, `N` meia abonada) —, e a prévia acompanha. O feriado se abona de uma vez, na linha **Feriado** da grade, e se
desfaz do mesmo jeito, devolvendo exatamente o que havia no dia. Mudar a diária
no cadastro também alcança a quinzena aberta. Quando a quinzena termina,
**Fechar quinzena** congela os valores; antes do último dia, o sistema recusa e
diz quantos faltam. Fechada, ela reabre para correção, com um aviso antes — ou
é **arquivada**, e sai da lista das obras sem deixar de ser fechada nem de estar
a um clique, em "Fechamentos arquivados".

Em toda tela, no alto, ficam o **histórico** — cada alteração feita no sistema,
o que mudou e quando — e a **busca**, que acha obra e pessoa pelo nome ou pelo
apelido: "tiao" acha o Tião. No fim do painel de obras fica a **agenda** do
escritório, um calendário do mês com o que foi anotado à mão: reunião,
vencimento, entrega.

Abaixo da grade ficam os **adiantamentos** da obra: cada um mostra o total, o
que já foi cobrado e o que ainda falta, e você decide quanto cobrar nesta
quinzena — inclusive nada, que é o botão "não cobrar" e um mês perfeitamente
normal.

O clique no valor a receber abre o recibo, que sai também em PDF — um maço por
obra, uma folha por pessoa. Na quinzena fechada ele está pronto para assinar;
na aberta, a primeira linha avisa que é prévia.

| | |
|---|---|
| ![Painel de obras: os formulários de cadastrar obra e de criar fechamento, os links das folhas de ponto, os papéis do mês e as três obras com o mesmo intervalo de datas](docs/imagens/obras.png) | ![O maço de recibos da obra em PDF, com uma folha por pessoa](docs/imagens/recibo.png) |
| O painel: a obra e o fechamento nascem ali — o fechamento com **as datas que você escolher**, e o mesmo intervalo aparece nas três obras, no mesmo estado, porque o fechamento é da empresa | O recibo em PDF: o logo e o nome da empresa no alto, o valor por extenso derivado do número, e a praça com a data antes da assinatura |

**Quem emite o recibo** é a empresa, cadastrada numa tela própria — nome,
cidade e logo. O nome abre o texto do recibo, a cidade é a praça que o fecha, e
sem esse cadastro não sai recibo. Os dados ficam no banco da instância, fora do
Git, e a demonstração traz uma empresa inventada com um logo desenhado por
código.

As **folhas de ponto** saem do painel, em PDF: a da semana, a do dia, a semana
inteira de uma obra diária e o maço de todas as obras ativas de cada tipo. Cada
obra imprime a folha que ela usa, com quem estava nela naqueles dias e o rodapé
que ela mandar.

![A folha de ponto semanal em PDF, com um bloco por pessoa e uma célula por dia de segunda a sábado](docs/imagens/folha.png)

> A folha semanal da obra, gerada do seed: um bloco por pessoa, com a função ao
> lado do nome, e uma célula por dia de segunda a sábado para assinar. É o
> caminho contrário do resto do sistema — sai em branco e volta preenchida à
> mão. No pé, o recado que a obra mandou escrever.

Antes de fechar, o **relatório de fechamento** sai em PDF pelo link da quinzena:
o resumo do período, uma tabela por obra — diárias, faltas, abonos, atestados,
meias diárias e a observação — e, no fim, o quadro de atenção.

![O relatório de fechamento em PDF: o resumo da quinzena, as três obras com suas tabelas e totais, e o quadro de atenção com o motivo de cada pessoa](docs/imagens/relatorio.png)

> O quadro de atenção é **derivado**: gratificação perdida, entrada ou saída no
> meio da quinzena, troca de obra, sem valor de diária, fora do cálculo,
> adiantamento em aberto. Ninguém marca ninguém à mão — é leitura do que já está
> lançado, e por isso o papel não consegue discordar da tela. Ele sai de
> quinzena aberta também: serve para conferir *antes* de fechar.

A conta de cada pessoa também sai impressa, no **relatório de remuneração** — de
uma obra ou da empresa inteira, com os totais de cada obra e da empresa.

![O relatório de remuneração em PDF: uma tabela por obra com dias, diária, salário, gratificação, auxílio, bruto, desconto e o valor a receber, a composição dos dias embaixo de cada nome, e quem ficou fora do cálculo listado pelo nome](docs/imagens/remuneracao.png)

> Cada número é o da tela, ao centavo — é a mesma conta, e o teste compara as
> duas linha a linha. O que o papel acrescenta é o motivo: embaixo de cada nome,
> os dias que compõem o pagamento e por que uma gratificação zerou; e quem não
> foi calculado aparece pelo nome, nunca como um zero.

No fim do mês, o painel dá dois papéis. O **fechamento mensal** junta as
quinzenas do mês — diárias, faltas, abonos, atestados e meias diárias de cada
pessoa, as observações das quinzenas, e a cesta básica de cada um.

![O fechamento mensal de agosto em PDF: o resumo do mês e, por obra, as diárias, faltas, abonos, atestados e meias de cada pessoa, a cesta básica com o motivo de quem não recebe, e as observações das quinzenas embaixo do nome](docs/imagens/mensal.png)

> Não recebe lançamento: é o que as quinzenas já registraram, no mês do
> calendário. Quando as quinzenas cabem no mês, os totais são a soma dos
> relatórios de fechamento delas — e o teste confere isso.

A **cesta básica** sai à parte também: quem recebe e, para quem não recebe,
todos os motivos com os dias.

![A cesta básica de agosto em PDF: por obra, a lista de quem recebe e, em vermelho, quem não recebe com os motivos e os dias — falta, meia diária, atestado, sem carteira, admissão depois do dia 10, saída no mês](docs/imagens/cesta.png)

> A regra pune o que foi lançado, nunca o silêncio: quem não tem registro
> nenhum no mês recebe. Falta e meia diária abonadas não tiram a cesta — o abono
> é quase sempre feriado — e quem saiu antes do fim do mês aparece com a data,
> em vez de sumir da lista ([ADR 0017](docs/adr/0017-cesta-basica.md)).

A obra se cadastra no próprio painel — nome, local, tipo de folha e como a
frequência chega —, e o **cadastro** de cada uma fica no link ao lado do nome
dela: os dados da obra, desativar e reativar, e quem trabalha nela — nome,
função, vínculo e observações, com o regime, a diária e o auxílio vigentes. A
última linha da tabela cadastra alguém novo, um botão salva de uma vez as
linhas que você alterou — dizendo quantas são —, e embaixo dela se transfere
alguém para outra obra a partir de um dia — cada obra lança os dias em que a pessoa
esteve nela, e a quinzena é paga uma vez só, na obra onde terminou. O link
**onde esteve**, em cada linha, mostra a história da pessoa — vínculo e
**movimentações temporárias**, uns dias emprestada a outra obra, que ficam
registradas sem mudar a obra do cadastro nem o pagamento — e é onde se marca
quem está **afastado**, **de férias** ou **sumido**: nos dias sem lançamento, o
estado toma o lugar da presença, e nenhum deles paga. E no fim do cadastro
ficam os **checkpoints do encarregado**: cada coleta de informação da obra, com
quem informou, quem recebeu, os dias que cobre e se já foi conferida.

![O cadastro de uma obra: os dados dela em cima, com os apelidos, e embaixo quem trabalha nela — nome e apelidos, admissão, saída, função, vínculo, observações e remuneração, com uma pessoa que já saiu, outra admitida no meio da quinzena, a linha de cadastrar alguém novo e o formulário de transferir para outra obra](docs/imagens/cadastro.png)

> Mexer aqui **alcança a quinzena aberta e não move nenhuma quinzena já
> fechada** — é o que a base congelada no fechamento existe para garantir, e a
> tela diz isso antes de você editar, e não depois de você descobrir.
>
> Repare em `Bravo Fulano`: saiu em 07/08, no meio da quinzena fechada, e por
> isso perdeu a gratificação dela; a linha oferece readmitir, que abre um
> vínculo novo sem apagar o antigo. E em `Quilo Fulano`, admitido em 19/08: na
> quinzena aberta, os dias antes da admissão aparecem apagados e não pagam, e
> a gratificação dele continua de pé — quem entra no meio não falhou em nada.
>
> E em `Novembro Beltrano`: campo de diária vazio, com *sem diária* escrito em
> cinza. **Ausente não é zero.** Zero seria uma resposta — esta pessoa ganha
> nada por dia. Ausente é o cadastro nunca ter tido o valor, e é o estado normal
> de quem está fora do cálculo. O cálculo recusa sobre ele em vez de estimar.

Cada tela tem endereço próprio, então dá para mandar o link direto para a que
interessa — `#/periodo/quinzena-2/obra/obra-1` abre a apuração acima. O endereço
leva as duas chaves porque nenhuma sozinha é uma tela: **o fechamento é da
empresa** e a apuração acontece dentro de uma obra dele.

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

Só a apuração e a tela precisam do banco de pé. Com ele, a fatia inteira roda
fora do Docker:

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

### A instância real

A demonstração acima apaga o banco a cada subida. A instância real é outra
configuração, que **nunca semeia** — [ADR 0013](docs/adr/0013-uso-real.md):

```bash
cp .env.example .env        # e defina POSTGRES_PASSWORD
docker compose -f docker-compose.production.yml up -d --build
# abra http://127.0.0.1:4173
```

Atualizar é **backup primeiro**, e depois `git pull` e o mesmo `up -d --build`:
a migração nova se aplica na partida. Parar é
`docker compose -f docker-compose.production.yml down` — **nunca com `-v`**, que
apaga o volume, e o volume é o banco inteiro.

#### Backup e restauração

```bash
scripts/backup.sh                       # grava em ~/backups/portagentecontrole
BACKUP_IDENTITY=<chave privada> \
  scripts/restore.sh <arquivo.dump.age> # substitui o banco inteiro pelo backup
```

O backup vai para **fora do repositório** — `BACKUP_DIR` muda o destino, e um
destino dentro dele é recusado: o arquivo é o dado real inteiro. Cada execução
grava um arquivo com data e hora no nome, e só depois de conferir que ele se lê.

**E sai cifrado, ou não sai** ([ADR 0025](docs/adr/0025-backup-cifrado.md)): um
pendrive esquecido não pode ser o banco inteiro. A cifra é do
[`age`](https://age-encryption.org), com um par de chaves: a **pública** fica
no `.env` e cifra; a **privada** fica fora da máquina e só volta para
restaurar. Uma vez, antes do primeiro backup:

```bash
sudo apt install age
age-keygen -o ~/chave-backup.txt  # imprime "Public key: age1..."
```

A chave nasce **fora da pasta do repositório**, de propósito: lá dentro ela
estaria a um `git add` de um repositório público. O pre-commit barra qualquer
arquivo com uma chave privada do age, mas a barreira não é motivo para chegar
perto dela.

1. Copie a chave pública para o `.env` da raiz: `BACKUP_RECIPIENT=age1...`.
2. Guarde `~/chave-backup.txt` **fora desta máquina** — no gerenciador de
   senhas, e uma cópia impressa ou num pendrive que não é o dos backups.
3. Depois de conferir que ela abre o primeiro backup (abaixo), apague-a daqui:
   `shred -u ~/chave-backup.txt`.

**Perder a chave privada é perder todos os backups** — não há como abri-los sem
ela. Por isso, depois do primeiro backup, confira uma vez que a chave guardada
abre o arquivo (deve imprimir `PGDMP`):

```bash
age -d -i ~/chave-backup.txt ~/backups/portagentecontrole/<arquivo>.dump.age | head -c 5
```

Sem a chave pública o `backup.sh` recusa, em vez de gravar em claro. Um `.dump`
de antes da cifra ainda se restaura sem chave.

A restauração para a API enquanto carrega, e o carregamento é uma transação só:
se falhar, nada muda. Num banco vazio restaura direto; num banco com dados,
exige `RESTAURAR_SUBSTITUI_TUDO="sim, eu sei"` e **guarda antes um backup do
estado atual**.

Nada disso roda sozinho. Para um backup por dia, uma linha no `crontab -e` da
máquina da instância basta:

```text
0 19 * * * cd /caminho/do/repositorio && scripts/backup.sh >> ~/backups/portagentecontrole/backup.log 2>&1
```

E uma cópia dos arquivos fora da máquina — um pendrive, outro disco —, porque
backup no mesmo disco não sobrevive ao disco.

`scripts/test-backup.sh` faz a prova inteira numa instância descartável: backup,
**volume apagado**, restauração e os dados comparados tabela por tabela. Roda
no CI a cada PR.

Ela só responde na própria máquina, e recusa subir com o que é da
demonstração: sem senha, com `DEMO_TODAY`, com `SEED_APAGA_TUDO` ou sem fuso. O
porquê de cada recusa está no próprio
[`docker-compose.production.yml`](docker-compose.production.yml).

## Dados

**Não existe dado real neste repositório, e não existe arquivo de dados
versionado.** O conteúdo de demonstração é gerado por código, com nomes e obras
fictícios, a partir de semente fixa — o mesmo comando produz sempre o mesmo
banco. A regra e o porquê estão em
[`docs/dados-ficticios.md`](docs/dados-ficticios.md).

## Escopo

**Dentro:** o que o sistema que este substitui faz no dia a dia —
[ADR 0013](docs/adr/0013-uso-real.md). O que já existe e o que ainda falta
estão no [roadmap](docs/roadmap.md).

**Fora, por decisão:** encargos, tributos, folha de pagamento oficial, rescisão
e salário-família. O número que sai daqui é **insumo bruto para conferência
humana**, não documento com valor legal — e o próprio recibo diz isso.

Também fora: integração com contabilidade, app mobile, notificações, análise
de planilha e importação dos dados do sistema anterior. A lista completa, com o motivo de cada corte, está no
[roadmap](docs/roadmap.md).

## Documentação

| | |
|---|---|
| [`docs/dominio.md`](docs/dominio.md) | **as regras de negócio** — a especificação do domínio |
| [`docs/roadmap.md`](docs/roadmap.md) | as cinco fases e o que fica fora |
| [`docs/adr/`](docs/adr/) | decisões de arquitetura, com o motivo |
| [`docs/dados-ficticios.md`](docs/dados-ficticios.md) | política de dados e geração do seed |
| [`docs/retrabalhos.md`](docs/retrabalhos.md) | o que deu errado, como apareceu e o que impede de voltar |
| [`CHANGELOG.md`](CHANGELOG.md) | o que foi entregue, por fase |
| [`CLAUDE.md`](CLAUDE.md) | guia de desenvolvimento e fluxo de trabalho |

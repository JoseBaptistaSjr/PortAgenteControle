# CHANGELOG

Uma entrada por **mudança no que o sistema faz** — não por PR. PR individual
já está no histórico do Git e na lista de PRs; repetir aqui só criaria uma
terceira cópia para desencontrar.

O critério é o de quem usa: entra o que muda a resposta à pergunta *"o que dá
para fazer com isto, e como ele se comporta"*. Capacidade nova, comportamento
alterado, decisão que aparece no uso. **Não entra** alinhamento de
documentação, refatoração, atualização de dependência nem mexida em CI — essas
mudam o repositório sem mudar o sistema, e o histórico do Git já as guarda.

Cada entrada diz **o que mudou de verdade** e por quê, não a lista de arquivos.

> **As cinco primeiras entradas são fases do [roadmap](docs/roadmap.md), e
> ficam como estão.** Até a fase 5 o projeto crescia por fases, e uma entrada
> por fase era a mesma coisa que uma entrada por mudança no que o sistema faz.
> Depois delas o critério precisa valer por si: fase é como este projeto foi
> construído, não como ele muda daqui para frente — e regra amarrada a uma
> contagem que acaba deixa de responder no dia seguinte, em silêncio.

---

## Recibos manuais, com o valor digitado

**Data:** 2026-10-21

A tela de Documentos ganhou **Recibos manuais**: escolhida a obra e a data de
recebimento, cada pessoa que trabalha nela tem um campo de valor, e o PDF sai
com um recibo por valor digitado, três por folha. O recibo diz só o valor, com
o extenso derivado do número, a cidade da empresa com a data do recebimento, e
a assinatura — sem período, sem conta, sem logo e sem o aviso de conferência.

Quem é do regime próprio tem uma caixinha para um **recibo de gratificação**,
em papel próprio, com valor também digitado; ele sai logo depois do recibo do
salário da mesma pessoa. O regime é o do cadastro, conferido de novo na API.

Nada é gravado: a tabela vira o PDF e some ao sair da tela. O recibo
calculado da quinzena continua igual.

---

## O recibo sai três por folha, e o logo só vai para o regime próprio

**Data:** 2026-09-29

O PDF de recibos põe três por folha A4, em vez de um, no formato do recibo de
papel que o sistema substitui: logo, "RECIBO", o valor, o texto corrido em
maiúsculas, a praça com a data e a assinatura. O texto é o esqueleto do
`dominio.md` — gratificação, auxílio e o desconto do adiantamento entram como
frases, cada uma com o seu extenso, e o total fecha o texto quando há mais de
uma parcela. A obra e a conta detalhada saíram do papel e continuam na tela.

O logo da empresa vai só no recibo de quem é do regime próprio. Recibo de
quinzena aberta continua saindo como prévia, e o aviso de conferência vai uma
vez por folha, no pé.

---

## Pessoas ganhou tela própria no menu do topo

**Data:** 2026-09-22

**Pessoas** lista a empresa inteira numa tela só: quem está trabalhando, com a
obra, a função, o vínculo, o regime e a diária de cada um, e quem saiu,
recolhido no pé com a data da saída. Um filtro procura no nome, nos apelidos,
na obra e na função.

De cada pessoa se vai à ficha dela na quinzena em apuração, ao cadastro da
obra e a onde ela esteve — que agora conta como Pessoas no menu.

Com esta tela, a nova interface proposta em 2026-09-21 está completa.

---

## O topo ganhou um menu, e Obras, Fechamentos e Documentos têm tela própria

**Data:** 2026-09-22

O cabeçalho trocou os botões soltos — *← Obras*, *empresa*, *histórico* — por
um menu: **Painel, Obras, Fechamentos, Documentos e Histórico**, com a tela
atual marcada. A apuração, o cadastro e o recibo contam como Obras. A empresa
tem botão próprio, à direita, depois da busca.

Cada item é um endereço — `#/obras`, `#/fechamentos`, `#/documentos` —, que
pode ir num link e que o voltar do navegador respeita. As três telas mostram
só a sua parte do painel: os cartões das obras, os fechamentos, os documentos.
O caminho no alto da apuração passou a levar à tela de Obras.

A tela de Pessoas vem na próxima entrega.

---

## O painel ganhou fechamentos, documentos e agenda no lugar dos formulários

**Data:** 2026-09-22

O painel deixou de abrir com uma pilha de formulários. Nova obra e novo
fechamento ficam atrás dos botões **+ Nova obra** e **+ Novo fechamento** — num
banco sem obra nenhuma, o formulário de obra continua à vista.

**Fechamentos** lista os fechamentos em uso, com o estado de cada um e o que se
faz com ele: abrir o que ainda não foi aberto, ou o relatório de fechamento e a
remuneração dos outros. Os arquivados ficam recolhidos no pé do cartão.

Numa coluna à direita, **Documentos** reúne o que se imprime — o fechamento
mensal e a cesta básica do mês escolhido, as folhas de ponto da semana e a
remuneração da quinzena em apuração —, cada um com uma linha dizendo para que
serve. A agenda vem embaixo.

Com esta parte, o painel da empresa está completo.

---

## As obras do painel viraram cartões, com a presença de cada dia

**Data:** 2026-09-22

Cada obra ativa é um cartão no painel: o tipo de folha e como a frequência
chega; uma barra por dia da quinzena em apuração, da altura das diárias
apuradas — o fim de semana baixo, o dia vazio em cinza, o que ainda não chegou
tracejado e hoje contornado —; as pessoas, as faltas e os atestados, e o total
a receber. São os mesmos números do topo da apuração da obra.

**Apurar** abre a quinzena em apuração daquela obra. O cadastro e as folhas
continuam no cartão, e as outras quinzenas da obra, no pé dele — a fechada é
onde estão os recibos. A obra sem ninguém na quinzena diz isso, sem zeros.

---

## O painel abre com a quinzena da empresa e o que pede atenção antes de fechar

**Data:** 2026-09-22

A porta da frente ganhou, no alto, a quinzena em apuração da empresa inteira:
*16 a 31 de agosto*, em que dia útil ela está e quantos faltam para poder
fechar, com uma barra; o total a receber, as pessoas nas obras e o que falta
dos adiantamentos; o relatório de fechamento e o botão de fechar, que diz
quando libera.

Ao lado, **Atenção antes de fechar**: o quadro de atenção do relatório do
fechamento, agrupado por motivo — gratificação perdida, sem diária, sumido,
adiantamento em aberto, quem entrou, saiu ou trocou de obra, fora do cálculo
—, com quantos e os primeiros nomes.

Os números são os dos relatórios da empresa: quem trocou de obra conta uma
vez, nas pessoas e no saldo dos adiantamentos. Quando há mais de uma quinzena
aberta, o painel mostra a mais antiga, e diz que há outras.

---

## O recibo conta a gratificação pelos dias que ela pagou

**Data:** 2026-09-22

Numa quinzena com meia diária abonada, a linha da gratificação no recibo dizia
*9,5 × R$ 10,00* ao lado de R$ 90,00 — a conta não fechava no papel. O valor
sempre esteve certo: a meia diária não gera gratificação, e a conta usa só os
dias inteiros. Agora o texto também usa: *9 × R$ 10,00*. Detalhes em
[`docs/retrabalhos.md`](docs/retrabalhos.md).

---

## A ficha da pessoa ganhou a observação e onde a pessoa esteve

**Data:** 2026-09-22

A observação da quinzena se escreve na ficha, num campo maior que o da grade,
e grava ao sair dele — a mesma observação, que sai no relatório do fechamento
e no fechamento mensal. Na quinzena fechada, ela só se lê.

**Onde esteve** mostra o que toca esta quinzena: a obra do vínculo, as idas a
outra obra e os afastamentos, férias ou sumiços — ou *Sem movimentação nesta
quinzena*. A vida inteira da pessoa continua na tela de onde esteve, a um
clique.

Com esta parte, a ficha da pessoa está completa.

---

## A ficha da pessoa mostra como a conta chega ao valor

**Data:** 2026-09-22

A ficha ganhou a conta aberta linha por linha: as diárias pagas, de onde
saíram os dias — *7,5 × R$ 164,35 — 5,5 trabalhadas + 2 de atestado* —, a
gratificação, o auxílio, o adiantamento cobrado nesta quinzena e o valor a
receber, marcado como prévia enquanto a quinzena estiver aberta.

Duas coisas que o recibo não diz, e que quem confere à mão precisa saber.
Quando a diária arredonda meio centavo, a ficha mostra a conta exata: *A conta
dá R$ 1.232,625. Meio centavo arredonda para cima.* E a gratificação perdida
vem riscada, com o dia que a custou: *Perdida — falta em ter, 25/08*.

Quem está fora do cálculo, ou é pago em outra obra, tem a ficha dizendo isso,
sem R$ 0,00.

---

## A apuração ganhou a ficha da pessoa, com os dias da quinzena

**Data:** 2026-09-22

O nome de cada pessoa na grade abre a ficha dela, num painel que entra pela
direita sem sair da apuração: a quinzena, a obra e o regime; os dias, um por
quadro, com uma palavra — *pres.*, *atest.*, *meia*, *falta*, *abon.* — e o de
hoje marcado; e uma linha com o que houve — *5,5 trabalhadas · 2 atestados ·
1 meia diária · 3 dias por vir*.

**Anterior** e **Próxima** andam pelas pessoas da obra na ordem da grade. O
rodapé leva ao recibo, quando há recibo, e ao cadastro. A ficha tem endereço
próprio — pode ir num link —, e o Esc ou o voltar do navegador a fecham, com o
foco de volta no nome de quem estava nela.

É a primeira parte da ficha; como se chega ao valor, a observação e onde a
pessoa esteve vêm nas próximas.

---

## A coluna lateral da apuração ganhou as últimas alterações da obra

**Data:** 2026-09-22

O último cartão da coluna ao lado da grade: as cinco alterações mais recentes
desta obra nesta quinzena, cada uma numa frase com a hora e o nome da pessoa —
*26/08 09:14 · Lançou um dia — Lima Fulano, 25/08, falta*. O histórico
completo continua na tela dele, a um clique.

Entra o que foi escrito sobre esta obra na quinzena: os lançamentos e abonos
dela, a observação e a parcela de quem trabalha nela, e o que vale para a
quinzena inteira — abrir, fechar, reabrir. A observação de alguém de outra
obra não aparece.

Com este cartão, a coluna lateral da apuração está completa.

---

## Os adiantamentos viraram cartões na coluna lateral da apuração

**Data:** 2026-09-22

Os adiantamentos saíram da tabela embaixo da grade e foram para a coluna ao
lado dela, um cartão por pessoa: o total, uma barra com o que já saiu dele, e
a conta em três números — cobrado antes, nesta quinzena, e o que falta. A
parcela desta quinzena se digita no próprio cartão.

Registrar um adiantamento novo passou para o botão **+ Adiantar**, que abre o
formulário só quando se pede. Na quinzena fechada, o cartão só mostra.

---

## A apuração ganhou uma coluna lateral, que começa por quem pede atenção

**Data:** 2026-09-22

Ao lado da grade, a apuração tem agora uma coluna com o que se olha antes de
fechar. O primeiro cartão é **Atenção nesta obra**: quem perdeu a
gratificação, quem está fora do cálculo, quem tem adiantamento em aberto — é
o quadro de atenção do relatório do fechamento, só desta obra.

Quem perdeu a gratificação vem com o dia que a custou: *Gratificação perdida —
falta em 25/08*. O relatório dizia só que perdeu; para saber por quê, era
preciso procurar a falta na grade.

Numa tela sem largura para as duas, a coluna desce para baixo da grade.

---

## A grade da apuração ganhou o dia de hoje, o total da obra e a gratificação de cada um

**Data:** 2026-09-22

Cada dia da grade diz a inicial da semana, e o de hoje vem marcado de alto a
baixo. Falta e atestado aparecem como etiqueta colorida — é a exceção que se
procura numa grade cheia de presença —, e a falta abonada continua com símbolo
e tracejado próprios.

No fim da grade, a linha **Total da obra** diz em palavras o que houve —
*3 faltas (1 abonada) · 2 meias diárias · 5 atestados · 3 dias por vir* — com
as diárias, as faltas e o total a receber, lidos do mesmo resumo do topo. Ao
lado de cada valor a receber, o que houve com a gratificação: perdida,
inexistente no regime, ou mantida.

A coluna **Descontos** virou **Faltas**, e passou a contar só faltas — a meia
diária aparece no dia e no rótulo da gratificação. A coluna **Pendentes**
saiu: os dias por vir são os mesmos para todos, e estão na linha de total.

---

## A apuração ganhou um topo com os números da obra

**Data:** 2026-09-22

O alto da apuração passou a dizer, de uma vez, de onde se veio (*Obras / obra /
quinzena*), em que pé a quinzena está (*em apuração · faltam 3 dias úteis*), o
que se pode fazer com ela — recibos, relatório de fechamento, remuneração da
obra, fechar, reabrir, arquivar — e os números da obra: pessoas, diárias
apuradas, faltas, quem perdeu a gratificação e o total a receber. Os números
são os mesmos que os relatórios de fechamento e de remuneração imprimem: a
tela não soma nada.

O botão de fechar diz quando libera — *Fechar quinzena · libera em
31/08/2026* — e a recusa de fechar antes do tempo passou a contar **dias
úteis**, a mesma medida do topo: antes ela dizia "faltam 5 dias" onde o topo
diria 3.

---

## O dia da grade passou a se lançar por menu e por letra

**Data:** 2026-09-21

O clique num dia não anda mais um ciclo: abre o **menu do dia**, com o que se
pode lançar, a letra de cada opção, a opção que o dia já é marcada e o que a
destacada custa — *"Esta falta zera a gratificação da quinzena inteira.
Abonada, não."* No teclado, as letras lançam direto, sem menu: `P` presente,
`F` falta, `B` falta abonada, `A` atestado, `M` meia diária, `N` meia abonada.
As setas andam pela grade, `Enter` abre o menu e `Esc` o fecha.

O ciclo, o clique direito, o Shift+clique e o Shift+Enter saíram: o menu vai
direto a qualquer estado. [ADR 0026](docs/adr/0026-menu-do-dia.md).

---

## O logo grande passou a ser reduzido na tela, antes de subir

**Data:** 2026-09-21

Uma foto usada como logo — uma imagem de celular de 3000 × 2000, com mais de
1 MB — era recusada pela API, e a pessoa tinha de reduzir a imagem por fora.
Agora a tela reduz sozinha para até 300 pixels de altura — o dobro do que o
recibo usa para imprimir o logo nítido — e diz de quanto para quanto reduziu.
PNG continua PNG, com a transparência; JPEG continua JPEG; o logo que já cabe
sobe intacto. O limite de tamanho continua sendo o da API, que recusa com a
mesma frase de antes o que ainda passar dele.

---

## A grade ganhou uma legenda dos símbolos

**Data:** 2026-09-21

Acima da grade de apuração, uma legenda diz o que é cada símbolo — trabalhou,
falta, falta abonada, meia diária, atestado, fim de semana, afastado, férias,
sumido — e o que cada fundo quer dizer: ainda não chegou, fora do vínculo, em
outra obra. Cada símbolo aparece desenhado como na grade, com a mesma cor e o
mesmo tracejado do abono. Aparece também na quinzena fechada, e quem usa leitor
de tela a ouve ao entrar na grade.

---

## Abrir, reabrir, arquivar e desarquivar com dois cliques passaram a acontecer uma vez só

**Data:** 2026-09-21

O que o fechamento já fazia desde a entrada abaixo de "Fechar a quinzena com
dois cliques" vale agora para os outros quatro gestos da quinzena: dois
pedidos ao mesmo tempo — um clique duplo, duas abas — respondiam os dois que
deu certo, e o histórico registrava o gesto duas vezes.

E um caso pior deixou de ser possível: arquivar numa aba e reabrir na outra,
ao mesmo tempo, deixava a quinzena **aberta e arquivada** — aberta para
lançamento e fora da lista, o estado que ninguém encontraria. Agora o pedido
que chega depois ouve: *Esta quinzena acabou de mudar: outro pedido chegou
antes deste. Atualize a tela.*

---

## O backup passou a sair cifrado

**Data:** 2026-09-21

O backup da instância real saía em claro — e a cópia recomendada, num pendrive,
era o banco inteiro para quem o achasse. Agora `scripts/backup.sh` cifra com a
chave pública do `age`, que fica no `.env`, e **recusa** gravar sem ela. Abrir
pede a chave privada, que fica fora da máquina e só volta para restaurar:
`BACKUP_IDENTITY=<chave> scripts/restore.sh <arquivo.dump.age>`. Um `.dump`
antigo ainda se restaura sem chave. Perder a chave privada é perder os
backups: o README diz como guardá-la e como conferir que ela abre.
[ADR 0025](docs/adr/0025-backup-cifrado.md).

---

## A demonstração deixou de responder à rede, e os contêineres deixaram de rodar como root

**Data:** 2026-09-21

A demonstração publicava o banco, a API e a tela em todas as interfaces — quem
estivesse na mesma rede alcançava a API sem login e o banco com a senha à
vista. Agora, como a instância real, responde só na própria máquina.

As imagens da API e da tela passaram a rodar com o usuário `node`, sem root. O
Postgres ficou fixado na versão que a instância real já roda: atualizar o banco
passou a ser uma decisão, e não efeito de uma subida. E o log de cada serviço
da instância real ganhou teto, porque carrega o nome de obra e de pessoa de
cada endereço pedido.

---

## A recusa de protocolo passou a falar português, e deixou de virar "erro interno"

**Data:** 2026-09-21

Quando o servidor recusava a requisição antes de a rota existir — JSON
quebrado, corpo vazio que dizia ser JSON —, a tela mostrava a frase do Fastify,
em inglês; foi assim que "Body cannot be empty…" apareceu no primeiro dia de uso
real. E qualquer recusa desse tipo com outro código virava "erro interno ao
processar a requisição", como se fosse defeito do servidor. Agora cada uma sai
com o código certo e uma frase em português.

---

## Uma página servida por outro programa da máquina deixou de ler e escrever na instância

**Data:** 2026-09-21

O servidor da tela respondia CORS autorizando qualquer origem `localhost` ou
`127.0.0.1`, em qualquer porta — o padrão do Vite. Uma página servida por outro
programa da mesma máquina, aberta no navegador, lia todos os dados da instância
e escrevia nela, mesmo com a exigência de JSON da entrada abaixo. Agora o
servidor da tela não autoriza origem nenhuma; a tela continua funcionando,
porque fala com a API pela mesma origem.
[ADR 0024, revisto](docs/adr/0024-escrita-so-em-json.md).

---

## Uma página aberta no navegador deixou de conseguir escrever na instância

**Data:** 2026-09-21

A instância só responde na própria máquina, mas o navegador dela alcança a
instância — e qualquer página aberta nele podia disparar, às cegas, reabrir ou
fechar uma quinzena, arquivar, desativar uma obra. Sete rotas executavam com um
pedido que o navegador manda de qualquer site sem perguntar antes.

Agora toda escrita precisa chegar em JSON, e o que não chega é recusado com a
frase: *Esta alteração foi recusada: toda escrita precisa chegar como JSON (...)
Se não foi você, uma página aberta no navegador pode ter tentado fazê-la
sozinha.* Nada muda para quem usa a tela. Quem chamar a API por fora precisa
mandar `Content-Type: application/json` também nos gestos sem corpo.
[ADR 0024](docs/adr/0024-escrita-so-em-json.md).

---

## A grade passou a ser usável pelo teclado, e o cinza passou a ser legível

**Data:** 2026-09-21

Quem navega pela grade com Tab não tinha como voltar um passo: o gesto era o
clique direito, ou Shift+clique. Agora **Shift+Enter** volta, e o texto de
ajuda diz isso. A ajuda também passou a ser a descrição da tabela para quem usa
leitor de tela — ele a lê ao entrar na grade.

O cinza das legendas, contagens e dias de afastamento media menos de 3:1
contra o papel, e o ocre do atestado caía abaixo de 4,5:1 nos fundos tingidos.
Os dois foram escurecidos só até passar de 4,5:1 contra todo fundo da tela
(WCAG AA), e um teste confere isso lendo a folha de estilo.

---

## Fechar a quinzena com dois cliques passou a fechar uma vez só

**Data:** 2026-09-21

Dois pedidos de fechamento ao mesmo tempo — um clique duplo, ou a mesma
quinzena aberta em duas abas — respondiam os dois "fechou", e o histórico
registrava a quinzena fechada duas vezes. A base congelava certo, mas o que se
lia depois não era o que tinha acontecido.

Agora o fechamento troca o estado da quinzena como primeira coisa, dentro da
mesma transação que congela a base. O pedido que chega depois encontra a
quinzena já fechada e ouve: *Esta quinzena acabou de ser fechada: outro pedido
chegou antes deste. Atualize a tela.*

---

## O corpo malformado passou a ser recusado com uma frase, e não com 500

**Data:** 2026-09-21

Uma requisição de escrita com um campo do tipo errado — um número onde a rota
espera texto — atravessava a rota e estourava lá dentro: a tela mostrava "erro
interno ao processar a requisição", que não diz nada a quem está usando.

Agora cada rota de escrita declara o corpo que aceita, e o que não bate é
recusado na borda, dizendo qual é o campo: *O campo "texto" precisa ser um
texto*. O que o esquema confere é só forma e tipo — se a data existe, se o
valor cabe, quem decide continua sendo o domínio, com as mesmas frases de
antes. Rota de escrita sem declarar o corpo impede o servidor de subir.
[ADR 0021](docs/adr/0021-corpo-declarado-na-rota.md).

---

## Dois adiantamentos no mesmo instante deixaram de colidir

**Data:** 2026-09-21

O identificador do adiantamento era feito do relógio, em milissegundos, e era o
único assim — todos os outros registros sorteiam um sufixo. Dois adiantamentos
registrados no mesmo milissegundo nasciam com o mesmo identificador, e o
segundo era recusado pelo banco, com erro sem explicação na tela.

Agora o identificador de todo registro novo nasce numa função só, com sufixo
sorteado, e o lint recusa `Date.now()` e `randomUUID` fora dela. O
identificador também deixou de ser escolhido de fora: quem registra recebe o
que foi criado.

---

## O logo grande demais passou a dizer qual é o limite

**Data:** 2026-09-21

Um PNG acima de ~780 KB estourava o limite de corpo do servidor antes de o
sistema poder falar, e a tela de cadastro da empresa mostrava um erro em inglês
sem dizer o que fazer. Agora o limite do servidor tem folga sobre o teto do
logo, e quem escolhe um arquivo grande recebe a frase de sempre: o logo pode ter
até 300 KB. O que passa até desse limite maior é recusado em português.

---

## Afastado, de férias e sumido passaram a existir

**Data:** 2026-09-19

Na tela **onde esteve** de cada pessoa, uma seção nova marca um período de
**afastamento**, **férias** ou **sumiço** (sem informação) — desde um dia, até
outro ou em aberto, com observação. O fim se dá depois, na mesma lista.

Nos dias **sem lançamento** do período, a grade mostra o estado — "Af", "Fé",
"S?" — no lugar da presença. Era o risco que isto fecha: dia útil vazio vale
presença, então quem sumia e ninguém lançava continuava sendo pago.

| Estado | Paga a diária | Zera a gratificação | Tira a cesta |
|---|---|---|---|
| afastado | não | não | sim |
| férias | não | não | não |
| sumido | não | **sim**, como a falta | sim |

O dia lançado à mão vence o período — e o primeiro clique num dia desses lança
que a pessoa veio trabalhar. Quem esteve fora aparece no quadro de atenção do
relatório de fechamento, e a cesta diz os dias. Um período não alcança
quinzena fechada: reabre-se a quinzena. `dominio.md` §3,
[ADR 0020](docs/adr/0020-afastado-ferias-sumido.md).

---

## O dia abonado passou a pagar a diária a quem é do regime próprio com carteira

**Data:** 2026-09-19

O abono — feriado ou outro motivo — sempre impediu o dia de zerar a
gratificação da quinzena, e só. Agora ele também paga, **conforme quem é a
pessoa**, pela regra do dono do produto:

- **regime próprio e com carteira**: a falta abonada paga a **diária inteira**,
  e a meia diária abonada é completada ao dia inteiro;
- **todos os outros** — sem gratificação, terceirizado, sem carteira, diarista:
  o dia abonado continua sendo um dia a menos.

Em nenhum caso o dia abonado ganha a gratificação dele. O recibo diz quantas das
diárias são de abono — "Diárias (10 × R$ 137,55, 1 de abono)" —, e o relatório
de remuneração também.

O **vínculo** passa a ser congelado no fechamento, junto da diária: mudar o
vínculo de alguém depois não muda uma quinzena já fechada. `dominio.md` §3 e §5,
[ADR 0007](docs/adr/0007-o-abono.md), revisto.

---

## O clique errado no dia passou a se desfazer com um gesto

**Data:** 2026-09-19

Na grade, o clique anda o ciclo do dia para a frente — falta, falta abonada,
atestado, meia diária, meia abonada, presente. Desfazer um clique errado era dar
a volta inteira. Agora o **clique direito**, ou **Shift+clique**, volta um passo:
falta abonada volta a falta, falta volta a presente. No fim de semana o ciclo
continua com dois passos, e continua sem pôr falta num sábado.

---

## Os botões sem dados voltaram a funcionar

**Data:** 2026-09-19

Abrir, fechar, reabrir, arquivar e desarquivar fechamento, desativar e
reativar obra, e todo "apagar" paravam com o erro "Body cannot be empty when
content-type is set to 'application/json'". A tela dizia ao servidor que
mandava dados que não mandava. Agora ela só diz quando manda. O que deu errado
está em [`retrabalhos.md`](docs/retrabalhos.md).

---

## Cada coleta do encarregado passou a ficar registrada na obra

**Data:** 2026-09-18

No fim do cadastro de cada obra, os **checkpoints do encarregado**: cada coleta
de informação — a quinta da primeira semana, a da segunda, o fechamento, um
ajuste —, com os dias que cobre, quem informou, quem recebeu, o resumo e
observações. A mais recente vem primeiro. `dominio.md` §2.

A situação começa **pendente** e passa a **conferido** ou **descartado**, na
própria lista. O "usado no fechamento" do sistema original não veio: pertencia à
conferência por obra, que saiu no
[ADR 0014](docs/adr/0014-fechar-e-a-revisao.md).

É registro: um checkpoint não lança dia nem calcula valor — o teste confere que
a grade da obra fica como estava.

---

## Dá para ver onde a pessoa esteve, e registrar uns dias em outra obra

**Data:** 2026-09-18

Cada linha do cadastro da obra tem um link **onde esteve**, que abre a história
da pessoa numa linha só: os trechos do vínculo — admissão, troca de obra,
saída — e as **movimentações temporárias**, pela data.

A movimentação temporária é nova: uns dias emprestado a outra obra, e de volta,
com o motivo, quem informou e a fonte — manual, folha assinada, encarregado ou
ajuste. `dominio.md` §2.

**É registro, e só registro**, por decisão do dono do produto, como no sistema
original: a obra do cadastro, a grade e quem paga a quinzena não mudam — o
teste confere que a apuração e o cálculo ficam idênticos. A origem é a que o
vínculo diz, a movimentação cabe dentro de um trecho dele, e duas da mesma
pessoa não se sobrepõem. Para mudar de obra de verdade, continua a troca de
obra.

---

## Obra e pessoa passaram a ser achadas pelo nome como são chamadas

**Data:** 2026-09-18

Obra e funcionário ganharam **apelidos**: no cadastro da obra, um campo junto
dos dados dela; na tabela de funcionários, embaixo do nome de cada um — mais de
um, separados por vírgula. `dominio.md` §2.

Uma **busca** no alto de toda tela acha obra e pessoa pelo nome ou pelo
apelido — "tiao" acha o Tião, "esquina" acha "a da esquina" —, diz por qual
apelido achou, e abre o cadastro da obra.

**Dois cadastros não podem ter o mesmo apelido**, nem um apelido pode ser o nome
oficial de outro — obra e pessoa juntas, porque dividem a mesma busca. A
comparação é sem acento e sem caixa, como no sistema original.

---

## A tela inicial ganhou uma agenda

**Data:** 2026-09-18

No fim do painel de obras, um calendário do mês — começando no domingo, com o
hoje destacado e um ponto por lembrete — e a lista do que foi anotado. Um clique
num dia escolhe o dia da anotação; as setas andam de mês em mês.

É para o que o sistema **não** sabe sozinho: reunião, vencimento, entrega
combinada — `dominio.md` §9. Vários lembretes por dia, até 200 caracteres cada.
**Concluir não apaga**: o compromisso cumprido fica na agenda, riscado. Apagar
pede confirmação, porque é para o que foi anotado errado.

A agenda não mostra falta, atestado nem fechamento: isso já tem tela própria.

---

## O sistema passou a lembrar o que mudou, e quando

**Data:** 2026-09-18

Um botão **histórico**, no alto de toda tela, mostra cada alteração feita no
sistema, da mais recente para a mais antiga: quando, o quê — "Fechou a
quinzena", "Abonou o dia da obra inteira" — e os detalhes, na língua do
escritório: "fechamento: quinzena-2 · obra: obra-1 · dia: 24/08/2026".

**Toda escrita entra, e nenhuma escapa.** Quem grava é o servidor, e não cada
tela: uma escrita recusada não entra, porque não mudou nada. Uma rota de
escrita nova sem rótulo no histórico impede o servidor de subir
([ADR 0019](docs/adr/0019-historico-de-alteracoes.md)).

Nada ali se edita nem se apaga. Não há "quem": a instância é de uma pessoa, sem
login.

---

## O feriado passou a ser abonado de uma vez

**Data:** 2026-09-18

Na grade da quinzena aberta, a linha **Feriado** tem um botão por dia útil que
abona o dia da obra inteira: quem não tem lançamento fica com falta abonada, e
falta ou meia diária ficam abonadas. Atestado e trabalho lançado não mudam. O
aviso diz isso antes.

**Desfazer devolve exatamente o que havia.** Cada lançamento guarda o que o
gesto fez com ele, e o desfazer (↺) só mexe nisso: uma falta de verdade que já
estava no dia volta a ser falta, e não presença paga; e o que foi clicado à mão
depois do gesto fica como está. O porquê está no
[ADR 0007](docs/adr/0007-o-abono.md) e em
[`retrabalhos.md`](docs/retrabalhos.md).

---

## Fechamento antigo passou a poder sair da frente

**Data:** 2026-09-18

Na quinzena fechada, um botão **Arquivar** tira o fechamento da lista das obras.
Ele não some: fica em "Fechamentos arquivados", recolhido no fim do painel, e
abre em qualquer obra como estava.

**Arquivado continua fechado em tudo** — recibo e relatórios definitivos,
lançamento recusado, a mesma apuração. Por isso arquivar é uma marca, e não um
status novo: um status novo faria cada parte do sistema que pergunta "está
fechado?" responder que não
([ADR 0018](docs/adr/0018-arquivar-fechamento.md)).

**Arquivado não reabre.** Para corrigir, desarquive primeiro: a quinzena volta
para a lista, fechada, e reabre de lá — uma quinzena aberta fora da lista é uma
que ninguém encontraria.

---

## O mês passou a ter o seu fechamento, com a cesta de cada pessoa

**Data:** 2026-09-18

No painel de obras, a linha do mês dá dois papéis: a cesta básica, que já
existia, e agora o **fechamento mensal** em PDF — da empresa ou de uma obra —,
`dominio.md` §8. Por pessoa: diárias, faltas, abonos, atestados e meias diárias
do mês, a **cesta básica** com o motivo de quem não recebe, e embaixo as
**observações** das quinzenas do mês, cada uma com a quinzena em que foi
escrita.

Não recebe lançamento: é o que as quinzenas já registraram. **O mês é o do
calendário**, o mesmo da cesta, por escolha do dono do produto
([ADR 0017](docs/adr/0017-cesta-basica.md)). Quando as quinzenas cabem no mês,
os totais são a soma dos relatórios de fechamento delas; quando uma cruza a
virada, entram só os dias dela que caem no mês.

Cada pessoa aparece uma vez, na obra onde terminou o mês, com o mês inteiro —
o mesmo lugar em que a cesta a põe.

---

## O relatório de fechamento deixou de contar em dobro quem trocou de obra

**Data:** 2026-09-18

Quem era transferido no meio da quinzena aparecia nas duas obras com as
**mesmas** diárias e faltas, e o total da empresa contava a pessoa duas vezes.
Agora cada obra conta só os dias que a pessoa passou nela, e a empresa conta a
pessoa uma vez. O que deu errado está em
[`retrabalhos.md`](docs/retrabalhos.md).

---

## A cesta básica passou a sair impressa, com o motivo de cada um

**Data:** 2026-09-18

No painel de obras, escolhido o mês, sai a **cesta básica** em PDF — da empresa
ou de uma obra —, com quem recebe e quem não recebe, e para cada um que não
recebe, **todos os motivos com os dias**: "falta em 05/08 · atestado em 10/08".
`dominio.md` §7, [ADR 0017](docs/adr/0017-cesta-basica.md).

O mês é o do calendário, com os dias de toda quinzena que encosta nele. A
regra pune o que foi lançado, nunca o silêncio.

**Duas regras mudaram em relação ao sistema original**, as duas decididas com o
dono do produto:

- **a meia diária tira a cesta**, como a falta — ela já zerava a gratificação,
  e agora pesa nas duas coisas;
- **falta e meia diária abonadas não tiram**: o abono é quase sempre feriado, e
  lançado para todo mundo tiraria a cesta da empresa inteira no mês. A falta
  que conta é a mesma que zera a gratificação.

E duas que o original não tinha como decidir, porque não sabia de datas de
vínculo: **quem saiu antes do fim do mês** aparece entre os que não recebem, com
a data, em vez de sumir da lista; e a **readmissão** depois do dia 10 conta como
admissão, enquanto a **troca de obra** não conta.

---

## A remuneração passou a sair impressa, com a mesma conta da tela

**Data:** 2026-09-18

A conta de cada pessoa — dias pagos, diária, salário, gratificação, auxílio,
bruto, desconto e o que resta a receber — sai agora num **relatório de
remuneração** em PDF, de uma obra ou da empresa inteira, com o total de cada
obra e o da empresa — `dominio.md` §8.

**Não é uma segunda conta.** Cada linha vem do mesmo cálculo da tela e do
recibo, e o teste compara os dois campo a campo: o papel não tem como dar um
centavo diferente.

**Ninguém some.** Quem está fora do cálculo, quem está sem valor de diária e
quem é pago em outra obra aparecem pelo nome, cada um com o seu motivo — e
uma pessoa sem diária não impede o relatório de sair, porque essa lista é
justamente o que o escritório precisa ver inteira. Gratificação zerada diz se
foi perdida ou se o regime da pessoa não tem gratificação.

Quinzena aberta sai marcada como **prévia** em toda página.

---

## O fechamento passou a sair impresso, com o que merece atenção separado

**Data:** 2026-09-18

Fechar uma quinzena é conferir se ela está certa, e até agora essa conferência
era feita rolando a grade obra por obra. Agora sai um **relatório de
fechamento** em PDF — `dominio.md` §8 —, com o resumo da quinzena inteira, uma
tabela por obra (diárias, faltas, abonos, atestados, meias diárias e a
observação do período) e o total de cada obra no pé.

**O quadro de atenção é derivado dos fatos, não marcado à mão**: gratificação
perdida, entrada ou saída no meio da quinzena, troca de obra, pessoa sem valor
de diária, fora do cálculo e adiantamento em aberto. Nada disso é um campo que
alguém possa esquecer de preencher — é leitura do que já está lançado, então o
papel não pode discordar da tela.

**Sai de quinzena aberta também**, com os números do momento: o relatório é para
conferir *antes* de fechar, e exigir o fechamento para imprimi-lo inverteria a
ordem.

A observação do período aparece inteira, na linha da pessoa, e repetida embaixo
do nome dela no quadro de atenção.

---

## A quinzena ganhou espaço para o que o sistema não modela

**Data:** 2026-09-20

Empréstimo em folha, salário-família, um acordo pontual, a explicação de uma
falta: coisas que acontecem numa quinzena e que o sistema não tem campo para
guardar. Agora a grade da apuração tem uma coluna de **observação**, por pessoa
e por quinzena — `dominio.md` §9.

**Grava ao sair do campo, e só quando o texto mudou.** Apagar o texto apaga o
recado: observação em branco não é recado nenhum.

**Quinzena fechada não aceita**, como o lançamento: reabra para corrigir.

Ela não se confunde com as observações do cadastro, que falam da pessoa e valem
para sempre. Esta fala de uma quinzena, e sairá no relatório de fechamento
quando ele existir.

---

## O recibo passou a dizer de quem a pessoa recebeu

**Data:** 2026-09-19

O recibo dizia *"Recebi de Obra Rua Inventada"* — a obra, que não paga ninguém.
Agora há uma tela de **empresa**: nome, cidade e logo.

**O nome abre o texto** do recibo, e a obra passou a aparecer no corpo dele,
onde diz de onde vieram as diárias. **A cidade é a praça**, e fecha o documento
ao lado da data de emissão. **O logo**, quando houver, sai no alto do papel.

**Sem o cadastro da empresa não sai recibo**, e a recusa diz isso: um papel sem
o nome de quem paga é assinado sem se saber de quem se recebeu.

Os dados ficam no banco da instância — fora do Git, e dentro do backup. A
demonstração traz uma empresa inventada, com um **logo desenhado por código**:
arquivo de imagem versionado seria arquivo de dados, e logo de empresa de
verdade é dado real.

---

## As folhas de ponto saem em PDF, prontas para a obra assinar

**Data:** 2026-09-19

O papel que vai para o canteiro e volta assinado passou a sair do sistema —
`dominio.md` §8, e o primeiro documento da fila da rotina do escritório.

**Cada obra imprime a folha que ela usa.** A semanal traz um bloco por pessoa,
com uma célula por dia de segunda a sábado; a diária traz uma linha por pessoa,
com função e espaço para assinar. Obra de folha semanal recusa imprimir a
diária, e vice-versa; obra que não usa folha recusa as duas.

**No painel**, uma data escolhida uma vez vale para todos os links: a folha de
cada obra, a semana inteira de uma obra diária, e o maço de todas as obras
ativas de cada tipo. Sem data, é a semana de hoje — ou hoje.

**Entra na folha quem estava na obra naqueles dias.** Quem chegou no meio da
semana assina os dias dele; quem saiu ou foi transferido antes assina na outra
obra.

**A obra ganhou o rodapé da folha** no cadastro: o recado que sai no pé do
papel, e em nenhum outro lugar.

---

## O cadastro de uma obra inteira se salva de uma vez

**Data:** 2026-09-19

Preencher diária e admissão de uma obra recém-cadastrada era abrir, editar e
salvar pessoa por pessoa — onde o erro de digitação entra. Agora a tabela do
cadastro tem um botão que **salva as linhas alteradas de uma vez**, e ele diz
quantas são antes de você clicar: enquanto nada mudou, ele mostra "Nada
alterado" e não faz nada.

**Só as linhas alteradas vão para o servidor.** Quem não foi tocado não é
reenviado.

**Se uma linha for recusada, a fila para nela** e a mensagem diz de quem é a
linha — as anteriores ficam gravadas, porque recomeçar do zero seria pior.

---

## A instância real ganhou backup e restauração, testados de verdade

**Data:** 2026-09-19

Era o último pré-requisito do uso real ([ADR 0013](docs/adr/0013-uso-real.md)):
com ele, **a instância real pode receber dado real**.

**`scripts/backup.sh`** grava o banco inteiro num arquivo com data e hora, fora
do repositório — em `~/backups/portagentecontrole`, ou onde `BACKUP_DIR`
disser; dentro do repositório é recusado. O arquivo só ganha o nome final depois
de conferido que se lê.

**`scripts/restore.sh`** substitui o banco pelo backup, com a API parada e numa
transação só: se falhar, nada muda. O schema é recriado do zero, para uma tabela
mais nova que o backup não impedir as migrações de subir. Num banco com dados,
exige autorização por escrito e guarda antes um backup do estado atual.

**A restauração foi feita, não suposta.** `scripts/test-backup.sh` sobe uma
instância descartável, faz o backup, apaga o volume, restaura e compara os dados
tabela por tabela — e roda no CI a cada PR.

Nada é agendado pelo sistema: o README mostra a linha de `crontab` para um
backup por dia.

---

## A troca de obra passou a ter data, e a quinzena continua sendo paga uma vez

**Data:** 2026-09-19

Trocar alguém de obra levava a quinzena inteira junto, inclusive os dias já
passados na obra antiga. Agora a tela de cadastro da obra tem **transferir para
outra obra a partir de um dia** — [ADR 0016](docs/adr/0016-troca-de-obra.md).

**Transferir não é sair.** O vínculo continua sem dia no meio, e a gratificação
não é tocada.

**Cada obra lança os seus dias.** A grade da obra antiga mostra a pessoa com os
dias da obra nova esmaecidos e sem clique, e vice-versa; lançar de uma obra um
dia em que a pessoa estava na outra é recusado, dizendo onde lançar.

**Um recibo só, na obra onde a quinzena terminou.** A conta soma os dias das
duas obras. A outra obra mostra "paga em …" no lugar do valor, e recusa o
recibo dizendo onde ele sai. O adiantamento é cobrado na obra que paga.

Quem foi transferido passa a aparecer no cadastro da obra nova. Uma quinzena
fechada não troca de obra: reabra antes.

---

## O vínculo passou a ter datas, e o sistema deixou de pagar quem não pertencia

**Data:** 2026-09-18

Até aqui o dia vazio valia presença para qualquer pessoa cadastrada: **quem
saiu continuava recebendo diária, e quem entrou no meio da quinzena recebia
desde o primeiro dia dela**. Agora cada pessoa tem **admissão**, e pode ter
**saída** e **readmissão** — [ADR 0015](docs/adr/0015-vinculo-com-datas.md).

**A admissão é obrigatória** ao cadastrar. Na tela de cadastro da obra, cada
pessoa tem as datas de admissão e de saída do vínculo atual; preencher a saída
e salvar registra que ela saiu, e quem já saiu ganha um campo para
**readmitir**.

**Dia fora do vínculo não paga**, e a grade mostra antes da admissão e depois
da saída como dias de ninguém, sem clique. **Quem entra no meio da quinzena
ganha a gratificação** pelos dias trabalhados; **quem sai no meio perde a da
quinzena** — a não ser que saia no último dia útil.

**A quinzena só mostra quem pertencia a ela**, e o fechamento só congela base
de quem pertencia.

**Datas não mexem no que já foi pago.** Uma saída ou correção que alcance dia
de quinzena fechada é recusada — reabra a quinzena primeiro —, e uma data que
deixaria um lançamento fora do vínculo também.

Uma migração deu a todo funcionário que já existia um vínculo aberto desde o
primeiro fechamento.

---

## O funcionário passou a ser cadastrado pela tela, e o dinheiro digitado deixou de sumir

**Data:** 2026-09-18

**Cadastrar alguém numa obra** é a última linha da tabela de funcionários, na
tela de cadastro da obra: nome, função, vínculo, observações, regime, diária e
auxílio. As mesmas colunas editam quem já existe. Com isto, **um banco vazio
chega a uma quinzena fechada sem SQL**: obra, gente, fechamento, lançamento,
fechamento e recibo, tudo pela tela.

**O vínculo existe** — com carteira, sem carteira, terceirizado, diarista ou
não informado. Não muda conta nenhuma: é a relação com a empresa, e não como a
pessoa é paga, que continua sendo o regime.

**Nome e função são obrigatórios, e o nome não se repete na obra.** Obra
inativa não recebe gente nova. A regra de que quem entra no cálculo precisa de
diária vale para cadastrar e para editar.

**Editar manda só o que mudou.** Um campo que não vem fica como estava — antes,
deixar de mandar a diária a apagava.

**O dinheiro digitado deixou de sumir.** Na tela de cadastro, `1.200,00` não era
entendido e virava diária ausente, ou auxílio R$ 0,00, sem aviso. No painel de
adiantamentos era pior: `1.200` era lido como 1,2, e o adiantamento de mil e
duzentos reais ia para o banco como **R$ 1,20**. Agora os dois campos entendem o
valor como o sistema o escreve, e o que não for valor em reais é recusado com a
frase que diz qual campo — [`retrabalhos.md`](docs/retrabalhos.md).

---

## A obra passou a ser cadastrada pela tela

**Data:** 2026-09-17

Até aqui, só o seed criava obra: um banco que começasse vazio ficaria vazio.
Agora o painel oferece **cadastrar obra** — nome, local, tipo de folha e como a
frequência chega — inclusive quando não há obra nenhuma ainda, que é o estado
do banco real no primeiro dia.

Na tela de cadastro de cada obra, os **dados da obra** se editam, e a obra se
**desativa e reativa**. Inativa, ela sai do painel e vai para uma lista
separada, sem perder fechamento, recibo ou histórico.

**Duas obras não têm o mesmo nome**, sem ligar para maiúsculas ou espaços.

**Obra com funcionário cadastrado não se desativa.** O dia vazio vale presença,
e desativar com gente cadastrada deixaria essa presença correndo numa obra que
saiu do painel.

O identificador da obra sai do nome — `obra-rua-inventada` — e não muda quando
ela é renomeada: link enviado continua abrindo a mesma obra.

---

## Fechar a quinzena passou a ser a revisão, e a conferência por obra saiu

**Data:** 2026-09-17

A quinzena agora é vivida na tela como no escritório: a exceção se lança quando
acontece, o cadastro muda quando muda, e a revisão é no fim —
[ADR 0014](docs/adr/0014-fechar-e-a-revisao.md).

**Dia útil sem lançamento é presença desde o primeiro dia.** Antes era
"pendente" até alguém conferir a obra. Enquanto a quinzena está aberta, a grade
e os valores são **prévia**, e a tela diz isso.

**Mudar o cadastro alcança a quinzena aberta.** A diária, o regime e o auxílio
só congelam no fechamento. Quinzena fechada continua sem se mover com aumento
nenhum.

**Não se fecha antes do último dia.** Dia que ainda não chegou não paga nada, e
fechar antes deixaria esses dias sem pagar. A recusa diz quantos faltam.

**Fechado reabre.** Para corrigir lançamento ou cobrança, com aviso de que os
recibos já emitidos podem deixar de bater. A diária congelada no fechamento
continua valendo na quinzena reaberta.

**O recibo sai também com a quinzena aberta**, com a primeira linha dizendo que
é prévia — na tela e no PDF.

**Não existe mais conferir obra.** O botão, o selo "conferida / a conferir" no
painel e a rota saíram, e a tabela foi removida por migração.

---

## A apuração abre num fechamento que acabou de ser criado

**Data:** 2026-09-17

Um fechamento criado pela tela não mostrava a grade antes de a obra ser
conferida: a apuração exigia a base de remuneração de cada pessoa, e quem
congela a base é justamente a conferência, que vem no fim. Criar e abrir
funcionavam; lançar e conferir, não.

Agora a grade abre sem base nenhuma, que é o estado normal de uma quinzena
recém-aberta. **Quem precisa da base é o preço**: o cálculo e o recibo
continuam recusando obra não conferida, com a mesma mensagem de antes.

O que deu errado, e por que o seed escondia, está em
[`retrabalhos.md`](docs/retrabalhos.md).

---

## O sistema ganhou uma instância real, que não apaga o banco

**Data:** 2026-09-16

Até aqui, subir o sistema era subir a demonstração: o banco era apagado e
semeado a cada partida, o "hoje" ficava parado em 26/08 e a senha estava à
vista. Para o uso real ([ADR 0013](docs/adr/0013-uso-real.md)) existe agora
outra configuração, `docker-compose.production.yml`, e ela **nunca semeia** —
não por uma variável desligada, mas porque o script de partida dela não tem a
linha do seed.

**Ela não divide nada com a demonstração.** Nome de projeto e volume próprios:
com o mesmo nome, um `docker compose up` da demonstração semearia por cima do
banco real, e com autorização, porque o `docker-compose.yml` a carrega por
escrito.

**Ela recusa subir com o que é da demonstração**, e diz qual foi o engano: sem
senha, com `DEMO_TODAY`, com `SEED_APAGA_TUDO` ou sem fuso.

**O fuso era um erro esperando o primeiro uso.** O container roda em UTC, e o
"hoje" do sistema virava às 21h de Brasília: depois desse horário, a tela
trataria amanhã como hoje. A demonstração nunca mostrou isso porque tem o dia
fixo. Medido antes de corrigir — o mesmo instante dá dia 17 sem fuso e dia 16
com `TZ=America/Sao_Paulo` —, e conferido na instância subida às 21h55.

**Só responde na própria máquina.** O Postgres e a API não publicam porta, e a
tela publica só em `127.0.0.1`. Pelo IP da rede, não abre.

---

## O cadastro de remuneração passou a ser editável

**Data:** 2026-09-07

Regime, diária e auxílio vigentes só eram escritos pelo seed. Agora têm tela
própria, por obra — e ela existe tanto para editar quanto para **dizer o que a
edição não faz**.

**Mexer no cadastro não move quinzena já conferida.** É o motivo inteiro de a
base ser congelada, e quem edita precisa saber disso antes de editar, não
depois: a tela diz em voz alta, e um teste afirma ponta a ponta — muda-se a
diária de R$ 163,50 para R$ 999,00 e o valor a receber da quinzena fechada não
se move um centavo.

**Ausente atravessa como ausente.** Campo vazio vira `null`, e não zero: zero
afirmaria que a pessoa ganha nada por dia, que é outra coisa. O campo mostra
"sem diária" como marca-d'água, não `R$ 0,00`.

**Quem entra no cálculo precisa de diária, e a recusa é aqui.** Sem ela a
quinzena não fecharia — e é melhor recusar no cadastro, onde dá para corrigir,
do que no fechamento. Deixar sem diária só é aceito para quem está fora do
cálculo, onde é o estado normal.

Com isto, **tudo o que a especificação descreve é alcançável pela tela**: criar
e abrir fechamento, lançar, abonar, conferir, fechar, registrar adiantamento,
cobrar parcela e editar cadastro.

---

## O adiantamento passou a ser registrado e cobrado pela tela

**Data:** 2026-09-07

A regra do adiantamento existia e não havia como tocá-la: o seed escrevia os
adiantamentos e as parcelas, e nenhum dos dois tinha tela. Agora tem.

**O que a tela existe para deixar claro é que cobrar é uma decisão**, e não uma
consequência de dever. Cada adiantamento mostra o total, o que já foi cobrado
antes, o que este fechamento cobra — **que pode ser nada** — e o que ainda
falta. O botão "não cobrar" existe justamente para isso: um fechamento em que o
escritório decide não descontar é um mês normal, e precisa ser alcançável em um
gesto.

**Uma parcela por adiantamento e por fechamento**, e mexer nela é mexer na mesma
linha. A decisão é do operador e ele pode mudá-la, então cobrar de novo troca o
valor em vez de somar outra cobrança.

**A recusa vem do domínio, e sobre o quadro inteiro.** Cobrar R$ 600,00 de um
adiantamento de R$ 900,00 que já teve R$ 500,00 cobrados é recusado — e a
parcela, sozinha, caberia. Quem sabe disso é o adiantamento inteiro, não a
linha nova.

O saldo continua sem existir como campo: a tela mostra o que a API derivou, e
não há coluna para ela ler nem para escrever.

---

## O fechamento passou a ser criado pelo sistema

**Data:** 2026-09-07

Não havia como criar um fechamento: o seed escrevia os dois que existiam, e
`NOT_OPENED` era um estado que nada alcançava — presente no enum, no domínio,
nos testes e nos rótulos da tela, e inatingível.

**Criar arrastou junto o motivo pelo qual não existia.** A especificação diz que
a conferência copia *"os valores vigentes no cadastro"*, e não havia cadastro: o
`Worker` tinha nome, obra e mais nada, e os valores só existiam já congelados.
Um fechamento novo nasceria sem base nenhuma, e a apuração recusaria.

**O que passou a existir:**

- **Cadastro de remuneração no funcionário** — regime, diária e auxílio
  vigentes. O cálculo nunca lê daqui: ele lê a cópia congelada, sempre.
- **A conferência congela a base a partir dele**, que é o que a documentação
  dela sempre disse e o que o seed fazia no lugar dela. Copia de quem ainda não
  tem base, nunca reescreve o que já foi congelado.
- **A diária pode estar ausente, e ausente não é zero.** Zero seria uma
  resposta — esta pessoa ganha nada por dia. Ausente é uma pergunta: o cadastro
  nunca teve o valor. O cálculo recusa e diz por quê, em vez de estimar. E é o
  estado normal de quem está fora do cálculo.
- **O ciclo inteiro:** criar → `NOT_OPENED` → abrir → `OPEN` → conferir por obra
  → `CLOSED`. Lançar em fechamento não aberto é recusado, com a mensagem
  dizendo o que fazer.

**Dois fechamentos não podem cobrir o mesmo dia**, e isso não é organização: é
dinheiro. O lançamento é único por pessoa e dia, então um dia coberto por dois
teria lançamento em um só — e o outro leria o dia como vazio, isto é, presença.
A pessoa seria paga duas vezes, e nada falharia.

**As datas são escolhidas, não calculadas.** Dois campos, não um seletor de mês:
uma quinzena pode começar em 31/08 e terminar em 11/09.

Razão e alternativas descartadas no
[ADR 0012](docs/adr/0012-o-ciclo-do-fechamento.md).

---

## O adiantamento passou a ser cobrado em parcelas

**Data:** 2026-09-07

Era um número por pessoa e por período, congelado na base. Agora é o que o
negócio tem: **valor cheio** registrado uma vez, e **parcelas**, cada uma
cobrada num fechamento escolhido.

**A cobrança nunca é automática.** Uma parcela existe porque alguém decidiu
cobrá-la ali. Fechamento sem parcela não desconta nada, e isso é um mês normal —
o modelo antigo não conseguia distinguir *"não devia nada"* de *"devia e ninguém
cobrou este mês"*.

**O saldo é derivado, e não existe coluna para ele.** É `total − cobrado`,
calculado toda vez. Saldo guardado é saldo que desencontra: no dia em que
alguém corrige uma parcela e esquece do saldo, os dois discordam e não há como
saber qual mente, porque os dois parecem dado bom.

O tipo recusa a soma das parcelas passar do total — sem isso o saldo ficaria
**negativo** em vez de errado em voz alta, e número negativo é fácil de formatar
e difícil de notar.

**O saldo viaja junto do número, até a tela.** Ele não muda o que a pessoa
recebe neste fechamento, e é por isso mesmo que precisa aparecer: é o que vai
mudar o das próximas. Aparece no aviso do valor a receber, ao lado da
gratificação perdida — e **inclusive para quem está fora do cálculo**, porque a
remuneração não ser calculada não faz a dívida deixar de existir.

**O recibo não mudou:** ele diz o que foi descontado agora, não a dívida futura.

Razão e alternativas descartadas no
[ADR 0011](docs/adr/0011-adiantamento-em-parcelas.md).

---

## O regime de remuneração passou a existir

**Data:** 2026-09-06

A especificação descreve o regime desde sempre e o código não tinha nada disso:
todo mundo recebia diária e gratificação. Agora são três, congelados na base do
período como a diária — e **eixo independente do vínculo**, que é a distinção
que a especificação faz questão de nomear: um terceirizado pode estar fora do
cálculo, e um registrado também.

| Regime | Efeito |
|---|---|
| `PROPRIO` | diária + gratificação |
| `SEM_GRATIFICACAO` | diária, e nunca a gratificação — nem no período limpo |
| `FORA_DO_CALCULO` | presença apurada, remuneração **não calculada** |

**`SEM_GRATIFICACAO` devolveu ao sistema um caso que a entrada anterior tinha
tirado dele.** Quando a gratificação virou valor único, "esta pessoa nunca teve
gratificação" sumiu da demonstração. Voltou, e com a distinção intacta:
`bonusForfeited` continua falso aqui, porque não há o que ter sido perdido.

**`FORA_DO_CALCULO` obriga a regra em letras miúdas** da especificação — *quem
está assim aparece marcado, nunca omitido*. Todos os valores saem zero, e
nenhum deles significa "ganhou nada": significam **ninguém fez esta conta**. A
distinção sobrevive até a tela, que mostra "fora do cálculo" e não `R$ 0,00`,
porque zero afirmaria que a pessoa não tem nada a receber — uma afirmação mais
forte do que a verdade.

**Não há recibo para quem não é calculado**, pelo mesmo motivo: um papel com R$
0,00 para assinar diria a mesma coisa, em documento. O maço da obra pula essas
pessoas em vez de falhar inteiro — o maço é uma pilha de recibos, e a apuração é
o relatório onde ninguém some.

Razão e alternativas descartadas no
[ADR 0010](docs/adr/0010-regime-de-remuneracao.md).

---

## A gratificação virou valor único do projeto

**Data:** 2026-09-06

Era campo por pessoa, e o seed sorteava valores diferentes — inclusive zero. No
negócio não varia: **R$ 30,00 por dia trabalhado, igual para todos**. O código
era mais geral que a regra, e cada campo que existe é um campo que alguém
precisa preencher certo.

**As duas coisas, e elas não brigam.** O valor é uma constante do domínio, então
ninguém escolhe quanto é — e continua sendo **congelado por período**, como a
diária. A constante é a origem no momento de congelar; o cálculo lê a cópia.

Isso importa porque uma constante lida ao vivo tem o defeito oposto ao campo: no
dia em que ela mudasse, toda quinzena já fechada passaria a somar diferente,
inclusive as assinadas. Congelar custa um campo que já existia — e o campo não
guarda uma escolha, guarda um fato datado: quanto o projeto pagava naquele
período.

**O atestado deixou de estar certo por acidente.** Ele paga a diária e perde a
gratificação **daquele dia** — não a da quinzena, que é o que a falta e a meia
diária fazem. Isso já era verdade por consequência da forma da fórmula; agora é
regra com teste próprio, porque o contraste entre perder um dia e perder a
quinzena é a distinção que separa atestado de falta.

**Efeito na demonstração:** a gratificação virou uma linha de verdade no recibo
— R$ 240,00 num total de R$ 1.548,00, em vez de um valor sorteado que metade das
pessoas não tinha.

Razão e alternativas descartadas no
[ADR 0009](docs/adr/0009-gratificacao-valor-unico.md).

---

## Meia diária virou status próprio, e zera a quinzena

**Data:** 2026-09-06

Meia diária era "um dia trabalhado menor": pagava metade da diária e gerava
metade da gratificação. No negócio é outra coisa — ela **não gera gratificação
nenhuma** e **zera a gratificação do período inteiro**, como a falta.

A diferença é de natureza, não de grau. Meia diária não é presença menor: é não
ter comparecido, e a gratificação premia ter comparecido à quinzena inteira.

**O que passou a existir:**

- **`HALF_DAY` como status do dia e tipo de lançamento**, e não `WORKED` com
  quantidade. Um valor chamado "trabalhou" que zera a gratificação por não ter
  trabalhado seria um tipo mentindo.
- **A gratificação passou a ser contada por dias inteiros.** Antes meia diária
  rendia metade dela; agora não rende nada — nem abonada, porque o abono tira a
  zeragem e mais nada.
- **Ela pode ser abonada, pelo mesmo gesto da falta.** A marca do ADR 0007 já
  estava no lugar certo.
- **Quem decide o que zera é a apuração, não o cálculo.** Cada dia diz se zera,
  e o cálculo lê a contagem. É o que permite a regra seguinte.
- **Meia diária de sábado não zera nada.** Nada era esperado ali: quem
  trabalhou metade de um sábado trabalhou a mais, não a menos. Só a apuração
  sabe disso, porque só ela sabe que dia da semana é.

**O `amount` do lançamento sumiu.** Com meia diária virando tipo próprio,
`WORKED` passou a ser sempre um dia inteiro — ele existe para o dia em que a
presença não é o padrão, que é o turno de sábado. Campo que sobra é campo que
alguém preenche errado.

Razão e alternativas descartadas no
[ADR 0008](docs/adr/0008-meio-dia-como-status.md).

---

## A falta pode ser abonada

**Data:** 2026-09-06

Uma falta zera a gratificação da quinzena inteira, e até agora **sem exceção
possível** — mais duro do que a empresa que o sistema modela. No negócio a falta
pode ser abonada, e o uso principal é **feriado**: um dia em que ninguém
trabalhou, todo mundo consta ausente, e nada disso deveria custar nada.

**O efeito é um só, e o limite está afirmado por teste.** Uma falta abonada não
zera a gratificação — e não faz mais nada. Não vira dia trabalhado, não
acrescenta diária, não mexe em auxílio, adiantamento nem contagem de dias
pagos. Continua sendo falta, aparecendo como falta e contando na coluna de
faltas. O teste compara uma falta abonada com uma não abonada e exige que todo
o resto seja idêntico, porque abono que faz mais do que isso é a forma óbvia de
errar aqui.

**Na tela**, o abono vem logo depois da falta no ciclo do clique — é o gesto de
quem acabou de lançar um feriado —, tem marca própria (`⊘` contra `—`) e a
coluna de faltas passa a dizer quantas são abonadas.

**A barreira que nasceu junto é o que vale mais.** A primeira versão passava em
todos os testes e produzia **zero** pessoas que mantivessem a gratificação por
causa do abono: a regra existia e o efeito dela não aparecia em tela nenhuma.
Um teste do seed passou a exigir que a demonstração contenha os três desfechos —
quem perdeu, quem manteve sem nada a abonar, e quem manteve só por causa do
abono. Regra que a vitrine não mostra é regra que ninguém acredita que existe.

Razão, o limite e as alternativas descartadas no
[ADR 0007](docs/adr/0007-o-abono.md).

---

## O fechamento passou a ser da empresa

**Data:** 2026-09-06

O período tinha obra: três obras produziam seis quinzenas, e *"a primeira
quinzena de agosto"* era três coisas diferentes que por acaso tinham as mesmas
datas. Agora o **fechamento é da empresa** — um intervalo escolhido uma vez,
dentro do qual todas as obras são apuradas — e o que acontece obra a obra é a
**conferência**, que ganhou tabela própria.

**O que isso passou a permitir dizer:** duas obras do mesmo fechamento em
estados opostos. Uma já lida, pagando os dias vazios como presença; a outra
ainda intocada, com todo dia vazio significando "ninguém olhou". É o caso comum
— o escritório passa pelas obras uma de cada vez — e antes era impossível de
representar. A demonstração passou a mostrar isso: na quinzena aberta, uma obra
conferida e duas não.

**O que passou a existir:**

- **`SitePeriod`, o fechamento visto de uma obra**, e é ele que o domínio
  manipula. As datas sozinhas não dizem o que um dia vazio significa, então
  nada lê ou precifica uma grade a partir do período cru.
- **O endereço carrega as duas chaves** — `/periodos/:id/obras/:id/apuracao` —,
  e o que é da empresa não leva obra: `/periodos/:id/fechamento`.
- **Fechar exige todas as obras conferidas, e a recusa nomeia quais faltam.**
  Recusa que não diz o que fazer a seguir é um beco sem saída com aparência de
  cuidado.

**O banco passou a recusar** dois fechamentos com o mesmo intervalo — o que
antes era impossível de exigir, porque seis períodos com as mesmas datas eram o
funcionamento normal.

Razão e alternativas descartadas no
[ADR 0006](docs/adr/0006-periodo-da-empresa.md).

---

## O dia vazio passou a ser presença

**Data:** 2026-09-06

Dia útil sem lançamento era falta. Passou a ser **presença** — e o que muda o
significado é um ato novo: a **conferência da obra**. Antes dela, todo dia
vazio é "ninguém olhou"; depois, dia útil vazio é "olhei, e o ordinário
aconteceu". Só a exceção é gravada.

**O que isso consertou.** A entrada anterior deste arquivo diz que uma falta
zera a gratificação da quinzena, e a regra está certa. O fato sobre o qual ela
incidia estava errado: como a falta era inferida do silêncio, e o seed apura até
25/08 enquanto o "hoje" da demonstração é 26/08, aquele único dia produzia uma
falta para **20 de 20 pessoas**. Nenhum recibo do sistema mostrava gratificação
— nem um. Agora 4 das 11 pessoas com gratificação na base a mantêm.

**O que passou a existir:**

- **A falta é lançada, nunca inferida.** Uma falta custa a gratificação de
  quinze dias, e um custo desse tamanho não pode nascer de ninguém ter chegado
  a digitar.
- **A conferência como ato próprio**, com rota própria. O cálculo recusa
  período não conferido, porque a base congela nesse instante; e fechar exige
  conferir antes, porque fechar sem conferir apura uma grade que ninguém leu.
- **O clique da tela inverteu junto.** Partia de "nada" e marcava presença;
  agora parte de presença e marca exceção — falta, atestado, meia diária, e de
  volta. O último passo apaga o lançamento. No fim de semana o ciclo é outro, e
  um clique não consegue pôr falta num sábado.

**A medida da inversão:** o seed caiu de centenas de lançamentos para **44**. A
tabela guarda exceção, e mais nada.

Razão, alternativas descartadas e o que ficou aberto — o abono, e o período que
ainda é da obra — no
[ADR 0005](docs/adr/0005-o-dia-vazio-e-presenca.md). Como o defeito apareceu
está em [`docs/retrabalhos.md`](docs/retrabalhos.md).

---

## A falta zera a gratificação do período

**Data:** 2026-09-06

A fórmula pagava a gratificação por dia trabalhado; a regra do negócio é que
uma falta zera a gratificação da quinzena inteira. Numa quinzena de dez dias
com uma falta, a diferença é entre R$ 90,00 e R$ 0,00 — e o número vai para um
recibo que alguém assina. A diária dos dias trabalhados continua sendo paga: a
falta custa a gratificação, não o salário.

Corrigir isso esbarrou num defeito escondido atrás dele. O domínio não sabia o
que é dia útil, então sábado e domingo sem lançamento contavam como falta —
cosmético enquanto a falta não custava dinheiro, fatal no instante em que
passou a custar. O fim de semana virou o quinto status do dia, e sábado
**trabalhado** continua contando: turno de sábado é coisa real em obra.

O motivo agora viaja junto com o número. `bonusForfeited` distingue "perdeu a
gratificação" de "nunca teve", que pelo valor são idênticos — as duas mostram
R$ 0,00. No recibo, a cláusula de gratificação simplesmente não sai.

Razão, alternativas descartadas e o que ficou em aberto — o **abono**, que é o
escape que o negócio tem e o código ainda não — no
[ADR 0004](docs/adr/0004-a-falta-zera-a-gratificacao.md). Como o defeito
apareceu está em [`docs/retrabalhos.md`](docs/retrabalhos.md).

---

## Fase 4 — O recibo em PDF

**Data:** 2026-09-05

O recibo sai pronto para assinar, e bate com o cálculo — que era o "pronto
quando" da fase.

**O que passou a existir:**

- **Um PDF por obra, com os recibos em sequência**, uma folha por pessoa. É
  assim que eles são impressos e assinados: um maço por obra, não um arquivo
  por pessoa. O recibo avulso também sai, para quando falta só um.
- **A tela leva ao PDF** — do maço da obra, na quinzena fechada, e do recibo
  individual, na folha aberta.

**O que ficou decidido:**

- **O PDF não calcula nada.** Ele mede e posiciona; todo valor impresso foi
  decidido antes, e o extenso vem pronto do domínio. Se este arquivo algum dia
  somar alguma coisa, o número do papel deixa de ser o número que os testes
  cobrem.
- **Fonte padrão, sem arquivo de fonte versionado.** As fontes embutidas do PDF
  falam WinAnsi, que cobre acento, cedilha e o sinal de multiplicação — tudo de
  que este recibo precisa. Fonte própria seria arquivo binário no repositório
  para ganhar nada.
- **`inline`, não `attachment`.** Quem confere quer ver antes de salvar.

---

## Fase 3 — A web

**Data:** 2026-09-05

`docker compose up` abre <http://localhost:5173> com o sistema cheio, e dá para
apurar uma quinzena inteira pela tela — que era o "pronto quando" da fase.

**O que passou a existir:**

- **Lançar e conferir na mesma tela.** Cada dia do período é uma célula e um
  clique lança: cheia, meia, atestado, nada. Separar as duas coisas obrigaria a
  conferir antes de poder lançar, que é a ordem errada — quem apura ainda não
  tem o que conferir.
- **O dia pendente aparece vazio, e não dá para clicar nele.** A tela não
  oferece o que a apuração recusaria: ninguém olha para amanhã.
- **Fechamento pela tela**, e o período fechado passa a mostrar o valor a
  receber de cada pessoa, com o recibo a um clique.
- **O recibo na tela**, com o valor por extenso vindo pronto do domínio. Ele
  nunca é escrito aqui: o momento em que o extenso é digitado ao lado da cifra
  por uma segunda mão é o momento em que os dois passam a poder discordar.

**O que ficou decidido:**

- **Uma origem só, por proxy**, em desenvolvimento e no compose. Sem isso o
  navegador exigiria CORS, que seria configuração de segurança existindo apenas
  para contornar um problema que este projeto não precisa ter.
- **A tela não decide regra nenhuma.** O que ela calcula sozinha cabe num
  arquivo — o nome de cada estado e o que um clique significa a seguir — e é o
  único com teste próprio. Todo o resto chega decidido da API.
- **Apagar lançamento é desfazer, não esconder.** O dia volta a não ter nada
  registrado, que é um estado com significado próprio; sem isso não haveria como
  corrigir um lançamento errado pela tela.

---

## Fase 2 — Persistência e API

**Data:** 2026-09-05

`docker compose up` num clone limpo entrega uma API respondendo com dados, sem
passo manual — que era o "pronto quando" da fase.

**O que passou a existir:**

- **Schema Prisma e a primeira migração**, com o banco espelhando o domínio:
  dinheiro em coluna de inteiro, dia de trabalho em `DATE`. O banco recusa por
  conta própria um segundo lançamento no mesmo dia para a mesma pessoa, que é a
  mesma regra da apuração — regra que mora num lugar só vale até alguém
  escrever na tabela à mão.
- **A base de remuneração guardada por período**, e não por funcionário. É o
  que impede a quinzena passada de mudar de valor depois de um aumento, e a
  demonstração tem alguém que recebeu aumento entre as duas quinzenas
  justamente para isso aparecer.
- **O seed determinístico**, código e semente fixa: três obras, vinte pessoas
  de nome inventado, uma quinzena fechada e outra apurada só até certo dia,
  para que os dias pendentes existam.
- **A API em Fastify**, expondo a fatia inteira: listar obras, apurar, lançar,
  fechar o período, calcular e emitir o recibo. Nenhuma regra mora nas rotas —
  elas carregam dado, chamam o domínio e devolvem o que voltou.

**O que ficou decidido:**

- **A data cruza a fronteira num lugar só, e sempre por UTC.** Lida com acessor
  de hora local, a coluna `DATE` do dia 30 volta como dia 29 a oeste de
  Greenwich; o teste roda em UTC+14 e em UTC−12 para provar que não anda.
- **Prisma 7.10.0, não a `latest`**, que hoje aponta para uma release
  candidate. A 7 tirou a URL do schema e passou a exigir driver adapter.
- **`DEMO_TODAY` fixa o "hoje" da demonstração.** O seed tem calendário fixo;
  sem fixar o hoje junto, a quinzena aberta cairia no passado e todo dia
  pendente viraria falta, escondendo a regra que a demonstração existe para
  mostrar. É o relógio injetável do domínio ganhando uso fora do teste.

**Barreira ativa:** o CI passou a subir Postgres, aplicar a migração, rodar o
seed e exercitar a API contra ele. Migração que não aplica deixa de ser
descoberta por quem clona.

---

## Fase 1 — O domínio, puro

**Data:** 2026-09-05

As regras existem, rodam em segundos e não sabem o que é um banco. Nenhuma tela
ainda, nenhum HTTP: é a fase que sustenta o argumento de que este domínio não é
CRUD.

**O que passou a existir:**

- **Dinheiro em inteiro de centavos, com tipo marcado**, e a formatação escrita
  à mão em vez de sair do `Intl.NumberFormat` — a saída do Intl depende dos
  dados de locale do runtime, e recibo que lê diferente em outra máquina é a
  falha que este projeto existe para evitar.
- **Dia de trabalho sem hora e sem fuso**, guardado como texto ISO. Não existe
  `Date` no domínio, e não existe relógio de sistema: o relógio é interface,
  injetado, e quem sabe o fuso da obra é a borda.
- **A apuração diária**, com o dia sem lançamento significando coisas opostas
  conforme o período — e um terceiro caso que a operação exige e o texto não
  citava: o dia que ainda não chegou continua pendente, porque ninguém olha
  para amanhã.
- **O cálculo**, com atestado pagando diária e não gerando gratificação. As
  duas contagens chegam separadas da apuração porque é o único ponto onde as
  duas regras incidem sobre o mesmo dia sem uma engolir a outra.
- **O recibo**, com o valor por extenso derivado do número. Quando o extenso é
  digitado ao lado da cifra, cedo ou tarde os dois discordam — e é o extenso
  que prevalece. Derivar um do outro elimina a classe inteira de erro.

**O que ficou decidido:**

- **Meio centavo sobe** — [ADR 0002](docs/adr/0002-arredondamento.md), com as
  três alternativas descartadas e o motivo de cada uma. A regra mora num lugar
  só, na única função do domínio que divide dinheiro.
- **Um dia rende uma diária ou meia, e nada mais**, resolvido por tipo e não
  por validação: lançar 2,5 num dia só não é rejeitado, é impossível de
  escrever.
- **Código, tipos, arquivos e comentários em inglês**; mensagem ao usuário em
  português.

**Barreira ativa:** a fronteira do ADR 0001 deixou de ser combinada e passou a
ser verificada — o lint proíbe o domínio de importar banco, HTTP, sistema de
arquivos e relógio, inclusive por `import type`, que é por onde o banco entraria
sem deixar rastro em tempo de execução.

---

## Fase 0 — Fundação

**Data:** 2026-09-05

Documentação e decisões antes da primeira linha de código. O projeto nasce com
escopo escrito, fronteira definida e a política de dados valendo desde o commit
inicial — não depois, quando já houvesse o que consertar.

**O que ficou decidido:**

- **TypeScript nos dois lados, com o domínio num pacote isolado** que não
  importa banco nem HTTP. O motivo, as alternativas descartadas e o que se paga
  por isso estão no [ADR 0001](docs/adr/0001-stack-e-fronteiras.md).
- **Escopo de uma fatia vertical** — apuração diária → cálculo → recibo. A
  tabela de fora de escopo no [roadmap](docs/roadmap.md) lista o que foi
  cortado e por quê.
- **Nenhum arquivo de dados versionado: o seed é código.** Resolve pela
  estrutura o risco de dado pessoal num repositório público, em vez de depender
  de vigilância. Ver [`docs/dados-ficticios.md`](docs/dados-ficticios.md).
- **Cada fato mora num lugar só**, e número que muda vem do CI, nunca de prosa.
  Seção 10 do [`CLAUDE.md`](CLAUDE.md).

**Barreira ativa:** `.githooks/pre-commit` bloqueia formato de dado e de
documento, segredo, e as pastas de dado e de saída que não se versiona.

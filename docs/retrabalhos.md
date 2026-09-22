# Retrabalhos

Registro do que deu errado: o que era, como apareceu, como foi resolvido e o que
impede de voltar.

Existe por dois motivos. O primeiro é prático: erro que não vira barreira volta.
O segundo é honestidade — todo projeto tem caminho torto, e um repositório que
finge que não teve parece trivial ou maquiado.

---

## Quando escrever uma entrada

**Só quando houve retrabalho de verdade:** código jogado fora, coisa errada
entregue, ou mais de meia hora perdida atrás de causa. Typo corrigido não entra.

Sem esse critério o arquivo vira ruído e morre no terceiro mês.

## A forma

Seis campos, nesta ordem, mais recente no topo.

```markdown
### <o sintoma, em poucas palavras>

**Quando** · fase, e o que aparecia
**A causa** · o que era de verdade
**Como apareceu** · o que fez notar
**A correção** · o que foi feito
**O que impede de voltar** · teste, lint ou tipo — com nome de arquivo
```

Dois campos costumam ser pulados e são justamente os que dão valor ao registro:

**"Como apareceu."** Quase todo relato começa na causa, que só se conhece
depois. O que interessa a quem lê é o caminho: apareceu porque um teste quebrou,
porque um número não bateu na conferência, ou porque alguém reclamou meses
depois. As três coisas dizem algo muito diferente sobre o sistema.

**"O que impede de voltar."** É a linha que transforma confissão em engenharia.
Sem ela, o texto diz *"eu erro"*. Com ela, diz *"eu erro, percebo, e fecho a
porta"*. Se não houver barreira possível, dizer isso — também é informação.

---

## Entradas

### O recibo escrevia "9,5 × R$ 10,00" ao lado de R$ 90,00

**Quando** · desde o #9, que criou o recibo, até 2026-09-22. O valor sempre
esteve certo; o que estava errado era o texto que explica a conta, e só numa
quinzena com meia diária abonada.

**A causa** · o rótulo da gratificação multiplicava o valor por dia pelos
**dias trabalhados**, e a conta multiplica pelos **dias inteiros
trabalhados**. Os dois só diferem quando há meia diária que não zera a
gratificação — a abonada —, que conta metade nos trabalhados e nada nos
inteiros. Sem abono, a meia diária zera a gratificação, a linha não sai, e o
defeito ficava escondido.

**Como apareceu** · ao montar "como chega ao valor" na ficha da pessoa (#99),
que precisou escrever a mesma conta. Escrevendo-a de novo, com os dias certos,
a diferença para o recibo ficou à vista. Nenhum teste do recibo tinha meia
diária abonada com gratificação.

**A correção** · o cálculo passou a dizer por quantos dias pagou a
gratificação (`bonusDays`), e o recibo e a ficha leem esse número em vez de
recontar. Um número só, dito por quem fez a conta.

**O que impede de voltar** · `packages/domain/test/receipt.test.ts`, "conta a
gratificação pelos dias inteiros, como a conta, e não pelos trabalhados":
meia diária abonada, R$ 10,00 por dia, rótulo "9 × R$ 10,00" e valor
R$ 90,00.

### O ADR 0024 dizia "não há CORS", e o servidor da tela autorizava a própria máquina

**Quando** · 2026-09-21, logo depois do merge do #80, que fechou a escrita
disparada por páginas de outra origem.

**A causa** · a barreira do #80 se apoia em o navegador perguntar antes de um
POST em JSON, e a instância não autorizar. O ADR 0024 afirmou que não havia
CORS configurado — e na API não há. Mas quem responde a pergunta é o servidor
da tela, que faz o proxy, e o Vite, por padrão, autoriza **qualquer origem
`localhost` ou `127.0.0.1`, em qualquer porta**. Uma página servida por outro
programa da própria máquina — um servidor de desenvolvimento, uma ferramenta,
um pacote comprometido — lia tudo e escrevia em JSON. Na instância real, com
`vite preview`, desde a primeira subida.

**Como apareceu** · na conferência ao vivo que o #67 ensinou a fazer: os gestos
passando pelo proxy de verdade. A pergunta prévia do navegador, simulada com
uma origem qualquer, voltou `204` com `Access-Control-Allow-Methods` — o que
não devia existir. Trocando a origem por `http://localhost:8080`, voltou também
`Access-Control-Allow-Origin`. O teste do #80 não via, porque fala com a API
direto, sem o servidor da tela no meio.

**A correção** · `cors: false` no `server` e no `preview` do Vite. A tela fala
com a API pela mesma origem e não precisa de CORS nenhum. O ADR 0024 ganhou uma
seção "Revisto em".

**O que impede de voltar** · `apps/web/test/vite-config.test.ts` confere que os
dois servidores da tela estão com CORS desligado; com a configuração anterior,
ele acusa `expected undefined to be false`. Continua sem existir o teste que
suba tela e API juntas e confira o que o navegador receberia — a mesma lacuna
anotada na entrada do #67, que agora tem dois casos.

**Revisto em 2026-09-21** · a lacuna fechou: `apps/web/test/end-to-end.test.tsx`
sobe a API e o servidor da tela de verdade, e pergunta a ele pela origem
`localhost:8080`. Com o CORS padrão do Vite recolocado, falha.

### Todo botão sem corpo parava com um erro em inglês

**Quando** · 2026-09-19, no primeiro uso da instância real: abrir a primeira
quinzena de verdade deu "Body cannot be empty when content-type is set to
'application/json'". O defeito estava na `main` desde a tela de apuração (#15).

**A causa** · a função que a tela usa para falar com a API mandava
`Content-Type: application/json` em **todo** pedido, com corpo ou sem. O
Fastify recusa um pedido que diz ser JSON e chega vazio. Todo gesto sem corpo
caía nisso: abrir, fechar, reabrir, arquivar e desarquivar fechamento,
desativar e reativar obra, e todo "apagar" — lançamento, parcela, lembrete,
movimentação, checkpoint, o desfazer do feriado.

**Como apareceu** · pela pessoa que usa, no primeiro dia. Nenhum teste passava
pelos dois lados juntos: os testes da tela falam com um servidor de mentira,
que aceita qualquer coisa, e os da API usam `inject` sem esse cabeçalho. As
conferências ao vivo, nos PRs, criavam e mudavam estado com `curl` — que também
não manda o cabeçalho — e só **olhavam** as telas, sem clicar. A demonstração
tinha os mesmos botões quebrados desde a fase 3.

**A correção** · o cabeçalho de JSON só vai quando há corpo.

**O que impede de voltar** · `apps/web/test/api.test.ts` confere o pedido como
ele sai — cabeçalho incluído —: sem corpo, sem "é JSON"; com corpo, com. Sem a
correção ele acusa o `application/json` em `/periodos/…/abertura`. O que ainda
não existe, e este caso mostra que falta, é um teste que clique na tela contra
a API de verdade; fica anotado aqui como lacuna conhecida.

**Revisto em 2026-09-21** · a lacuna fechou: `apps/web/test/end-to-end.test.tsx`
clica na grade e no botão Abrir, e os pedidos passam pelo `api.ts`, pelo
servidor do Vite e pela API de verdade, até o Postgres. Com o cabeçalho de JSON
recolocado nos pedidos sem corpo, o desfazer do lançamento e o botão Abrir
falham.

**Revisto em 2026-09-21** · a correção mudou de forma: a API passou a recusar
escrita que não chegue em JSON ([ADR 0024](adr/0024-escrita-so-em-json.md)),
e o botão sem corpo manda `{}` com o cabeçalho. O defeito daqui continua
barrado pelo mesmo arquivo de teste, agora pelo outro lado: nenhuma escrita sai
dizendo ser JSON com o corpo vazio.

### Desfazer o feriado pagava o dia a quem tinha faltado

**Quando** · 2026-09-18, na primeira versão de abonar a coluna inteira, antes de
entrar na `main`.

**A causa** · o desfazer lia só a marca de abono: falta abonada voltava a
presença, meia abonada voltava a meia. Mas a marca não diz **quem** abonou. Uma
falta de verdade que já estava no dia, abonada pelo gesto, voltava como
presença — um dia de salário para quem faltou. Uma falta abonada à mão, que não
paga o dia, também virava presença, que paga. A previsão do ADR 0007 — o gesto
se construiria "sem mudar o modelo" — só valia para abonar, não para desfazer.

**Como apareceu** · o teste de integração abona e desfaz um dia do seed e
compara a coluna antes e depois. O dia 20/08 tinha uma falta lançada para a
func-01, e ela voltou como `WORKED`. O código de domínio tinha sido escrito
com o limite anotado num comentário — "o desfazer também leva a falta abonada
de antes à presença" —, e foi o teste que mostrou que o limite era dinheiro.

**A correção** · o lançamento ganhou `columnMark`: `CREATED` quando o gesto
escreveu num dia vazio, `WAIVED` quando abonou o que havia. Desfazer apaga o
primeiro e tira o abono do segundo, e não toca em nada sem marca. Um clique à
mão apaga a marca.

**O que impede de voltar** · `packages/domain/test/column-waiver.test.ts`,
"desfazer devolve exatamente o que havia", que abona e desfaz uma coluna com um
lançamento de cada tipo e exige a coluna original; e em
`apps/api/test/api.test.ts` o teste do dia do seed exige a coluna **idêntica**
depois de desfazer, e outro confirma que o clique à mão depois do gesto
sobrevive ao desfazer.

### Quem trocou de obra saía duas vezes no relatório de fechamento

**Quando** · 2026-09-18, ao começar o fechamento mensal. O defeito estava na
`main` desde o relatório de fechamento (#55).

**A causa** · a apuração de cada obra traz a quinzena **inteira** da pessoa
transferida, com os dias passados na outra obra marcados como `elsewhere` — é o
que deixa a grade mostrar esses dias sem clique. O relatório lia os totais da
apuração, que somam todos os dias, marcados ou não. A pessoa aparecia nas duas
obras com as mesmas diárias e as mesmas faltas, e o total da empresa a contava
duas vezes: no seed, 20 pessoas numa quinzena que tem 19.

**Como apareceu** · o critério de pronto do mensal é bater com a soma dos
fechamentos do mês. Antes de escrever uma linha dele, conferir se os
fechamentos somavam direito mostrou o Tango Fulano com 8 diárias em cada obra.
O teste de integração do relatório não pegou porque comparava com a soma das
apurações por obra — que contam em dobro do mesmo jeito. O teste repetia o
erro em vez de medi-lo, e rodava só na quinzena sem troca de obra.

**A correção** · cada obra do relatório conta só os dias que foram dela, e a
empresa conta a pessoa uma vez, pelo identificador.

**O que impede de voltar** · `packages/domain/test/closing-report.test.ts`,
"quem trocou de obra dentro da quinzena", com a falta num lado e as diárias
repartidas; e o teste de integração em `apps/api/test/api.test.ts` passa a
somar a apuração dia por dia, sem os dias de outra obra, e a rodar **também na
quinzena aberta**, onde a troca está. Sem a correção ele acusa 20 pessoas onde
há 19.

### O dinheiro digitado virava outro número, ou nenhum

**Quando** · 2026-09-18, ao estender a tela de cadastro para o funcionário. O
defeito estava na `main` desde que a diária e o adiantamento passaram a ser
digitados pela tela (#37 e #38).

**A causa** · as telas convertiam texto em centavos com
`Number(texto.replace(',', '.'))`. Isso só entende `163,50`. O separador de
milhar, que é como o próprio sistema escreve dinheiro, quebrava de dois jeitos:
`1.200,00` virava `NaN`, que o cadastro tratava como diária **ausente** ou
auxílio **zero**; e `1.200` virava `1.2`, que o painel de adiantamentos
aceitava — um adiantamento de mil e duzentos reais gravado como **R$ 1,20**.
Nenhum dos dois caminhos avisava.

**Como apareceu** · lendo o código ao reaproveitar a conversão no cadastro de
funcionário. Não houve dado errado gravado: o sistema ainda não tem uso real.

**A correção** · uma conversão só, `apps/web/src/money-field.ts`, que entende o
valor como o sistema o escreve (`1.234,56`, `1234,56`, `150`), lê vazio como
ausente e **recusa** o resto com a frase que diz qual campo. O cadastro e o
painel de adiantamentos passaram a usá-la.

**O que impede de voltar** · `test/money-field.test.ts` afirma o separador de
milhar, o vazio como ausente e a recusa; `app.test.tsx` afirma, pela tela, que
`1.200` vira R$ 1.200,00 no adiantamento e que `mil` no auxílio é recusado sem
chegar à API. Os dois testes da tela falham contra o código anterior. E a
conversão existe num lugar só: campo de dinheiro novo usa `toCents`.

### A conferência travava a quinzena que ela deveria revisar

**Quando** · 2026-09-17, com a conferência por obra entregue desde o
[ADR 0005](adr/0005-o-dia-vazio-e-presenca.md) e refinada em dois ADRs depois.
Na `main`, com teste, CI verde e documentação.

**A causa** · o modelo veio da especificação e **nunca foi medido contra a
rotina de quem usa**. A conferência acontecia no meio do caminho: antes dela a
grade não mostrava presença, ela congelava a diária no instante em que
acontecia, não se desfazia, e fechado não reabria. Tudo coerente por dentro —
e errado para uma quinzena em que as coisas mudam até o fim.

**Como apareceu** · não foi teste nem medição. Foi o dono do produto, ao
planejar o uso real ([ADR 0013](adr/0013-uso-real.md)): a revisão é no fim, e
mudanças no meio precisam poder entrar no sistema. Os testes concordavam com o
código, porque os dois tinham saído da mesma especificação.

**A correção** · [ADR 0014](adr/0014-fechar-e-a-revisao.md). A conferência saiu
— tabela, rota, botão —, o dia vazio é presença desde o primeiro dia como
prévia, a base congela no fechamento, e fechado reabre mantendo a diária da
época. Foram jogados fora a tabela `Conference`, a rota de conferência e o
fluxo de tela construído em volta dela.

**O que impede de voltar** · não há teste possível para *"o modelo não serve a
quem usa"*, e isso fica dito. O que existe é de método: desde o ADR 0013 o
sistema tem uso real, e **regra que muda a rotina do operador se valida com
ele antes de virar ADR**, não depois de virar código. Nas perguntas que
precederam o ADR 0014, cada uma foi feita assim.

### O fechamento criado pela tela não abria a apuração antes da conferência

**Quando** · 2026-09-17, dez dias depois de criar e abrir fechamento pela tela
(#36). Na `main`, mergeado, com o CI verde, e com a documentação afirmando que
o ciclo inteiro era alcançável pela tela.

**A causa** · a leitura da grade exigia a **base congelada** de cada pessoa, e
recusava quem não tinha. Mas quem congela a base é a conferência, que vem no
fim: num fechamento recém-aberto, ninguém tem base, e isso é o estado normal. A
apuração respondia `400` — *"não tem base de remuneração congelada neste
período"* — e a tela não abria a grade onde se lança e se confere. O fluxo
**criar, abrir, lançar, conferir** parava no terceiro passo.

**Como apareceu** · não foi teste nem uso. Apareceu **lendo o código** ao
planejar o cadastro completo, que é justamente o caminho de um banco vazio até
um fechamento conferido. Confirmado com uma requisição contra o banco da
demonstração: criar respondeu `201`, a apuração respondeu `400`.

Ficou escondido pelo seed: ele congela a base de todo período que escreve,
inclusive nas obras que ainda não foram conferidas. A demonstração mostrava um
estado que o sistema, pelo próprio caminho, não consegue produzir — e os testes
de integração rodam sobre essa demonstração.

**A correção** · a base passou a ser opcional na leitura e exigida só onde há
preço: cálculo e recibo. Ali, a recusa de obra não conferida vem primeiro
(`Wages.requireConferred`), porque antes da conferência faltar base não é
defeito; depois dela, é, e a recusa diz de quem.

**O que impede de voltar** ·

1. `apps/api/test/api.test.ts`, *"abre a apuração de um fechamento criado pela
   tela antes de conferir"*: cria, abre, lê a grade, confere e calcula, sem nada
   do seed no caminho. Falha contra o código anterior;
2. o tipo: `WorkerTallyInput.base` é `WageBase | undefined`, então todo lugar
   que precisa do preço é obrigado pelo compilador a passar pela recusa;
3. o seed, que escondia o defeito: ele gravava base para obra não conferida,
   um estado que o sistema não produz. Resolvido junto com a entrada acima —
   hoje `seed-data.test.ts` afirma que o seed só grava o que o sistema alcança
   pelo próprio caminho. Teste de fluxo novo continua partindo de um fechamento
   criado pela API, não do seed.

### A regra certa foi aplicada ao fato errado, e zerou toda gratificação

**Quando** · 2026-09-06, logo depois de a gratificação passar a zerar o período
(entrada abaixo). Em produção na `main`, mergeada, com o CI verde.

**A causa** · a falta era **inferida do silêncio**: dia útil sem lançamento num
período aberto virava falta. A especificação do negócio diz o contrário — só a
exceção é gravada, e dia vazio vale presença. Enquanto a falta era só um número
exibido, a divergência não custava nada. No instante em que ela passou a zerar
a gratificação do período inteiro, passou a custar tudo.

O mecanismo era sistemático, não estatístico: o seed apura até 25/08 e o "hoje"
da demonstração é 26/08. Esse único dia sem lançamento produzia uma falta para
**20 de 20 pessoas**, em toda execução.

**Como apareceu** · não foi teste — os testes descreviam fielmente o
comportamento errado e passavam. Apareceu ao **medir**: rodar a fórmula sobre o
seed inteiro e contar quantas pessoas ainda tinham gratificação. A resposta foi
nenhuma, e um sistema em que uma parcela do salário nunca aparece não está
funcionando, está calado.

**A correção** · [ADR 0005](adr/0005-o-dia-vazio-e-presenca.md): o dia vazio
passou a ser presença, a falta passou a ser lançada, e a conferência da obra
virou o ato que autoriza o padrão. Depois disso, 4 das 11 pessoas com
gratificação na base a mantêm.

**O que impede de voltar** · três coisas, em ordem de força:

1. `attendance.test.ts` afirma que um período conferido sem lançamento nenhum
   produz **zero faltas** — a asserção que falharia contra o código anterior;
2. o tipo: `Periods.period` recusa período fechado que não foi conferido, então
   a combinação que pagaria uma grade não lida é impossível de escrever;
3. a lição de método, que é a mais cara: **este defeito não era pegável por
   teste**, porque o teste concordava com o código. Foi pego medindo o
   resultado agregado sobre o seed. Regra nova que mexe em dinheiro pede essa
   medição antes do merge, e não só uma suíte verde.

### A gratificação era paga por dia, e a regra é por período

**Quando** · 2026-09-06, com as fases 1 a 5 já fechadas. A fórmula calculava
`bonus = bonusPerDay × workedHalfDays`: uma falta custava a gratificação
daquele dia, e mais nada.

**A causa** · a regra do negócio nunca tinha sido escrita em lugar nenhum. A
gratificação premia ter comparecido à quinzena inteira, então uma falta zera as
duas semanas — não trinta reais. Sem a especificação à mão, a implementação
adotou a forma que *parece* certa, que é a proporcional.

**Como apareceu** · não foi teste nem erro em execução. Apareceu ao escrever
[`dominio.md`](dominio.md): pôr as regras no papel e conferi-las contra o
código, uma a uma. Nenhum teste podia ter pego — os testes descreviam
fielmente a fórmula errada.

**A correção** · [ADR 0004](adr/0004-a-falta-zera-a-gratificacao.md). E ela
esbarrou num segundo defeito que estava escondido atrás do primeiro: o domínio
não tinha noção de dia útil, então sábado e domingo sem lançamento contavam
como falta. Isso já estava errado na tela — "Faltas: 5" para quem não faltou —
mas era cosmético enquanto a falta não custava dinheiro. Corrigir só a
gratificação teria zerado a de todo mundo, sempre: a regra certa aplicada ao
fato errado.

**O que impede de voltar** · três coisas, em ordem de força:

1. `wage.test.ts` afirma os dois lados do valor — nove dias trabalhados com uma
   falta pagam **R$ 0,00** de gratificação, e não R$ 90,00;
2. testes separados garantem que fim de semana e dia pendente **não** disparam
   a zeragem, que é como o defeito voltaria pela porta dos fundos;
3. `dominio.md` passou a existir. A causa real foi a regra não estar escrita, e
   é isso que o documento corrige — a seção 11 dele lista as divergências que
   **ainda** não foram decididas, para serem decididas em vez de descobertas.

### A fase 2 estava fechada na documentação e ausente da `main`

**Quando** · Fase 2, no merge do PR da API. O roadmap e o CHANGELOG na `main`
diziam fase fechada, e a `main` não tinha `server.ts`, rotas nem `Dockerfile`.
**A causa** · O PR foi aberto **empilhado** — com base noutro PR, e não na
`main` — para que o diff mostrasse só a API. Mergeado antes de o GitHub
reapontar a base, ele entrou na branch de baixo. Nada falhou: o merge deu certo,
para o lugar errado.
**Como apareceu** · Não apareceu no merge, que foi anunciado como bem-sucedido.
Apareceu na conferência seguinte, porque o marcador do roadmap na `main` ainda
estava na fase 2 — a documentação discordando do código foi o que denunciou.
**A correção** · O mesmo commit reaplicado sobre a `main`, sem conflito, num PR
próprio. Nada se perdeu: o trabalho estava na branch e no reflog.
**O que impede de voltar** · O job `base` do `.github/workflows/ci.yml` recusa
PR cuja base não seja `main`, e a seção 9 do `CLAUDE.md` passa a proibir PR
empilhado. A barreira é do CI, não da lembrança: o GitHub não avisa que a base é
uma branch de trabalho, e o merge para o lugar errado não parece erro nenhum.

### O pre-commit deixava passar nome com espaço, % ou acento

**Quando** · Fase 0, desde o commit inicial. O hook já estava ativo e o
`CHANGELOG.md` já o declarava "barreira ativa".
**A causa** · O hook tratava nome de arquivo como código: dividia o nome em
espaços, e o git escreve nome acentuado entre aspas e escapado
(`"apura\303\247\303\243o.csv"`), então nenhum padrão do `case` casava com a
extensão. Num projeto em português, sobre apuração, essa não é a exceção rara.
**Como apareceu** · Não apareceu em uso — apareceu numa leitura do repositório,
antes de existir código. Nenhum arquivo chegou a passar; o que passou foi a
afirmação de que a barreira funcionava.
**A correção** · [PR #1](https://github.com/JoseBaptistaSjr/PortAgenteControle/pull/1)
— `set -f`, `IFS` só de quebra de linha e `-c core.quotepath=false`.
**O que impede de voltar** · `.githooks/test-pre-commit.sh`, que afirma os três
nomes que escaparam e falha contra o hook anterior à correção. Roda no CI em
todo push e em todo PR — `.github/workflows/ci.yml`.

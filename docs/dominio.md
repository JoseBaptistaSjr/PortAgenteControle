# O domínio

Especificação das regras de negócio. É a entrada da fase 1 — o que
`packages/domain` precisa saber, sem decidir ainda como armazenar nem como
exibir.

Regras podem ser realistas. **Dado, não** —
[`dados-ficticios.md`](dados-ficticios.md).

---

## 1. A empresa e o ciclo

Uma construtora mantém frentes de trabalho (**obras**) espalhadas pela cidade.
Cada obra tem funcionários e um regime próprio de anotação de presença.

O trabalho do escritório é organizado por **fechamentos**: intervalos de datas
escolhidos por quem opera o sistema, dentro dos quais os lançamentos acontecem.
Não há calendário fixo embutido — o operador abre o período com as datas que
quiser.

### Fechamentos quinzenais

Dois por mês, e **não são iguais**:

| | O que carrega |
|---|---|
| **Primeira quinzena** | descontos de empréstimo em folha; eventualmente adiantamento |
| **Segunda quinzena** | salário-família; eventualmente desconto de adiantamento |

Exemplo de datas reais: primeira de 31/08 a 11/09, segunda de 14/09 a 25/09.
Note que a primeira quinzena de setembro **começa em agosto** — o período é do
operador, não do calendário.

### Fechamento mensal

Não recebe lançamento. Agrega o que as quinzenas já registraram no **mês do
calendário** — do dia 1 ao último —, e serve para relatórios, inclusive o da
cesta básica, que usa o mesmo mês. Quinzena que cruza a virada divide os dias
entre os dois meses. Decidido com o dono do produto em 2026-09-18, contra a
alternativa de juntar as quinzenas do mês —
[ADR 0017](adr/0017-cesta-basica.md).

### O ciclo de vida de um fechamento

```
    criar (datas escolhidas)
      ↓
    ABERTO ──────── lançamentos, cadastro e cobranças mudam à vontade;
      ↓             os valores são prévia
    fechar ──────── a revisão da empresa inteira, a partir do último dia;
      ↓             congela a base de remuneração
    FECHADO ─────── emissão de relatórios
      ↓        ↘
    reabrir     arquivar ── sai da lista do dia a dia; continua fechado
                  ↓         em tudo, e consultável
                desarquivar ─ volta para a lista, e só então reabre
```

Reabrir corrige a grade e as parcelas; a base congelada fica. **Arquivar** não é
um estado novo: é o fechado com o dia em que saiu da lista, e só o fechado se
arquiva ([ADR 0018](adr/0018-arquivar-fechamento.md)).

**Fechar é a revisão**, e é feita no fim: mudanças acontecem no meio da
quinzena e precisam poder ser feitas no sistema
([ADR 0014](adr/0014-fechar-e-a-revisao.md)).

---

## 2. Entidades

### Obra

| Campo | Valores |
|---|---|
| nome | texto |
| localização / endereço | texto |
| tipo de folha | `semanal` · `diaria` · `nenhuma` |
| tipo de controle de frequência | `interno_diario` · `encarregado_periodico` |
| ativa | sim / não |

O **tipo de folha** decide qual documento de ponto a obra gera — e `nenhuma` é
a obra que não imprime folha, porque a presença chega por outro caminho. O
**controle de frequência** descreve como a informação chega ao escritório:
apurada diariamente ali, ou informada em bloco pelo encarregado. Nenhum dos
dois muda regra da apuração.

**Duas obras não têm o mesmo nome**, comparado sem maiúsculas e sem espaços
sobrando: o mesmo nome digitado duas vezes é a mesma obra cadastrada duas vezes.

**Inativa sai do painel e não perde nada.** E **obra com funcionário cadastrado
não se desativa**: o dia útil vazio vale presença, e a presença dessa gente
continuaria correndo numa obra que ninguém mais vê.

### Funcionário

| Campo | Valores |
|---|---|
| obra | a do trecho atual do vínculo — ver abaixo |
| nome | texto |
| função | texto |
| tipo de vínculo | `com_carteira` · `sem_carteira` · `terceirizado` · `diarista` · `nao_informado` |
| observações | texto livre |
| data de admissão | data, obrigatória |
| data de saída | data, ou nenhuma enquanto o vínculo está aberto |
| valor da diária | monetário |
| regime de remuneração | ver abaixo |
| ativo | sim, enquanto houver vínculo aberto |

**O vínculo é um histórico.** Readmitir abre um trecho novo, e os antigos ficam
como estavam: uma quinzena fechada é apurada de novo a partir dessas datas, e
não pode mudar porque alguém voltou.

**A obra é de cada trecho.** Transferir a partir de um dia encerra o trecho na
véspera e abre outro na obra nova, sem dia no meio: não é saída, e não custa a
gratificação. Cada obra lança os dias em que a pessoa estava nela, e a
quinzena é paga uma vez só, na obra onde terminou —
[ADR 0016](adr/0016-troca-de-obra.md).

**Nome e função são obrigatórios**, e **duas pessoas da mesma obra não têm o
mesmo nome** — comparado sem maiúsculas e sem espaços sobrando. Obra inativa não
recebe gente nova. O vínculo começa `nao_informado`: melhor dizer que não se
sabe do que afirmar um vínculo que ninguém conferiu.

**Regime de remuneração** — e ele é **eixo independente do tipo de vínculo**.
O vínculo diz *que relação a pessoa tem com a empresa*; o regime diz *como ela
é remunerada*. Um terceirizado pode estar fora do cálculo; um registrado
também pode.

| Regime | Efeito |
|---|---|
| `proprio` | diária + gratificação |
| `sem_gratificacao` | diária, sem gratificação |
| `fora_do_calculo` | presença é registrada; remuneração não é calculada |

`fora_do_calculo` **não é erro de cadastro nem lacuna** — é marcação
deliberada, e quem está assim aparece no relatório marcado, nunca omitido.
Sumir com alguém seria o sistema esquecendo uma pessoa.

### Movimentação temporária

Uns dias em **outra obra, e de volta**: a pessoa foi emprestada para uma
concretagem e voltou. Fica registrado de quando a quando, para onde, por quê,
quem informou e a fonte — manual, folha assinada, encarregado ou ajuste.

É **registro, e só registro** — decisão do dono do produto, como no sistema
original. A obra do cadastro não muda, a grade não muda e a quinzena é paga onde
sempre foi. Quando a mudança é para valer, existe a **troca de obra**, que muda
o vínculo ([ADR 0016](adr/0016-troca-de-obra.md)).

A origem não se digita: é a obra em que o vínculo põe a pessoa, e ela precisa
estar lá em todos os dias da movimentação — uma movimentação que atravessa uma
saída ou uma troca de obra não descreve nada que tenha acontecido. Duas da
mesma pessoa não se sobrepõem.

**Onde a pessoa esteve** se consulta numa tela só: os trechos do vínculo e as
movimentações temporárias, pela data.

### Checkpoints de encarregado

Nas obras em que a frequência chega pelo encarregado, a informação vem de
terceiros, em momentos certos da quinzena — a quinta da primeira semana, a da
segunda, o fechamento —, e pode chegar atrasada ou corrigida. Cada coleta fica
registrada na obra: a data, o tipo, os dias que cobre, **quem informou**, **quem
recebeu**, o resumo e observações.

A situação diz o que se fez com a informação: **pendente** quando chega,
**conferido** ou **descartado** depois. O "usado no fechamento" do sistema
original não veio: era da conferência por obra, que saiu no
[ADR 0014](adr/0014-fechar-e-a-revisao.md). Descartar é para o que não serviu;
apagar, para o que foi registrado errado.

É **registro**, como no original: um checkpoint não lança dia, não calcula valor
e não fecha nada.

### Apelidos

Obra e funcionário podem ter **apelidos** — o nome como ele é falado: "Tião",
"a da esquina". Servem para achar pela busca, que olha o nome e os apelidos
juntos, sem acento e sem caixa.

**Dois cadastros não podem ter o mesmo apelido**, e um apelido não pode ser o
nome oficial de outro cadastro. Obra e pessoa dividem a mesma busca, então
dividem a mesma regra: uma busca que devolve duas coisas para um apelido não
achou nada. Apelido igual ao próprio nome é recusado, porque não acrescenta
nada.

---

## 3. Apuração diária — a regra mais sutil do sistema

O dia de trabalho tem quatro status:

| Status | Conta para salário | Conta para gratificação |
|---|---|---|
| `OK` | 1 dia | sim |
| `ATESTADO` | 1 dia | **não** |
| `MEIO_DIA` | 0,5 dia | **não**, e zera o período |
| `FALTA` | 0 | **não**, e zera o período |

**Só a exceção é gravada.** A grade do funcionário no período é **derivada**,
nunca armazenada: dia útil sem lançamento vale `OK` por padrão.

### Presença desde o primeiro dia, e a revisão no fim

O dia útil sem lançamento vale `OK` **desde que a quinzena abre**, sem ato
nenhum antes. Enquanto ela está aberta, essa presença é **prévia**: quem apura
lança a exceção quando ela acontece, e a grade mostra o resto como presente.

Dia que ainda não chegou não vale nada — nem presença, nem falta.

### Fora do vínculo

Antes de tudo, inclusive de um lançamento, vem o vínculo:

| Dia | Paga diária | Zera a gratificação |
|---|---|---|
| antes da admissão | não | não |
| depois da saída | não | **sim, se for dia útil** |

**Quem entra no meio da quinzena ganha a gratificação** pelos dias trabalhados;
**quem sai no meio perde a da quinzena**. Quem sai no último dia útil trabalhou
a quinzena inteira e mantém. Dia fora do vínculo não recebe lançamento, e mudar
as datas não pode mover um dia de quinzena fechada —
[ADR 0015](adr/0015-vinculo-com-datas.md).

**Fechar a quinzena é o que torna a prévia definitiva.** É a revisão da
empresa inteira, feita a partir do último dia, e é também o que **congela a
base de remuneração** (seção 4).

> Até 2026-09-17 havia uma **conferência por obra** antes disso: sem ela o dia
> vazio não valia nada. Saiu porque travava o que acontece no meio da quinzena
> — [ADR 0014](adr/0014-fechar-e-a-revisao.md).

### Afastado, férias e sumido

Períodos da pessoa, com início e fim — o fim pode ficar em aberto enquanto
ninguém sabe. Nos dias **sem lançamento** dentro de um período, o dia é o
estado do período, e não presença: é a exceção à regra do dia vazio
([ADR 0020](adr/0020-afastado-ferias-sumido.md)). O dia lançado à mão vence o
período.

| Estado | Paga a diária | Zera a gratificação | Tira a cesta |
|---|---|---|---|
| **afastado** | não | não | sim |
| **férias** | não | não | não |
| **sumido** (sem informação) | não | **sim**, em dia útil | sim |

O sumido continua sumido até alguém decidir, e aparece no quadro de atenção do
relatório de fechamento. Um período não alcança quinzena fechada: para isso,
reabre-se a quinzena. Dois períodos da mesma pessoa não se sobrepõem.

### Abono

Um dia de `FALTA` ou `MEIO_DIA` pode ser marcado como **abonado**. O abono tem
**dois efeitos**, e os dois pelo mesmo motivo — ele é quase sempre feriado:
impede aquele dia de zerar a gratificação do período, e impede aquele dia de
tirar a cesta básica (seção 7, [ADR 0017](adr/0017-cesta-basica.md)).

**O que o dia abonado paga depende de quem é a pessoa** — decisão do dono do
produto em 2026-09-19:

| Quem | Falta abonada | Meia diária abonada |
|---|---|---|
| regime **próprio** e **com carteira** | a diária inteira | a diária inteira |
| todos os outros — sem gratificação, terceirizado, sem carteira, diarista | nada: um dia a menos | meia diária, como sem o abono |

Em nenhum caso o dia abonado ganha a gratificação daquele dia: ela premia o dia
trabalhado. E para ninguém ele zera a gratificação da quinzena. O vínculo que
vale é o **congelado** no fechamento, como a diária (seção 4).

Ele **não** transforma o dia em `OK` e **não** altera nenhum outro valor.

**O feriado se abona de uma vez.** Na quinzena aberta, um dia útil de uma obra
inteira se abona num gesto: quem não tem lançamento fica com falta abonada, e
falta ou meia diária ficam abonadas; atestado e trabalho lançado não mudam.
**Desfazer devolve exatamente o que havia**, porque cada lançamento guarda o
que o gesto fez com ele — criou, ou abonou. O que foi clicado à mão, antes ou
depois, não é do gesto, e o desfazer não toca.

---

## 4. Base de remuneração congelada

Enquanto a quinzena está aberta, o cálculo lê o **cadastro como ele está**, e a
conta é prévia: uma diária mudada no meio da quinzena alcança a quinzena.

Quando a quinzena é **fechada**, os valores vigentes no cadastro de cada
funcionário são **copiados** para ela: valor da diária, regime, auxílio, a
gratificação do projeto e o **vínculo** — que decide se o dia abonado é pago
(seção 3). Dali em diante o cálculo dela lê a **cópia**, nunca o
cadastro atual — inclusive se ela for reaberta para correção: a cópia fica, e
fechar de novo só copia de quem ainda não tinha.

**Por quê:** quem recebe aumento não pode ver a quinzena passada mudar de
valor. Sem o congelamento, todo relatório histórico seria recalculado com os
valores de hoje — e um recibo já assinado deixaria de bater com o sistema.

Se o valor da diária estiver ausente no momento do congelamento, a base guarda
**ausente**, não zero. O cálculo então **recusa** e diz por quê; nunca estima.

---

## 5. A fórmula

```
dias contados  = dias OK + dias ATESTADO + 0,5 × dias MEIO_DIA
                 + (só regime próprio com carteira)
                   dias FALTA abonados + 0,5 × dias MEIO_DIA abonados
salário        = diária congelada × dias contados
gratificação   = 30 × dias OK
                 zerada no período inteiro se houver
                 FALTA ou MEIO_DIA não abonado
auxílio        = valor fixo congelado para o período
descontos      = parcelas de adiantamento cobradas neste fechamento

total bruto    = salário + gratificação + auxílio − descontos
```

Quatro pontos que parecem incoerência e não são:

**Atestado paga a diária e não gera gratificação.** O salário remunera o
vínculo; a gratificação premia assiduidade. Atestado é ausência legítima que
não é assiduidade.

**A gratificação zera o período inteiro, não o dia.** Uma falta na quinzena
custa a gratificação dos quinze dias, não trinta reais.

**A gratificação é valor único do projeto**, não campo de cadastro: 30 por dia
`OK`, igual para todos.

**Regime sem gratificação recebe só diária.** `sem_gratificacao` nunca soma a
parcela, mesmo com o período limpo.

### A fronteira

O número produzido é **bruto**, insumo para conferência humana. **Não** são
calculados: encargos, tributos, folha de pagamento oficial, rescisão e
salário-família — deste último cabe guardar a marcação, nunca o valor.

---

## 6. Adiantamentos

Um adiantamento é registrado com valor total e é cobrado em **parcelas**,
cada uma vinculada a um fechamento específico.

**A cobrança nunca é automática.** Só entra no desconto a parcela que o
operador decidiu cobrar naquele período. O saldo devedor é **derivado** das
parcelas cobradas, nunca armazenado — saldo guardado é saldo que desencontra.

---

## 7. Cesta básica

Relatório que diz quem está apto a receber a cesta ao fim do mês, avaliado
sobre o **mês do calendário**, com os dias de toda quinzena que encosta nele —
[ADR 0017](adr/0017-cesta-basica.md).

**Desclassifica:**

| Critério | Detalhe |
|---|---|
| vínculo | só `com_carteira` é elegível; terceirizado e sem carteira, não |
| falta | falta **não abonada** em dia útil |
| atestado | qualquer atestado no período |
| meio dia | meio dia **não abonado** em dia útil |
| afastado | qualquer dia do mês dentro de um afastamento |
| sumido | qualquer dia do mês dentro de um sumiço |
| admissão recente | admitido, ou readmitido, **depois do dia 10** do mês |
| saída no mês | saiu antes do último dia do mês — aparece, com a data, e não recebe |

**Não desclassifica:** ausência de informação no período. Quem não tem registro
nenhum é elegível — a regra pune ocorrência registrada, não silêncio.

**O abono poupa a cesta.** Falta e meio dia abonados não desclassificam: o
abono é quase sempre feriado, e um feriado não pode tirar a cesta de todo mundo.
A falta que conta é a mesma que zera a gratificação.

> **Meio dia desclassifica — decidido em 2026-09-16 pelo dono do produto.** No
> sistema original ele não desclassificava. Como zera a gratificação por ser
> ausência não abonada, passa a pesar na cesta como a falta. O
> [ADR 0017](adr/0017-cesta-basica.md) registra essa decisão e as outras da
> cesta.

---

## 8. Documentos gerados

| Documento | Quando |
|---|---|
| Folha de ponto **semanal** | obras de tipo `semanal`; segunda a sábado, com campo de assinatura por dia |
| Folha de ponto **diária** | obras de tipo `diaria`; um dia, uma assinatura |

**Quem entra na folha** é quem estava na obra em algum dia dela: quem chega no
meio da semana assina os dias dele, e quem saiu ou foi transferido antes assina
na outra obra. A folha é papel em branco — não sabe de fechamento nem de
lançamento — e leva o **rodapé** da obra no pé.
| Relatório de fechamento | por fechamento, com faltas, atestados e observações |
| Relatório mensal | agrega as quinzenas no mês do calendário, com a cesta de cada pessoa |
| Relatório de cesta básica | elegíveis e não elegíveis, com motivo |
| Relatório de remuneração | a fórmula da seção 5, por funcionário |
| **Recibo** | um por funcionário, em PDF, agrupado por obra, três por folha |
| **Recibo manual** | o valor digitado por pessoa, sem apuração, com a data de recebimento; gratificação em recibo próprio, só do regime próprio |

### O relatório de fechamento

Uma folha por empresa e fechamento, não por obra: o resumo do período inteiro em
cima, uma tabela por obra — diárias, faltas, abonos, atestados, meias diárias e
a observação do período —, o total de cada obra no pé dela, e o **quadro de
atenção** no fim.

O quadro reúne quem precisa de um olhar antes de o dinheiro sair, e cada motivo
é **derivado do que está lançado**: gratificação perdida, entrada ou saída no
meio da quinzena, troca de obra, pessoa sem valor de diária, fora do cálculo,
adiantamento em aberto, e quem esteve afastado, de férias ou sumido. Não existe marcação manual — um campo que alguém
preenche é um campo que alguém esquece, e aí o papel discorda da tela.

Quem trocou de obra na quinzena aparece nas duas, cada uma com **os dias que
foram dela**; no resumo da empresa, a pessoa conta uma vez.

Sai de fechamento **aberto** também, com os números do momento: ele existe para
conferir antes de fechar.

### O relatório de remuneração

A conta da seção 5, pessoa por pessoa: dias pagos, diária, salário,
gratificação, auxílio, bruto, desconto do adiantamento e o que resta a receber,
com o total de cada obra e, quando há mais de uma, o da empresa. Sai de uma
obra ou da empresa inteira.

**Não tem conta própria.** Cada linha é o mesmo cálculo da tela e do recibo — um
segundo jeito de somar os mesmos números seria uma segunda resposta.

O que ele acrescenta é **quem não foi calculado, e por quê**, pelo nome e em
separado: fora do cálculo é decisão, e falta de diária é pendência a corrigir
no cadastro — misturar as duas manda corrigir o que nunca esteve errado, ou
esconde o que está. Quem trocou de obra aparece na obra de onde saiu, dizendo
onde é pago, e só soma lá. Gratificação zerada diz o motivo: perdida por falta
ou meia diária, ou inexistente no regime.

Quinzena aberta sai marcada como **prévia** em toda página, e o pé repete a
fronteira da seção 5: é bruto, para conferência humana.

### O fechamento mensal

Uma folha por mês: o resumo em cima e uma tabela por obra — diárias, faltas,
abonos, atestados e meias diárias do mês, e a **cesta básica** de cada pessoa,
com o motivo de quem não recebe. As observações das quinzenas do mês saem
embaixo de cada pessoa, com a quinzena em que foram escritas.

Cada pessoa aparece **uma vez**, na obra onde terminou o mês, com o mês inteiro
dela — o mesmo lugar em que a cesta a põe. Quando as quinzenas cabem no mês, os
totais são a soma dos relatórios de fechamento delas.

### O recibo

Esqueleto fixo com quatro cláusulas opcionais:

```
                    RECIBO
                  R$ 1.500,00

RECEBI DE <EMPRESA> O VALOR DE R$ 1.500,00 (MIL E QUINHENTOS REAIS)
REFERENTE A 10 DIÁRIAS ENTRE OS DIAS 17/08/2026 A 28/08/2026.
   ├─ opcional: E O VALOR DE R$ 300,00 (TREZENTOS REAIS) COMO GRATIFICAÇÃO.
   ├─ opcional: E O VALOR DE R$ 50,00 (CINQUENTA REAIS) COMO AUXÍLIO.
   ├─ opcional: E TIVE UM DESCONTO DE R$ 340,00 (…) REFERENTE A UM
   │  ADIANTAMENTO SALARIAL.
   └─ com qualquer uma das anteriores: RESULTANDO NO TOTAL DE R$ 1.510,00 (…).

<CIDADE>, 28/08/2026
_______________________________
NOME DO FUNCIONÁRIO
```

**Quem emite é a empresa**, e não a obra: o nome dela abre o texto — *"Recebi
de …"* — e a cidade é a praça que fecha o documento ao lado da data de emissão.
O valor no alto é o que a pessoa leva, e o extenso dele está sempre no texto:
sozinho, quando só há diárias; no fecho, quando há mais de uma parcela.

**Três por folha A4**, como o recibo de papel que este substitui: o texto
corrido, sem a conta detalhada, que mora na tela e no relatório de
remuneração. Um recibo nunca é partido entre duas folhas. O aviso de que o
papel é de conferência vai uma vez por folha, no pé.

**O logo da empresa vai só no recibo de quem é do regime `proprio`**. Pelo
regime, e não pelo vínculo — decidido com o dono do produto em 2026-09-29.

**Três recusas obrigatórias, e uma marca:**

- **sem empresa cadastrada não há recibo** — o papel diria de quem a pessoa
  recebeu sem dizer de quem;
- **quem não é calculável não vira recibo** — `fora_do_calculo` e "sem diária"
  saem numa lista de pendências com o motivo. Recibo de R$ 0,00 é pior que
  recibo nenhum;
- **quinzena não aberta não emite** — não há apuração para virar recibo.

**Quinzena aberta emite como prévia.** A primeira linha do recibo, na tela e no
PDF, diz que a quinzena ainda está aberta e que os valores podem mudar até o
fechamento: uma prévia que parece definitiva é a que acaba assinada.

Número de diárias aceita meio: `2,5`.

---

## 9. Observações do período

Texto livre por funcionário e por fechamento, **uma por par**. É onde se
registra o que o sistema não modela: empréstimo, salário-família, acordo
pontual, explicação de uma falta.

Aparece **como coluna editável na grade da apuração**, que é onde se olha a
quinzena pessoa por pessoa, e sai no relatório de fechamento e no fechamento
mensal. Texto vazio não é observação em branco: é observação nenhuma, e o
sistema apaga o registro.

**Não se confunde com as observações do cadastro**, que falam da pessoa e valem
para sempre; esta fala de uma quinzena. O limite é de 500 caracteres — o que
precisa de mais espaço que isso precisa de outro lugar.

### A agenda

O outro lugar para o que o sistema não sabe: reunião com encarregado,
vencimento de contrato, entrega combinada. **Lembretes por dia**, vários no mesmo
dia, com até 200 caracteres — um lembrete é uma linha de agenda.

**Concluir não apaga**: compromisso cumprido é histórico útil, e continua na
agenda, marcado. Apagar é para o que foi anotado errado.

**O calendário não mostra dado do sistema.** Falta, atestado e fechamento têm
tela própria; repeti-los na agenda seria uma segunda leitura dos mesmos dados,
com o risco de as duas discordarem. A agenda mostra só o que alguém escreveu
nela.

---

## 10. Regras de dados e de datas

**Datas.** Entrada aceita `DD/MM/AA`, `DD/MM/AAAA` e `AAAA-MM-DD`; exibição
sempre `DD/MM/AAAA`. Dia de trabalho é data **sem hora e sem fuso**.

Na folha semanal, o início **deve ser segunda-feira** — o sistema bloqueia e
avisa, nunca ajusta em silêncio.

**Dinheiro.** Inteiro de centavos. As somas precisam fechar exatamente: o saldo
de um adiantamento quitado é zero, não `0,0000001`.

**Fim de semana.** Sábado e domingo não são dias úteis para o padrão `OK`.

---

## 11. Onde o código diverge desta especificação

Medido em 2026-09-06 contra `packages/domain`. Esta seção existe para as
divergências serem **decididas**, não descobertas depois num recibo.

> **Já resolvido:** a gratificação era paga por dia e agora zera o período
> inteiro com uma falta, e o fim de semana deixou de ser contado como falta —
> [ADR 0004](adr/0004-a-falta-zera-a-gratificacao.md).
>
> **Também resolvido, e esta seção não a listava:** o código lia dia útil sem
> lançamento como **falta**, e a seção 3 acima diz presença. Era a maior
> divergência de todas, e a única que a primeira redação desta seção deixou
> passar — porque foi escrita olhando as regras uma a uma, e esta não é uma
> regra, é o padrão sobre o qual todas as outras incidem.
> [ADR 0005](adr/0005-o-dia-vazio-e-presenca.md) inverteu o padrão, tornou a
> falta um lançamento e trouxe a conferência como ato próprio — que saiu depois,
> no [ADR 0014](adr/0014-fechar-e-a-revisao.md).

### 11.1 O abono — resolvido

O negócio permite marcar uma falta como **abonada**, e o único efeito disso é
impedir que ela zere a gratificação. Existe: uma marca no lançamento de falta,
com esse efeito e nenhum outro —
[ADR 0007](adr/0007-o-abono.md).

O limite é afirmado por teste, e não só escrito: uma falta abonada e uma não
abonada produzem salário, dias pagos, auxílio e adiantamento idênticos, e a
única diferença está na gratificação.

### 11.2 A gratificação era campo por pessoa — resolvido

Passou a ser **valor único do projeto**: R$ 30,00 por dia trabalhado, igual para
todos, numa constante do domínio que ninguém preenche. E continua **congelada
por período**, como a diária — a constante é a origem no momento de congelar, e
o cálculo lê a cópia, para que mudar o valor amanhã não reescreva quinzena já
assinada ([ADR 0009](adr/0009-gratificacao-valor-unico.md)).

### 11.7 O regime de remuneração — resolvido

Os três regimes existem, congelados na base do período como a diária, e como
eixo independente do vínculo ([ADR 0010](adr/0010-regime-de-remuneracao.md)).

`fora_do_calculo` levou junto a regra em letras miúdas: a pessoa aparece na
apuração **marcada**, a tela mostra "fora do cálculo" em vez de `R$ 0,00`, e não
há recibo — o maço da obra pula quem não tem o que assinar.

### 11.8 Não existia vínculo — resolvido

O vínculo existe, cadastrado pela tela, com os cinco valores da seção 2 — os
três da especificação, mais `diarista` e `nao_informado`, que o sistema
original já usava. Não muda cálculo nenhum; decide a elegibilidade à cesta
básica (seção 7), que ainda não existe. Não era o único campo da seção que
faltava — ver 11.9.

### 11.9 Não existiam admissão nem desligamento — resolvido

*Data de admissão* e *ativo*, da seção 2. **Esta mudava conta**, e passou
despercebida pela mesma razão que a do dia vazio: não é uma regra, é o limite
sobre o qual as regras incidem. Quem saiu continuava recebendo diária, e quem
entrou no meio da quinzena recebia desde o primeiro dia.

Hoje o vínculo é um **histórico de trechos com datas**, a admissão é
obrigatória, e dia fora do vínculo não paga — [ADR 0015](adr/0015-vinculo-com-datas.md).
*Ativo* é ter um trecho aberto; desativar e reativar são a saída e a
readmissão. A troca de obra com data veio depois, sobre o mesmo modelo
([ADR 0016](adr/0016-troca-de-obra.md)).

### 11.3 O adiantamento era um valor — resolvido

Passou a ser valor cheio com parcelas, cada uma cobrada num fechamento
escolhido, e o saldo derivado das parcelas — sem coluna em lugar nenhum
([ADR 0011](adr/0011-adiantamento-em-parcelas.md)).

As duas frases da seção 6 que o modelo antigo não conseguia dizer passaram a
ter forma: a cobrança não é automática (fechamento sem parcela não desconta
nada, e isso é normal), e o saldo é subtração, não campo.

### 11.4 Meio dia era quantidade — resolvido

O código modelava meio dia como `WORKED` com `halfDays`, e ele não zerava a
gratificação. Hoje é status próprio: paga meia diária, não gera gratificação e
zera a do período, como a falta — e pode ser abonado pelo mesmo gesto
([ADR 0008](adr/0008-meio-dia-como-status.md)).

Uma distinção que a resolução trouxe e a especificação não citava: **meia diária
de sábado não zera nada**, porque nada era esperado ali.

### 11.5 O período pertencia a uma obra — resolvido

`Period.siteId` amarrava o período a uma obra: três obras produziam seis
quinzenas. Hoje o fechamento é **da empresa**, com datas únicas —
[ADR 0006](adr/0006-periodo-da-empresa.md). A conferência por obra que nasceu
junto saiu depois, e o fechamento passou a ser a revisão da empresa inteira
([ADR 0014](adr/0014-fechar-e-a-revisao.md)).

### 11.6 Os documentos da seção 8 — resolvido

O código gerava só o recibo. Os outros estavam fora do escopo por decisão, e
entraram com o [ADR 0013](adr/0013-uso-real.md): hoje saem impressos as folhas
de ponto semanal e diária, o relatório de fechamento, o relatório de
remuneração, a cesta básica e o fechamento mensal, cada um descrito na seção 8.

Continuam fora: distinção entre primeira e segunda quinzena, empréstimo e
salário-família.

Os dois últimos também não existem no negócio como campo: são **texto livre**
na observação do período.

---

## 12. Escopo

Este arquivo diz o que o negócio faz, e a seção 11 diz onde o código ainda não
faz. **Onde o projeto está não se lê aqui** — mora nos checkboxes do
[roadmap](roadmap.md), que é a casa única desse fato.

Sete divergências da seção 11 foram resolvidas — o padrão do dia (ADR 0005), o
período da empresa (ADR 0006), o abono (ADR 0007), o meio dia (ADR 0008), a
gratificação (ADR 0009), o regime (ADR 0010) e o adiantamento (ADR 0011).
As que sobraram entraram no escopo com o [ADR 0013](adr/0013-uso-real.md), e
também estão resolvidas: a 11.8, o vínculo, e a 11.9, que mudava conta
([ADR 0015](adr/0015-vinculo-com-datas.md)); e a 11.6, os documentos da
seção 8, todos impressos.

**O fechamento inteiro é alcançável pela tela**: criar e abrir fechamento,
lançar, abonar, fechar, reabrir, registrar adiantamento, cobrar parcela e
editar o cadastro de onde a base é copiada. **E o cadastro também é**, desde
2026-09-18: obra e funcionário se criam e se editam pela tela, e um banco vazio
chega a uma quinzena fechada sem SQL. Esta seção dizia que tudo era alcançável
antes de ser verdade, até o uso real ([ADR 0013](adr/0013-uso-real.md)) obrigar
a começar de um banco vazio.

Duas coisas nasceram dessas resoluções e não estavam nesta seção, porque não
são divergências e sim trabalho que elas destravaram: **criar um fechamento**
com datas escolhidas pelo operador, e **abonar o dia de uma obra inteira num
gesto** — que é como o feriado funciona. As duas estão no roadmap.

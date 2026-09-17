# ADR 0014 — A conferência sai: fechar a quinzena é a revisão

**Data:** 2026-09-17
**Estado:** aceito
**Revê:** [ADR 0005](0005-o-dia-vazio-e-presenca.md) (a conferência como o
ato que autoriza o padrão), [ADR 0006](0006-periodo-da-empresa.md) (a
conferência por obra) e [ADR 0012](0012-o-ciclo-do-fechamento.md) (a base
copiada na conferência).

---

## Contexto

Até aqui, o dia útil sem lançamento só valia presença **depois** de alguém
conferir a obra. Antes disso ele era `PENDING` — *"ninguém olhou"*. A
conferência era por obra, não se desfazia, congelava diária, regime e auxílio
no instante em que acontecia, e fechar a quinzena exigia todas as obras
conferidas. Fechado, não reabria.

O modelo veio da especificação, e a especificação veio do sistema original.
Faltou medir contra o uso. Quando o uso real entrou
([ADR 0013](0013-uso-real.md)), o dono do produto descreveu como a quinzena
acontece de verdade: mudanças aparecem no meio dela e precisam poder ser
feitas no sistema, e a revisão de que está tudo certo é no fim — não um passo
no meio que trava o que vem depois.

Medido contra o código, o que estava engessado era:

1. **a conferência não se desfazia** — conferiu cedo, ficou conferido;
2. **ela congelava a base no instante em que acontecia** — uma diária mudada
   depois dela, com a quinzena ainda aberta, não alcançava a quinzena;
3. **antes dela, a grade não mostrava presença** — durante a quinzena, a tela
   não dizia o que ia ser pago;
4. **fechado não reabria** — um erro visto depois de fechar ficava fora do
   sistema.

## Decisão

### 1. Dia útil sem lançamento é presença, desde o primeiro dia

Sem ato nenhum antes. Enquanto a quinzena está aberta, essa presença é
**prévia**; o fechamento a torna definitiva. Dia que ainda não chegou continua
pendente, e fim de semana continua não sendo nada.

A falta continua lançada, nunca inferida — a regra 2 do ADR 0005 fica como
está.

### 2. A conferência por obra deixa de existir

Tabela, rota, botão e selo. **Fechar a quinzena é a revisão**, da empresa
inteira, e é feita no fim.

### 3. A base congela no fechamento

Enquanto a quinzena está aberta, o cálculo lê o **cadastro como ele está**: a
conta é prévia e acompanha qualquer mudança. Fechar copia diária, regime,
auxílio e gratificação para a quinzena, e dali em diante o cálculo dela lê a
cópia. Um aumento dado depois não mexe em quinzena fechada — o motivo do
congelamento continua inteiro; o que muda é o momento.

Uma quinzena fechada lista as pessoas cuja base ela congelou. Quem foi
cadastrado depois não aparece nela.

### 4. Não se fecha antes do último dia

Dia que ainda não chegou é pendente e não paga nada. Fechar antes do fim
deixaria esses dias sem pagar para sempre, então o sistema recusa e diz quantos
dias faltam. A regra mora no domínio: `Periods.refuseClosingBeforeTheEnd`.

### 5. Reabrir existe, e mantém a diária da época

Uma quinzena fechada pode ser reaberta para corrigir lançamento e cobrança. A
tela avisa antes que os recibos já emitidos podem deixar de bater. **A base
congelada fica**: reabrir não troca a diária de uma quinzena antiga, e fechar
de novo só congela quem ainda não tinha base.

### 6. Recibo de quinzena aberta sai, marcado como prévia

Na tela e no PDF, a primeira coisa escrita é *"PRÉVIA — a quinzena ainda está
aberta e os valores podem mudar até o fechamento"*. Quinzena não aberta não
emite recibo.

## Alternativas consideradas

**Manter a conferência, no fim da quinzena e desfazível.** Resolveria os itens
1 e 2, e era a recomendação. Descartada pelo dono do produto: com o fechamento
já sendo o ato do fim, a conferência por obra virava um segundo passo para
dizer a mesma coisa.

**Congelar a base na conferência, como antes.** Descartada: é o item 2 do
contexto, e é justamente a mudança no meio da quinzena que precisa alcançar a
quinzena.

**Recibo só de quinzena fechada.** A mais cautelosa, e a recomendação.
Descartada pelo dono do produto, que quer o recibo como prévia durante a
quinzena. O risco — uma prévia assinada como definitiva — fica coberto pelo
aviso na primeira linha, e não por recusa.

**Reabrir descongelando.** Faria a quinzena reaberta pegar o cadastro de hoje, e
um aumento dado em setembro entraria numa quinzena de julho. Descartada.

## Consequências

**Ganha-se:** a quinzena é vivida na tela como ela é vivida no escritório —
lança-se a exceção quando acontece, o cadastro muda quando muda, a conta
acompanha, e a revisão é no fim. Erro visto depois de fechar se corrige no
sistema.

**Paga-se:** a guarda que a conferência dava — *"ninguém paga uma obra que
ninguém olhou"* — passa a depender de quem fecha. Fechar é declarar revisada a
empresa inteira. O que sobra de proteção é o fechamento não acontecer antes do
último dia.

**E um risco que já existia fica maior:** sem admissão nem desligamento
(divergência 11.9), o dia vazio paga quem não pertencia à obra, agora sem ato
nenhum no caminho. É pré-requisito do uso real no ADR 0013, e continua sendo.

**O seed passa a gravar o que o sistema produz:** base só na quinzena fechada,
o aumento no cadastro e a diária antiga na base. O teste do seed afirma essas
invariantes, para um estado inalcançável não voltar a esconder defeito
(`docs/retrabalhos.md`).

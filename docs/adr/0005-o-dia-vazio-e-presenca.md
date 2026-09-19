# ADR 0005 — O dia vazio é presença, e a conferência é o que autoriza

**Data:** 2026-09-06
**Estado:** aceito — revisto em 2026-09-17, ver o fim
**Decide:** o que significa um dia útil sem lançamento, e quem decide isso.

---

## Contexto

Até aqui, dia útil sem lançamento num período aberto era **falta**. A falta era
inferida do silêncio.

A especificação do negócio diz o contrário, e com todas as letras
([`dominio.md`](../dominio.md) §3): *"só a exceção é gravada; dia útil sem
lançamento vale `OK` por padrão"*. Presença é o padrão, e o que se escreve é o
que fugiu dele.

As duas frases descrevem o mesmo dia e chegam a conclusões opostas. Enquanto
`absentDays` era só um número exibido, a divergência era barata. O
[ADR 0004](0004-a-falta-zera-a-gratificacao.md) tornou-a cara: a falta passou a
zerar a gratificação do período inteiro.

### O que a medição mostrou

Com a falta inferida do silêncio e a gratificação zerando o período:

| | Pessoas com gratificação na base | Perderam tudo |
|---|---|---|
| Antes desta decisão | 20 | **20 (100%)** |
| Depois | 11 | 7 (64%) |

Nenhum recibo do sistema mostrava gratificação. Nem um. E a causa não era a
regra do ADR 0004, que está certa — era o fato sobre o qual ela incidia.

O mecanismo era sistemático, não estatístico: o seed apura até 25/08, o "hoje"
da demonstração é 26/08, e aquele único dia sem lançamento produzia uma falta
para **20 de 20 pessoas**, em toda execução. O ADR 0004 diagnosticou o fim de
semana e o corrigiu; o defeito continuou, porque a causa era outra.

## Decisão

### 1. Dia útil sem lançamento, com a obra conferida, é presença

O padrão é presença. A ausência de linha na tabela não é lacuna: é a afirmação
de que nada fugiu do ordinário.

### 2. A falta é lançada, nunca inferida

`ABSENCE` entra como lançamento. Uma falta custa a gratificação de quinze dias,
e um custo desse tamanho não pode ser produzido por ninguém ter chegado a
digitar.

### 3. A conferência é o ato que vira a chave, e existe por si

`Period.conferred`. Antes dela, todo dia vazio é `PENDING` — *"ninguém olhou"*.
Depois, dia útil vazio é presença.

Sem esse ato, ler silêncio como presença pagaria a obra que o escritório
esqueceu de abrir. **A conferência é o que torna a ausência de dado legível**,
e é ela que autoriza o padrão. Por isso é rota própria — `POST
/periodos/:id/conferencia` — e não efeito colateral de outra coisa.

Duas consequências que caem junto:

* **o cálculo recusa período não conferido.** A base de remuneração congela na
  conferência; calcular antes seria precificar uma grade que ninguém leu;
* **fechar exige conferir antes.** Um período fechado é necessariamente
  conferido, e o tipo recusa a combinação impossível.

### 4. O clique da tela inverte junto

O ciclo partia de "nada" e marcava presença. Passa a partir de presença e
marcar exceção: falta → atestado → meia diária → volta a presente. O último
passo **apaga** o lançamento, porque só a exceção é gravada.

No fim de semana o ciclo é outro: nada é esperado ali, então o único
lançamento que significa alguma coisa é dizer que houve turno. **Um clique não
pode pôr falta num sábado** — custaria a gratificação da quinzena por um dia
que ninguém devia trabalhar.

## Alternativas consideradas

**Manter a falta inferida e corrigir só o seed.** O buraco de 26/08 some se o
seed apurar até hoje. Descartada porque conserta a demonstração e não o
sistema: qualquer dia que o escritório demore a lançar continuaria virando
falta paga com a gratificação de todo mundo.

**Inferir presença sem exigir a conferência.** Menos um conceito, menos uma
rota. Descartada porque é a versão perigosa da mesma regra: uma obra que
ninguém abriu pagaria a quinzena inteira a todos, e o erro sairia num recibo
assinado. É exatamente o que a especificação previne ao chamar a conferência
de ato central.

**Gravar presença *e* exceção, marcando o dia conferido.** Mantém a tabela
explícita. Descartada porque é uma linha por pessoa por dia para dizer que o
ordinário aconteceu — e a linha que faltasse voltaria a ser indistinguível do
dia que ninguém olhou, que é o problema de origem.

## Consequências

**Ganha-se:** a gratificação volta a existir — 4 das 11 pessoas com
gratificação na base a mantêm, contra nenhuma antes. O seed caiu de centenas de
lançamentos para **44**, que é a medida da inversão: a tabela guarda exceção, e
mais nada.

**Paga-se:** o argumento central do README muda de redação. *"Olhei e não houve
nada"* passa a significar presença, e não falta. A tela da apuração fica quase
vazia numa quinzena normal — o que é o ponto, mas é uma captura de tela menos
vistosa.

**Fica em aberto:** o período continua sendo da obra (`Period.siteId`), então a
conferência mora no período em vez de numa tabela de (fechamento, obra). É a
divergência 11.5 do [`dominio.md`](../dominio.md), e é o próximo trabalho.

**Também em aberto, e mais urgente:** o **abono** continua não existindo. Uma
falta lançada zera a gratificação sem exceção possível. A inversão reduziu
muito quantas faltas existem, mas não deu escape a nenhuma.

---

## Revisto em 2026-09-17

A regra 1 continua valendo, e ficou mais larga: **dia útil sem lançamento é
presença desde o primeiro dia**, sem ato nenhum antes. A regra 2 — a falta é
lançada, nunca inferida — fica como está.

A regra 3 saiu. A conferência não é mais o ato que autoriza o padrão: enquanto a
quinzena está aberta a presença é prévia, e o fechamento, no fim, é a revisão
que a torna definitiva. O motivo, medido contra o uso real, está no
[ADR 0014](0014-fechar-e-a-revisao.md).

## Revisto em 2026-09-19 — a exceção do período

O dia útil vazio continua sendo presença, **fora** de um período de
afastamento, férias ou sumiço. Dentro de um, o dia vazio é o estado do período,
e não paga: quem some não continua sendo pago porque ninguém lançou a falta. O
dia lançado à mão vence o período. A decisão está no
[ADR 0020](0020-afastado-ferias-sumido.md).

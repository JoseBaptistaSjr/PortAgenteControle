# ADR 0023 — Código em inglês; o que explica o negócio, em português

**Data:** 2026-09-21
**Estado:** aceito
**Decide:** em que língua se escreve cada coisa neste repositório — e corrige
a regra que estava escrita, porque o código não a seguia.

---

## Contexto

O `CLAUDE.md` dizia: código, tipos, nomes de arquivo **e comentários** em
inglês; mensagens ao usuário em português. Uma revisão externa apontou que o
repositório não é assim. Mediu-se, em 2026-09-21, sobre `src` e `test` dos três
workspaces:

| | português | inglês |
|---|---|---|
| comentários | ~810 | ~290 |
| nomes de teste (`it`, `describe`) | ~350 | ~255 |
| identificadores declarados | ~50, quase todos variáveis locais de teste | ~1.900 |

O inglês só é maioria nos comentários de `packages/domain/src`, onde o projeto
começou. Todo o resto — a API, a tela, os testes de cada um — foi escrito em
português, inclusive o que foi escrito depois da regra.

Uma regra que três quartos do código contrariam não é regra: é documentação
mentindo com cara de verdade, que é o que o `CLAUDE.md` §10 existe para
impedir.

## Decisão

### 1. Em inglês: o que o compilador lê

Identificadores, tipos, nomes de arquivo, nomes de rota interna no código.
Isso a medição confirma, e continua.

### 2. Em português: o que explica o negócio

Comentários, nomes de teste, mensagens ao usuário, documentação, commits e PRs.

O motivo é o assunto. O que um comentário daqui explica é quinzena, diária,
abono, gratificação, cesta básica, vínculo com carteira — palavras sem
equivalente exato em inglês, e cuja tradução é onde a regra se perde. Um teste
chamado *"a falta abonada paga a diária inteira a quem é do regime próprio com
carteira"* é a regra do negócio escrita como o dono do produto a disse.

### 3. O que já existe não se reescreve por isto

Os comentários em inglês de `packages/domain` ficam como estão; os nomes de
variável em português dentro de testes também. Traduzir centenas de linhas
para cumprir uma regra de estilo custa um diff que esconde qualquer mudança de
verdade feita junto — o mesmo motivo por que histórico antigo não se reescreve.

Comentário que for reescrito por outro motivo pode mudar de língua junto. Os
nomes de variável em português nos testes são desvio, não precedente: o que for
escrito daqui em diante segue o item 1.

## Alternativas consideradas

**Manter a regra e traduzir tudo para o inglês.** Cerca de oitocentos
comentários, a maior parte sobre regra de negócio brasileira, num repositório
cujo leitor é quem opera obra no Brasil.

**Deixar cada arquivo seguir a língua que já tem.** É não ter regra, e o
próximo arquivo novo não teria de onde tirar a sua.

## Revisto em 2026-09-21 — o contrato HTTP e os valores de enum

A revisão externa que originou este ADR perguntava de duas coisas que ele não
respondeu: a língua do **contrato HTTP** e a dos **valores de enum** — onde
`WageRegime` em português ao lado de `EntryKind` em inglês era, nas palavras
dela, "difícil de explicar por qualquer regra". Medido na mesma data:

| onde | língua hoje |
|---|---|
| caminho do endereço | português, todos: `/periodos/:periodId/obras/:siteId/apuracao` |
| parâmetro de consulta | português, todos: `mes`, `obra`, `semana`, `dia`, `antes`, `limite` |
| chave do JSON | inglês: `workerId`, `totalCents`, `waived` — menos `erro` e `hoje` |
| valor de enum | português em 8 de 11: `COM_CARTEIRA`, `SEM_GRATIFICACAO`, `FOLHA_ASSINADA`, `AFASTADO`… |

Os três enums em inglês — `PeriodStatus`, `EntryKind`, `ColumnMark` — são os
mais antigos, do núcleo escrito quando a regra dizia "tudo em inglês". Todo
enum criado depois, ao trazer as categorias do sistema original, saiu em
português.

### A regra, como o código já a segue

- **O endereço é de quem usa: português.** Caminho e parâmetro de consulta
  aparecem na barra do navegador, no histórico e no log; dizem do que o
  trabalho trata na língua de quem trabalha.
- **A chave do JSON é o nome de um campo do código: inglês**, em camelCase,
  como qualquer identificador. `erro` e `hoje` ficam como estão — `erro` é o
  envelope de toda recusa, e trocá-lo mexeria em cada tela —, mas são desvio,
  não precedente.
- **Valor de enum é dado, não identificador: português, na palavra do
  negócio.** Ele mora no banco, atravessa a API, aparece no histórico e numa
  consulta direta — e é o dono do produto quem precisa reconhecê-lo ali. O
  **nome** do enum (`WageRegime`, `Bond`) é identificador, e continua em inglês.

### Os três enums em inglês não migram

Trocar `WORKED` por `TRABALHOU` exigiria migração de banco num banco que não se
pode apagar, e mudaria o contrato da API, a tela, o seed e os testes — para
ninguém que usa o sistema ver diferença nenhuma. Ficam, como os comentários em
inglês de `packages/domain`: desvio conhecido, não precedente. Enum novo segue
a regra acima.

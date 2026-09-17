# ADR 0015 — O vínculo tem datas, e é um histórico

**Data:** 2026-09-18
**Estado:** aceito
**Decide:** como admissão, saída e readmissão entram na apuração — a
divergência 11.9 do [`dominio.md`](../dominio.md), que o
[ADR 0013](0013-uso-real.md) pôs entre os pré-requisitos do uso real.

---

## Contexto

O dia útil sem lançamento é presença ([ADR 0014](0014-fechar-e-a-revisao.md)).
O código não sabia desde e até quando alguém pertencia à empresa, então **quem
saiu continuava recebendo diária, e quem entrou no meio da quinzena recebia
desde o primeiro dia dela**.

O sistema original trata disso pela metade: a admissão é opcional e, sem ela, a
pessoa conta desde sempre; a saída não tem data — desativar tira da lista, e
a data vira texto de observação.

Aqui isso não basta, por um motivo medido no código: **uma quinzena fechada é
apurada de novo toda vez que é lida**, a partir dos lançamentos e das datas.
Guardar o vínculo como um par de datas no cadastro faria uma readmissão
sobrescrever a admissão antiga — e as quinzenas já pagas passariam a dizer outra
coisa.

## Decisão

### 1. O vínculo é um histórico de trechos

Cada trecho tem admissão e, quando houver, saída — os dois dias incluídos: a
saída é o **último dia** em que a pessoa pertencia. Os trechos não se sobrepõem,
e só o último pode estar aberto. Tabela própria, `Employment`.

- **admitir** abre o primeiro trecho;
- **sair** fecha o trecho aberto;
- **readmitir** abre um trecho novo, depois da última saída;
- **corrigir** muda as datas do último trecho — digitação errada, ou desfazer
  uma saída. Os trechos anteriores não se corrigem: são a história de
  quinzenas já vividas.

### 2. A admissão é obrigatória

Sem ela, quem entra no meio da quinzena é pago desde o primeiro dia. No
recadastro, quem já trabalha há tempo recebe uma data anterior à primeira
quinzena usada no sistema — aproximada basta. Decisão do dono do produto.

### 3. Fora do vínculo não paga, e só a saída custa a gratificação

Dois status novos na apuração, que vêm **antes de tudo**, inclusive de um
lançamento:

| Status | Paga diária | Zera a gratificação |
|---|---|---|
| `BEFORE_ADMISSION` | não | não |
| `AFTER_DEPARTURE` | não | **sim, em dia útil** |

**Quem entra no meio da quinzena ganha a gratificação** pelos dias inteiros
trabalhados: os dias antes da admissão não são falta. **Quem sai no meio
perde a da quinzena**: não esteve a quinzena inteira. É decisão do dono do
produto, e é assimétrica de propósito.

"No meio" quer dizer: sobra **dia útil** da quinzena depois da saída. Quem sai
no último dia útil trabalhou a quinzena toda e mantém a gratificação — o
sábado depois dele não era esperado.

### 4. Quem aparece em cada quinzena

- **aberta:** quem pertencia em algum dia dela. Quem entrou depois, ou saiu
  antes, não está nela;
- **fechada:** quem ela congelou, como já era. E o fechamento só congela base
  de quem pertencia em algum dia da quinzena.

### 5. As datas não mexem no que já foi pago, nem deixam lançamento solto

Toda mudança de vínculo passa por duas recusas, no domínio:

- **não move dia de quinzena fechada** em que a pessoa teve base congelada —
  reabra a quinzena para corrigir, como com um lançamento;
- **não deixa lançamento fora do vínculo** — apague o lançamento antes.

E a rota de lançamento recusa dia fora do vínculo.

## Alternativas consideradas

**Admissão e saída como duas colunas do funcionário.** A mais simples, e a do
original. Descartada pelo motivo do contexto: readmitir sobrescreveria a
admissão, e a quinzena fechada mudaria de valor ao ser lida.

**Admissão opcional, como no original.** Descartada pelo dono do produto: é
exatamente o caso que paga quem entra no meio desde o primeiro dia.

**Saída sem efeito na gratificação.** Seria simétrica com a admissão, e era a
recomendação. Descartada pelo dono do produto.

**Lançamento vencendo o vínculo.** O original deixa a afirmação explícita
vencer. Descartada: um atestado num dia que não era da pessoa pagaria esse dia.
As recusas do item 5 tornam o caso inalcançável; a precedência só protege.

## Consequências

**Ganha-se:** o sistema deixa de pagar quem não pertencia — o risco que o
ADR 0014 disse ter ficado maior sem a conferência.

**Paga-se:** corrigir uma data que alcança quinzena fechada exige reabri-la. E
uma migração dá a todo funcionário que já existia um vínculo aberto desde o
primeiro fechamento, porque sem vínculo nenhum ele sumiria de todas as
quinzenas.

**O que continua fora:** a **troca de obra** com data. O trecho ainda não tem
obra — a obra continua sendo a do cadastro. Entra no próximo passo, em cima
deste modelo, e com a decisão já tomada: um recibo só, na obra onde a pessoa
termina a quinzena.

# ADR 0016 — A troca de obra tem data, e a quinzena é paga uma vez só

**Data:** 2026-09-19
**Estado:** aceito
**Decide:** como alguém muda de obra no meio de uma quinzena — o que o
[ADR 0015](0015-vinculo-com-datas.md) deixou de fora, sobre o mesmo modelo.

---

## Contexto

A obra era uma coluna do funcionário. Trocá-la levava a quinzena inteira para
a obra nova, inclusive os dias que a pessoa passou na antiga, e reescrevia de
que obra tinham sido as quinzenas já vividas. O sistema original faz isso, e
registra a mudança só como observação.

O [ADR 0015](0015-vinculo-com-datas.md) fez do vínculo um histórico de trechos
com datas. Faltava a cada trecho dizer **onde**.

## Decisão

### 1. A obra é do trecho, não do funcionário

Cada trecho do vínculo tem obra. A coluna do funcionário sai — guardar a obra
nos dois lugares seria um segundo lugar para o mesmo fato, e os dois
desencontrariam na primeira transferência. A obra de agora é a do último
trecho: quem foi transferido aparece no cadastro da obra nova, e quem saiu, no
da obra de onde saiu.

### 2. Transferir não é sair

A transferência a partir de um dia encerra o trecho atual na véspera e abre
outro na obra nova naquele dia. **Não há dia no meio**, então nada fica fora do
vínculo e nada custa a gratificação. Corrigir a data da transferência move as
duas pontas juntas, pelo mesmo motivo. Obra inativa não recebe transferência.

### 3. Cada obra lança os seus dias

Na grade de cada obra aparece quem esteve nela em algum dia da quinzena. Os
dias passados na outra obra aparecem **sem clique**, e a rota de lançamento
recusa lançar de uma obra um dia em que a pessoa estava em outra.

Esses dias continuam contando para a pessoa: são marcados, não descontados.

### 4. Um recibo só, na obra onde a quinzena terminou

Decisão do dono do produto. A quinzena é uma por pessoa: a conta soma os dias
das duas obras e sai **na obra do último dia em que a pessoa pertencia** dentro
da quinzena — `Employments.payingSite`. A outra obra mostra onde ela é paga, e
recusa o recibo dizendo onde ele sai. O adiantamento vai com o recibo: é
cobrado na obra que paga.

### 5. Quinzena fechada não troca de obra

A recusa do ADR 0015 passa a comparar também a obra de cada dia: mudar onde a
pessoa estava num dia de quinzena fechada moveria o recibo de uma obra para
outra. Reabra antes.

## Alternativas consideradas

**Um recibo por obra.** Cada obra pagaria os dias dela, e a pessoa assinaria
dois. Descartada pelo dono do produto — e ainda exigiria decidir em qual das
duas a gratificação da quinzena seria paga.

**Manter a obra no funcionário e só registrar a data.** Menos migração, e dois
lugares para o mesmo fato. Descartada pelo motivo do item 1.

## Consequências

**Ganha-se:** a troca de obra no meio da quinzena deixa de mover dias que já
aconteceram, e a pessoa não é paga duas vezes nem perde nada por ter mudado.

**Paga-se:** a grade de uma obra pode mostrar alguém que ela não paga, e a
migração tira a coluna de obra do funcionário — toda leitura de "quem é desta
obra" passou a sair do vínculo.

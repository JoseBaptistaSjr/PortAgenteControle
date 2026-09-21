# ADR 0021 — Toda escrita declara o corpo que aceita, e rota sem declaração não sobe

**Data:** 2026-09-21
**Estado:** aceito
**Decide:** onde se confere o que chega numa requisição de escrita, e o que
essa conferência decide — e o que ela não decide.

---

## Contexto

O tipo de uma rota — `Body: { text?: string }` — é promessa de compilação. Do
outro lado da rede não há TypeScript: o corpo é JSON que alguém montou, e nada
impedia um número de entrar onde a rota esperava texto. O que acontecia então
era o `.trim()` estourando lá dentro, três camadas adiante: **500 na tela, e a
frase que a pessoa lia era "erro interno ao processar a requisição"**.

É o oposto do que o resto do sistema faz. Uma data impossível, um valor
negativo, uma quinzena já fechada: todos são recusados com uma frase em
português que diz o que houve. Só a forma do corpo não era conferida em lugar
nenhum.

## Decisão

### 1. A rota diz o que aceita, e o servidor cobra

Cada rota de escrita passa `body({ ... })` — os campos e o tipo de cada um — ou
`NO_BODY`, quando o gesto é o próprio endereço: fechar, reabrir, apagar. Um
gancho confere ao registrar: rota de escrita sem declaração **impede o servidor
de subir**, e a mensagem diz qual é.

É o mesmo gancho, o mesmo momento e o mesmo motivo do rótulo do histórico
([ADR 0019](0019-historico-de-alteracoes.md)): o que se cobra na hora de
escrever a rota não depende de ninguém lembrar.

`NO_BODY` não é um esquema vazio — é uma marca. Um esquema de corpo faz o
Fastify recusar a requisição **sem corpo**, que é justamente a que essas rotas
recebem.

### 2. Só forma e tipo

O esquema decide se `day` é texto e se `totalCents` é inteiro. **Não** decide se
o campo é obrigatório, se a data existe no calendário, se o valor cabe no
adiantamento: isso continua onde sempre esteve, no domínio ou em
`routes/parsing.ts`, e é de lá que vem a frase que o usuário lê.

A regra escrita duas vezes é a que fica desencontrada — e a cópia da borda seria
a mais fácil de esquecer, porque ninguém vai ao esquema para entender o negócio.

### 3. Sem coerção de tipo

O Ajv do Fastify, por padrão, **conserta** o que não bate: `12345` vira
`"12345"`, `"sim"` vira `true`. Isso transformaria a conferência em silêncio —
o corpo errado passaria adiante remendado. JSON já tem tipo; quem manda número
onde é texto está enganado sobre a rota, e é melhor saber na hora.

### 4. Campo a mais é descartado, não recusado

O campo que a rota não declara não chega até ela. Recusar a requisição inteira
por causa dele quebraria um cliente antigo sem nada em troca; descartar fecha
do mesmo jeito a porta para enfiar campo que a rota não espera.

## Alternativas consideradas

**Conferir dentro de cada rota, à mão.** É o que já se fazia com os valores, e
funciona — para quem lembra. São trinta e oito rotas de escrita, e a próxima
nasce amanhã.

**Gerar o tipo do TypeScript a partir do esquema**, para não escrever a forma
duas vezes. Descartada por ora: é dependência nova, e a duplicação aqui é de
uma linha por campo, no mesmo arquivo, à vista uma da outra.

## Consequências

Uma rota de escrita nova precisa decidir o que aceita antes de subir. O nome de
cada campo em português, que o histórico já mantinha, passou a servir também às
mensagens de recusa — uma tabela, dois usos.

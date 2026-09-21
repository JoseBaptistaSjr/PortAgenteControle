# ADR 0022 — Lint com tipo, mas cinco regras: a medição do `strictTypeChecked`

**Data:** 2026-09-21
**Estado:** aceito
**Decide:** se o lint passa a usar o tipo do TypeScript, e quais regras entram
— com o número que sustenta a escolha.

---

## Contexto

O lint rodava sem tipo: `tseslint.configs.recommended`, que olha o código como
texto e árvore. Fora dele fica toda uma classe de regra que **só existe com o
tipo em mãos** — promessa esquecida sem `await`, `String()` num objeto,
chamada a API marcada como obsoleta.

Uma revisão externa sugeriu ligar o `strictTypeChecked` inteiro. Antes de
ligar, mediu-se.

## A medição, em 2026-09-21

Com `strictTypeChecked` sobre o repositório inteiro: **367 acusações em 57
arquivos**. Abertas por regra:

| regra | quantas | o que era |
|---|---|---|
| `no-unnecessary-type-assertion` | 142 | 140 delas em teste: `response.json() as {...}`. O `json()` do Fastify devolve `any`, e por isso a asserção é "desnecessária" — tirá-la faz o valor virar `any`, que é pior. O conserto de verdade seria `json<{...}>()`, em 140 lugares |
| `no-confusing-void-expression` | 106 | `onClick={() => go({...})}` — idioma de React e de Fastify |
| `restrict-template-expressions` | 83 | `` `obra-${index + 1}` `` — número dentro de template. Some com uma opção, não com edição |
| `require-await` | 14 | `async () => ({ status: 'ok' })` — idioma do Fastify |
| `no-unnecessary-condition` | 6 | falso positivo: `let current = true` com limpeza de `useEffect`; o TypeScript não enxerga a mutação no fecho |
| **o resto** | **16** | destes, **8** apontavam coisa de verdade |

Com `recommendedTypeChecked`, o degrau de baixo: 165 — as mesmas 142 asserções
de teste, os 14 `require-await` e exatamente os 8 achados.

Custo de tempo: `npm run lint` passa de **3,4 s para 9,6 s**, medido na mesma
máquina. Para o CI, indiferente.

## Decisão

### 1. O lint passa a carregar o tipo

Um bloco em `eslint.config.js` liga o `projectService` para todo `.ts` e
`.tsx`. É o que torna possível qualquer regra desta família.

### 2. Cinco regras, e não o conjunto inteiro

`no-floating-promises`, `no-misused-promises`, `await-thenable`,
`no-base-to-string` e `no-deprecated`.

Ligar o `strictTypeChecked` inteiro seria trocar 367 avisos por cerca de 330
edições que não consertam nada — e, como a lista de exceções deste projeto só
encolhe, as que não fossem editadas virariam exceção permanente. O valor
estava em oito achados e num punhado de regras; é o que entra.

### 3. Duas delas já passavam limpas, e entram por isso

`no-floating-promises` e `await-thenable` não acusaram nada. O `void` antes de
`reply.send(...)`, espalhado pelas rotas, é exatamente o que as faz calar — e
sem a regra ninguém saberia se ainda é preciso. Regra que passa limpa no dia em
que entra é a que segura o dia seguinte.

### 4. Nenhum dos doze achados era defeito vivo

Vale dizer, porque o contrário seria propaganda: a promessa entregue onde se
esperava `() => void` já tinha `try/catch` por dentro, e o `String()` do logo
só receberia um `ArrayBuffer` se a leitura fosse de outro tipo. O que se ganhou
foi a barreira, não um conserto.

## Alternativas consideradas

**`recommendedTypeChecked`.** Só 156 acusações separam os dois, e todas as 156
são `as` de teste e `async` sem `await`. Pagar 156 exceções para ganhar zero
achado a mais não se sustenta.

**Ligar tudo e silenciar o que incomoda.** É como a lista de exceções cresce
sem ninguém decidir que cresceu.

## Consequências

`npm run lint` ficou seis segundos mais lento. Uma promessa solta, um
`String()` de objeto ou uma API obsoleta passam a quebrar o CI. E
`apps/api/prisma.config.ts` entrou no `tsconfig.json` do workspace: ele estava
fora do `include`, e por isso não passava nem pelo typecheck nem pelo lint —
apareceu porque o lint com tipo reclamou de não achar o arquivo em projeto
nenhum.

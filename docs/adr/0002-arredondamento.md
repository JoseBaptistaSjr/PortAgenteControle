# ADR 0002 — Arredondamento do centavo

**Data:** 2026-09-05
**Estado:** aceito
**Decide:** o que acontece quando uma multiplicação de dinheiro não fecha em
centavo inteiro.

---

## Contexto

Meia diária existe: `2,5` diárias é um total válido de quinzena. A diária é um
inteiro de centavos ([ADR 0001](0001-stack-e-fronteiras.md), item 5). O produto
dos dois nem sempre é inteiro:

```text
2,5 × R$ 137,55  =  34.387,5 centavos
```

Meio centavo não existe. Alguém tem de decidir para onde ele vai, e essa
decisão não é técnica: ela muda o valor impresso no recibo que a pessoa assina.

Enquanto ela não fosse tomada, o domínio ficou **sem multiplicação de
dinheiro** — a operação foi deixada de fora do módulo de dinheiro de propósito,
para que ninguém a escrevesse com um arredondamento implícito no meio.

## Decisão

**Meio centavo sobe.** O arredondamento é *para cima*, no sentido de ir para o
valor maior — `34.387,5` vira `34.388`.

Vale para toda multiplicação de dinheiro do domínio, e existe num lugar só:
`scale` em `packages/domain/src/money.ts`. Nenhum outro módulo divide dinheiro.

Duas observações sobre o alcance da regra:

**"Para cima" e "meio para cima" dão o mesmo resultado aqui.** As duas leituras
possíveis do pedido — arredondar sempre para cima, ou só o meio para cima —
coincidem neste domínio, porque a única fração que pode aparecer é exatamente
`0,5`: a quantidade de diárias é contada em metades inteiras, então o produto é
sempre `centavos × metades ÷ 2`. Não há `0,3` nem `0,7` para separar as duas
regras. A implementação é a de meio para cima, que é a que continua correta se
algum dia aparecer outro divisor.

**Para valor negativo, "cima" é o valor maior**, não o de maior módulo:
`−34.387,5` vira `−34.387`. Um desconto que não fecha em centavo pende a favor
de quem recebe, do mesmo jeito que um crédito.

## Alternativas consideradas

**Truncar.** A mais simples de implementar e a mais fácil de defender como
"neutra", já que joga fora a fração sem julgar. Descartada porque não é neutra
na prática: truncar sempre tira, e sempre da mesma pessoa. Num domínio em que
a fração aparece exatamente nos dias de meia diária, o erro se concentra em
quem trabalha meio período — que costuma ser quem ganha menos.

**Meio para o par (arredondamento bancário).** Tecnicamente o mais defensável:
distribui o meio centavo para os dois lados e não acumula viés numa soma longa.
Descartada porque o argumento dele é estatístico e aqui a soma é curta — uma
quinzena tem dezenas de linhas, não milhões — e porque é o arredondamento mais
difícil de explicar para quem confere o recibo à mão. Num documento que uma
pessoa assina, "sobe" é uma regra que se explica em quatro palavras;
"arredonda para o par mais próximo" não é.

**Guardar a fração e acertar no fim.** Somar tudo em meios centavos e arredondar
só o total. Descartada porque o recibo mostra as parcelas: se cada linha for
arredondada na exibição mas o total vier de outra conta, o recibo não fecha com
ele mesmo — e um recibo que não fecha é pior que um recibo que arredonda.

## Consequências

**Ganha-se:** uma regra só, num lugar só, explicável em uma frase para quem
confere. A diferença máxima em relação a truncar é de um centavo por
multiplicação.

**Paga-se:** o arredondamento tem viés — sempre para o mesmo lado. É viés
escolhido, e a favor de quem recebe, o que é a escolha que se consegue
defender em voz alta num recibo assinado.

**Fica em aberto:** nada. Se aparecer um divisor diferente de 2 — um cálculo
proporcional por hora, por exemplo — a regra continua valendo sem mudança,
porque o que está implementado é meio para cima e não truncamento invertido.

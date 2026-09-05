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

*Nenhuma ainda. As primeiras começam na fase 1.*

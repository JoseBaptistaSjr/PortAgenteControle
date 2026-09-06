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

### A fase 2 estava fechada na documentação e ausente da `main`

**Quando** · Fase 2, no merge do PR da API. O roadmap e o CHANGELOG na `main`
diziam fase fechada, e a `main` não tinha `server.ts`, rotas nem `Dockerfile`.
**A causa** · O PR foi aberto **empilhado** — com base noutro PR, e não na
`main` — para que o diff mostrasse só a API. Mergeado antes de o GitHub
reapontar a base, ele entrou na branch de baixo. Nada falhou: o merge deu certo,
para o lugar errado.
**Como apareceu** · Não apareceu no merge, que foi anunciado como bem-sucedido.
Apareceu na conferência seguinte, porque o marcador do roadmap na `main` ainda
estava na fase 2 — a documentação discordando do código foi o que denunciou.
**A correção** · O mesmo commit reaplicado sobre a `main`, sem conflito, num PR
próprio. Nada se perdeu: o trabalho estava na branch e no reflog.
**O que impede de voltar** · O job `base` do `.github/workflows/ci.yml` recusa
PR cuja base não seja `main`, e a seção 9 do `CLAUDE.md` passa a proibir PR
empilhado. A barreira é do CI, não da lembrança: o GitHub não avisa que a base é
uma branch de trabalho, e o merge para o lugar errado não parece erro nenhum.

### O pre-commit deixava passar nome com espaço, % ou acento

**Quando** · Fase 0, desde o commit inicial. O hook já estava ativo e o
`CHANGELOG.md` já o declarava "barreira ativa".
**A causa** · O hook tratava nome de arquivo como código: dividia o nome em
espaços, e o git escreve nome acentuado entre aspas e escapado
(`"apura\303\247\303\243o.csv"`), então nenhum padrão do `case` casava com a
extensão. Num projeto em português, sobre apuração, essa não é a exceção rara.
**Como apareceu** · Não apareceu em uso — apareceu numa leitura do repositório,
antes de existir código. Nenhum arquivo chegou a passar; o que passou foi a
afirmação de que a barreira funcionava.
**A correção** · [PR #1](https://github.com/JoseBaptistaSjr/PortAgenteControle/pull/1)
— `set -f`, `IFS` só de quebra de linha e `-c core.quotepath=false`.
**O que impede de voltar** · `.githooks/test-pre-commit.sh`, que afirma os três
nomes que escaparam e falha contra o hook anterior à correção. Roda no CI em
todo push e em todo PR — `.github/workflows/ci.yml`.

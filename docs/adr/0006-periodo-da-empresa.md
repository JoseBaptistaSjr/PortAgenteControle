# ADR 0006 — O fechamento é da empresa, a conferência é da obra

**Data:** 2026-09-06
**Estado:** aceito — revisto em 2026-09-17, ver o fim
**Decide:** a quem pertence o período, e onde mora o ato de conferir.

---

## Contexto

`Period` tinha `siteId`: cada obra tinha os seus períodos, com as suas datas.
Três obras produziam seis quinzenas, e "a primeira quinzena de agosto" era três
coisas diferentes que por acaso tinham as mesmas datas.

No negócio não é assim. O fechamento é **da empresa** — um intervalo de datas
escolhido uma vez, dentro do qual todas as obras são apuradas. O que acontece
obra a obra é a **conferência**
([`dominio.md`](../dominio.md) §1 e divergência 11.5).

O [ADR 0005](0005-o-dia-vazio-e-presenca.md) trouxe a conferência como ato de
verdade, mas guardou-a no período — que era da obra, então funcionou. Guardar
o ato no lugar errado só não doeu porque o lugar errado tinha, por acaso, a
granularidade certa.

## Decisão

### 1. `Period` perde a obra

```ts
Period { start, end, status }        // da empresa
```

Datas únicas, uma linha por fechamento. O banco recusa dois fechamentos com o
mesmo intervalo (`@@unique([startsOn, endsOn])`), o que antes era impossível de
exigir: seis períodos com as mesmas datas eram o funcionamento normal.

### 2. A conferência ganha tabela própria

```ts
Conference { periodId, siteId, conferredOn }   // uma linha por (fechamento, obra)
```

Conferir uma obra não confere as outras. **Duas obras do mesmo fechamento em
estados opostos é o caso comum, não a exceção** — o escritório passa pelas obras
uma de cada vez, e enquanto isso metade delas lê o dia vazio como "ninguém
olhou" e a outra metade como presença.

O seed passou a mostrar exatamente isso: na quinzena aberta, uma obra conferida
e duas não. Sem essa configuração, a diferença entre "o período é da obra" e "o
período é da empresa" não aparece em tela nenhuma.

### 3. `SitePeriod` é o que o domínio manipula

```ts
SitePeriod { period, siteId, conferred }
```

O fechamento visto de uma obra. Tudo que lê uma grade ou a precifica trabalha
com isto, nunca com o `Period` cru — **as datas sozinhas não dizem o que um dia
vazio significa**, e um tipo que permitisse tentar seria um convite ao erro que
o ADR 0005 acabou de fechar.

A invariante mudou de casa junto: quem recusa período fechado sem conferência é
`sitePeriod`, porque é uma afirmação sobre a obra, não sobre as datas.

### 4. O endereço passa a carregar as duas chaves

```
/periodos/:periodId/obras/:siteId/apuracao
/periodos/:periodId/obras/:siteId/conferencia
/periodos/:periodId/fechamento              ← sem obra: fechar é da empresa
```

O que é da empresa não leva obra no endereço; o que é da obra leva. A tela segue
a mesma regra — `#/periodo/quinzena-2/obra/obra-1`.

### 5. Fechar exige todas as obras conferidas, e diz quais faltam

Antes: uma obra, uma conferência, uma verificação. Agora o fechamento é da
empresa, então fechar com uma obra por conferir apuraria uma grade que ninguém
leu — e sob a regra do ADR 0005 essa grade **paga**.

A recusa nomeia as obras que faltam. Recusa que não diz o que fazer a seguir é
um beco sem saída com aparência de cuidado.

## Alternativas consideradas

**Manter `siteId` e aceitar a duplicação.** É o que estava lá, e funcionava.
Descartada porque a duplicação não é inocente: seis linhas para dois
fechamentos significam que mudar a data de uma quinzena é mudar três linhas, e
que nada impede que elas divirjam. O dia em que divergissem, "a quinzena de
agosto" passaria a depender de qual obra se está olhando.

**Período da empresa, mas conferência ainda como status do período.** Menos uma
tabela. Descartada porque é a combinação impossível: um único status não
consegue dizer que a obra 1 foi lida e a obra 2 não, e é exatamente isso que
acontece todo dia.

**Deixar `Period` com `siteId` e criar o fechamento da empresa por cima.** Duas
entidades de período, uma referenciando a outra. Descartada por ser o pior dos
dois: a duplicação continua existindo, e ganha um segundo lugar para
desencontrar.

## Consequências

**Ganha-se:** o modelo passa a dizer a verdade sobre a operação, e o banco passa
a poder recusar coisas que antes eram indistinguíveis de dado bom. O seed caiu
de seis períodos para dois.

**Paga-se:** o endereço ficou mais longo, e toda tela e toda rota mudaram de
forma. É custo de uma vez, e é o preço de o modelo estar certo.

**Fica em aberto:** o **abono** continua não existindo, e agora é a única
divergência da seção 11 com código pendente. Uma falta lançada zera a
gratificação da quinzena sem exceção possível.

**Também em aberto:** não há como **criar** um fechamento pelo sistema. O seed
escreve os dois, e a especificação diz que o operador escolhe as datas — o que
agora é uma tela plausível, porque um fechamento passou a ser uma coisa só em
vez de uma por obra.

---

## Revisto em 2026-09-17

O período continua sendo da empresa. **A conferência por obra saiu**: a
tabela `Conference` foi removida por migração, e duas obras do mesmo
fechamento deixaram de ter estado próprio — fechar é a revisão da empresa
inteira, feita no fim. Motivo no [ADR 0014](0014-fechar-e-a-revisao.md).

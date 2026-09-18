# ADR 0018 — Arquivar é tirar da lista, e o arquivado continua fechado

**Data:** 2026-09-18
**Estado:** aceito
**Decide:** o que é um fechamento arquivado — o estado que o sistema original
tem depois de fechado.

---

## Contexto

No original, "arquivado" é mais um status, depois de "fechado", e bloqueia
edição como ele. Serve para os fechamentos antigos saírem da frente: com uma
quinzena a cada duas semanas, a lista do dia a dia cresce vinte e quatro linhas
por ano.

Aqui, vários pontos perguntam `status === 'CLOSED'` para decidir se algo é
definitivo: o recibo e os relatórios saem como **prévia** quando não é, a
apuração de um fechado mostra só quem teve a base congelada, e o lançamento é
recusado em fechado.

## Decisão

### 1. Arquivar é uma marca, não um status

O fechamento guarda **o dia em que foi arquivado**, ou nada. O status continua
`CLOSED`. Um arquivado é um fechado em tudo — base congelada, recibo e
relatórios definitivos, lançamento recusado — e a única diferença é sair da
lista do dia a dia.

### 2. Só o fechado se arquiva

Arquivar uma quinzena aberta seria tirar de vista uma quinzena em uso.

### 3. Arquivado não reabre: desarquiva antes

Reabrir é para corrigir, e a correção acontece à vista. Reabrir um arquivado
deixaria um fechamento **aberto e fora da lista** — o único estado que ninguém
encontraria. Desarquivar o traz de volta, fechado, e de lá ele reabre como
qualquer outro.

### 4. Continua consultável

Sai da lista das obras e fica numa lista de arquivados, recolhida no fim do
painel, de onde abre em qualquer obra. Os endereços de apuração, recibo e
relatórios continuam respondendo, e os papéis do mês — fechamento mensal e
cesta — continuam lendo os dias dele: arquivar não muda o que aconteceu.

## Alternativas consideradas

**Um quarto status, `ARCHIVED`, como no original.** Descartada porque cada
`status === 'CLOSED'` do código passaria a tratar o arquivado como **não
fechado**: um recibo arquivado sairia marcado como prévia, e a apuração dele
voltaria a mostrar gente sem base congelada. Consertar isso seria trocar cada
uma dessas perguntas por "fechado ou arquivado" — e a próxima escrita sem saber
disso reintroduziria o defeito em silêncio. Com a marca à parte, a pergunta
certa é a única que existe.

**Arquivar automaticamente os antigos**, por idade. Descartada: quando um
fechamento deixa de ser do dia a dia é decisão do escritório — um mês com
acerto pendente fica à vista mais tempo.

## Consequências

**Ganha-se:** arquivar não muda nenhuma resposta do sistema sobre dinheiro ou
presença. O teste de integração verifica justamente isso: arquivado, o cálculo
não é prévia e o lançamento é recusado.

**Custa:** uma coluna nova no fechamento, `archivedOn`, por migração.

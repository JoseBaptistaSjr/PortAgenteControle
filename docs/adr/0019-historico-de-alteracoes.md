# ADR 0019 — O histórico é gravado pelo servidor, e rota sem rótulo não sobe

**Data:** 2026-09-18
**Estado:** aceito
**Decide:** como toda escrita da instância deixa registro, e como se garante
que nenhuma escapa.

---

## Contexto

O sistema passou a ser usado de verdade ([ADR 0013](0013-uso-real.md)): uma
diária mudada, uma quinzena reaberta, um feriado abonado mudam dinheiro. Quando
um número não bate, a primeira pergunta é *o que mudou, e quando*.

O roadmap pedia mais do que uma tela: **toda** escrita deixa registro, e um
teste afirma que nenhuma rota de escrita escapa dele. São vinte e cinco rotas
hoje, e a próxima pode nascer amanhã.

## Decisão

### 1. Quem grava é o servidor, não a rota

Um gancho do Fastify, antes de a resposta sair, grava uma linha para toda
escrita — `POST`, `PUT`, `PATCH`, `DELETE` — que **deu certo**. A linha leva o
instante, a rota como foi registrada, o rótulo em português, os parâmetros do
endereço e o corpo. Uma escrita recusada não mudou nada, e não tem o que
registrar.

Gravar dentro de cada rota seria vinte e cinco lugares para lembrar, e o
vigésimo sexto para esquecer.

### 2. Rota de escrita sem rótulo impede o servidor de subir

Cada rota é conferida ao ser registrada: se for de escrita e não tiver rótulo
em `apps/api/src/history.ts`, o servidor não sobe, e a mensagem diz qual rota é.
Um teste sem banco confere também o contrário — que todo rótulo é de uma rota
que existe —, para o histórico não prometer registrar o que já não há.

### 3. O corpo vai inteiro, menos a imagem

O que foi enviado é o que explica a mudança, e vai como veio. A exceção é o logo
da empresa: é uma imagem inteira em texto, e o histórico só precisa dizer que
ela mudou.

### 4. Não há "quem"

A instância é de uma pessoa, na rede do escritório, sem login
([ADR 0003](0003-sem-autenticacao.md), revisto no ADR 0013). Um campo "quem"
teria sempre o mesmo nome, e diria menos do que parece. O histórico diz **o quê**
e **quando**. Se um dia houver login, o "quem" entra aqui, e o gancho é o único
lugar a mudar.

### 5. Só se acrescenta

Nenhuma rota atualiza nem apaga o histórico. Um registro que se corrige deixa de
ser registro.

## Alternativas consideradas

**Gatilho no banco**, gravando cada `INSERT`, `UPDATE` e `DELETE`. Pega até o
que não passa pela API. Descartada porque registra **tabelas**, não **ações**:
fechar uma quinzena vira dezenas de linhas de base congelada, e ninguém lê isso
como "fechou a quinzena".

**Gravar na mesma transação da escrita.** Garantiria que não existe escrita sem
registro. Descartada por ora: exigiria passar a transação por dentro de cada
rota — o mesmo "cada rota lembra" que o gancho evita. O custo aceito está
abaixo.

## Consequências

**Ganha-se:** rota nova de escrita não consegue nascer sem histórico — o
servidor não sobe.

**O que fica em aberto:** o registro é gravado depois da escrita. Se o banco
aceitar a escrita e recusar o registro no instante seguinte, a escrita fica sem
linha, e o erro vai para o log do servidor em vez de virar uma resposta de erro
— que diria que a escrita não aconteceu, quando aconteceu.

**O seed limpa o histórico**, e a suíte de testes apaga no fim o que escreveu
nele: a demonstração começa sem alteração nenhuma.

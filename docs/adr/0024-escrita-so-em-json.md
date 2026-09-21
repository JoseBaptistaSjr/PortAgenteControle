# ADR 0024 — Toda escrita chega em JSON, para o navegador não ser porta

**Data:** 2026-09-21
**Estado:** aceito
**Decide:** como a instância recusa escrita disparada por outra página aberta
no mesmo navegador — a fresta que o ADR 0013 deixava.

---

## Contexto

O [ADR 0013](0013-uso-real.md), item 5, pôs a barreira na rede: a instância
escuta só em `127.0.0.1`, e nenhum robô da internet a alcança. O navegador da
máquina alcança. Uma página qualquer aberta nele pode mandar um POST para
`127.0.0.1:4173`, e há três formas que o navegador envia **de qualquer origem,
sem perguntar antes**: sem corpo, com `text/plain` e como formulário. A página
não lê a resposta — a política de mesma origem bloqueia —, mas a escrita
acontece. É o ataque conhecido como CSRF.

Uma revisão externa apontou a fresta. Medido em 2026-09-21, depois de o corpo
de cada escrita ter passado a ser conferido ([ADR 0021](0021-corpo-declarado-na-rota.md)):
das trinta e oito rotas de escrita, **sete** executavam com um POST vazio ou
`text/plain` — abrir, fechar, reabrir, arquivar e desarquivar quinzena,
desativar e reativar obra. As com corpo já recusavam, por acaso: o esquema
exige um objeto JSON. PUT, PATCH e DELETE de outra origem o navegador não manda
sem perguntar.

## Decisão

**Toda escrita precisa chegar com `Content-Type: application/json`.** Um gancho
confere antes de qualquer outra coisa e recusa com `415` e uma frase que diz o
que pode ter acontecido. O parser de `text/plain` que o Fastify registra por
padrão foi tirado.

Funciona porque um POST com esse cabeçalho não é "simples": antes dele o
navegador pergunta à instância se aceita a origem da página, e a instância não
diz que sim — não há CORS configurado. Não depende de o navegador mandar este
ou aquele cabeçalho.

A tela manda `{}` nos botões sem nada a dizer. As rotas de gesto passam a
declarar um objeto vazio, e o que vier dentro dele é descartado.

A recusa **não deixa linha no histórico**: não mudou nada, como toda escrita
recusada ([ADR 0019](0019-historico-de-alteracoes.md)). Vai para o log como
aviso, para quem investigar ver que alguém tentou.

## Alternativas consideradas

**Conferir `Sec-Fetch-Site`**, que o navegador preenche dizendo de onde veio o
pedido. Não mexe na tela, mas depende de o navegador mandar o cabeçalho; todos
os atuais mandam, e ainda assim a barreira ficaria apoiada em algo que a
instância não controla.

**As duas.** A segunda não fecharia nada que a primeira deixa aberto.

## Consequências

A correção do #67 — "o cabeçalho de JSON só vai quando há corpo" — mudou de
forma: agora ele vai sempre, com `{}` quando não há o que dizer; a nota está em
`docs/retrabalhos.md`. Quem chamar a API por fora, com `curl`, precisa mandar
`-H 'Content-Type: application/json' -d '{}'` também nos gestos.

Isto fecha a fresta do navegador, e só ela. Se a instância um dia sair da
máquina, a lista do que precisa existir antes continua valendo — ADR 0013.

## Revisto em 2026-09-21 — o servidor da tela autorizava a própria máquina

A decisão acima diz que a instância "não diz que sim" à pergunta prévia do
navegador, porque "não há CORS configurado". Na API, não há. Mas a pergunta
chega primeiro ao servidor da tela, que faz o proxy — e o Vite, por padrão,
autoriza qualquer origem `localhost` ou `127.0.0.1`, em qualquer porta.
Conferido ao vivo: com `Origin: http://localhost:8080`, a resposta trazia
`Access-Control-Allow-Origin: http://localhost:8080`, tanto na demonstração
quanto na instância real.

Uma página servida por outro programa da mesma máquina passava pela barreira —
e, além de escrever, lia. A correção é `cors: false` nos dois servidores do
Vite; a tela fala com a API pela mesma origem e não perde nada. A decisão deste
ADR continua a mesma; o que mudou é que agora ela vale também para a própria
máquina. Detalhes em `docs/retrabalhos.md`.

# ADR 0003 — Sem autenticação

**Data:** 2026-09-05
**Estado:** aceito — revisto em 2026-09-16, ver o fim
**Decide:** se a fatia vertical ganha login, que o
[ADR 0001](0001-stack-e-fronteiras.md) deixou em aberto para a fase 5.

---

## Contexto

O ADR 0001 fechou dizendo: *"Fica em aberto: autenticação. A fatia vertical não
precisa dela, e inventar login antes de ter o que proteger é a forma mais comum
de um projeto assim não terminar. Entra na fase 5, se entrar — e vira ADR
próprio."* Este é o ADR próprio, e a fase 5 chegou.

Duas coisas são verdade ao mesmo tempo, e é a tensão entre elas que precisa de
decisão escrita:

1. **O domínio de verdade precisaria.** Um escritório com várias pessoas, um
   período que fecha, um histórico que ninguém apaga — isso pede saber quem
   fez o quê.
2. **Este repositório não tem o que proteger.** Todo dado é fictício, gerado
   por código a partir de semente fixa, e `docker compose up` devolve o banco ao
   estado inicial. Não há segredo, não há dado pessoal, não há nada que se
   perca ao ser apagado.

## Decisão

**Sem autenticação.** A fatia vertical fica como está: qualquer pessoa com o
endereço apura, fecha período e emite recibo.

O que se ganha ao não construir isso não é só o tempo de escrever uma tela de
login. É não ter, em troca de nada: hash de senha, sessão ou token, expiração,
recuperação de acesso, cadastro de usuário, e a tela que separa quem avalia do
sistema que ele veio avaliar.

**A instância publicada, se houver, é demonstração e diz que é.** O recibo já
carrega o aviso de que não é documento legal; a mesma honestidade vale para o
sistema inteiro.

## Alternativas consideradas

**Login próprio, com senha.** O caminho esperado, e o mais caro: senha guardada
com hash, sessão, expiração, recuperação. Descartada porque cada uma dessas
peças é superfície para revisar e manter, e nenhuma delas mostra algo que a
fatia vertical já não mostre. Fazer segurança pela metade num repositório
público é pior que não fazer: sugere um cuidado que não existe.

**Autenticação por provedor externo (OAuth).** Menos código próprio, e evita
guardar senha. Descartada por dois motivos: exige uma conta e um segredo de
aplicação, que é exatamente o tipo de coisa que não entra neste repositório; e
obrigaria quem avalia a entrar com uma conta pessoal para ver uma demonstração
de dados inventados.

**Proteção só de escrita, atrás do proxy.** Leitura aberta, escrita com senha
básica. É a que mais quase entrou: protegeria a instância publicada de alguém
bagunçar a demonstração. Descartada porque **lançar é a demonstração** — a tela
existe para mostrar que dá para apurar clicando, e um sistema que só deixa
olhar esconde justamente o que ele tem de interessante. Se a bagunça acontecer,
o seed é determinístico: um comando devolve tudo.

## Consequências

**Ganha-se:** a fatia vertical termina sem uma peça que não mostraria nada, e
quem abre a instância publicada usa o sistema no primeiro clique.

**Paga-se:** na instância publicada, qualquer pessoa altera a demonstração. É
aceitável porque o dado é inventado e o seed o reconstrói — e inaceitável em
qualquer outro cenário.

**A regra que fica, e não tem exceção:** este sistema, deste jeito, **não pode
receber dado real**. Não é conselho de operação, é a consequência direta desta
decisão, e se algum dia o dado deixar de ser fictício este ADR precisa ser
revisto antes de qualquer outra coisa — ver
[`dados-ficticios.md`](../dados-ficticios.md).

**O que mudaria se entrasse:** autenticação aqui não seria só infraestrutura.
Quem fecha o período e quem confere o recibo viraria fato do domínio — autoria,
não cabeçalho HTTP — e o modelo mudaria junto. É mais um motivo para não fazer
por reflexo: seria decisão de domínio disfarçada de tela de login.

---

## Revisto em 2026-09-16

A condição do parágrafo acima aconteceu: o sistema passa a ser usado de
verdade, com dado real — [ADR 0013](0013-uso-real.md).

**A decisão de não ter login se mantém, e o motivo dela não.** O motivo era não
haver o que proteger, e agora há. O que sustenta a decisão é outra coisa: uma
pessoa usa, e a instância real escuta só na máquina dela. A barreira passa a
ser a rede, não a ausência de dado.

**Continua sem exceção** que esta configuração — sem login e aberta — não recebe
dado real. O que muda é que existe outra configuração, a da instância real, e é
nela que o dado entra.

**Autenticação vira pré-requisito** no dia em que a instância for aberta para
outro aparelho ou uma segunda pessoa passar a usar. Os dois gatilhos estão no
ADR 0013, item 5.

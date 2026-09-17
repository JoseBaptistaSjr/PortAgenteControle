# Política de dados

Este repositório é **público** e o domínio que ele modela lida com dados
pessoais: nome, função, admissão, falta, atestado e quanto cada pessoa recebeu.

Num sistema de verdade isso é dado sensível. Aqui não pode existir.

---

## A regra

**Nenhum dado pessoal real entra neste repositório.** Nem nome de pessoa, nem de
obra, nem de empresa, nem de cliente. Em lugar nenhum: nem em código, nem em
teste, nem em documentação, nem em mensagem de commit, nem em captura de tela.

A regra não tem exceção temporária. "Só para testar" é exatamente como o dado
entra e fica.

### O repositório, e a instância real

O sistema é usado de verdade, com dado real
([ADR 0013](adr/0013-uso-real.md)). Isso **não abre exceção nenhuma** a esta
regra, porque ela nunca foi sobre o sistema: é sobre o **repositório**.

O dado real mora no banco da instância real e nos backups dela, e só ali. Não
atravessa para cá por nenhum caminho — nem como caso de teste, nem como print
de um erro, nem como nome num relato de bug. Um problema visto no uso real se
reproduz com o seed, com nome inventado; se não se reproduz com o seed, o que
falta é o seed saber gerar o caso, não um dado real que o mostre.

## A barreira, que não depende de lembrar

Regra escrita protege quem já leu. O que protege de verdade é não haver lugar
onde o dado real caiba.

### 1. Não existe arquivo de dados versionado

Nenhum `.json`, `.csv`, `.sql` ou `.xlsx` **de conteúdo**. **O seed é código** —
um módulo em `apps/api/seed/` que gera obras, funcionários, fechamentos,
lançamentos e adiantamentos a partir de listas de nomes inventados e de uma
semente fixa.

O `.sql` da migração do Prisma é a única exceção, e não é conteúdo: cria tabela,
não carrega linha. O item 3 abaixo diz como a barreira a distingue.

Isso resolve o problema pela estrutura, não pela vigilância: não há arquivo de
dados para alguém sobrescrever com o real, porque não há arquivo de dados.

Efeito colateral bem-vindo: o seed é **determinístico**. O mesmo comando produz
sempre o mesmo banco, então um teste pode afirmar quantas diárias determinada
pessoa tem no período, e continuar valendo amanhã. O número em si mora no
teste, nunca aqui: escrevê-lo nesta frase seria uma segunda cópia para
desencontrar na primeira vez que o seed mudasse — e ele já mudou.

**O seed só grava o que o sistema alcança pelo próprio caminho.** Inventar o
nome é obrigatório; inventar um estado, não. Uma base congelada numa quinzena
que ninguém fechou, por exemplo, é um estado que a tela nunca produz — e um
teste que lê a demonstração passa a concordar com ele. Já escondeu um defeito
assim ([`retrabalhos.md`](retrabalhos.md)), e hoje `seed-data.test.ts` afirma
essas invariantes.

### 2. Os nomes fictícios são obviamente fictícios

Nada de nome comum brasileiro que possa coincidir com alguém. As obras levam
nome de rua inventada; as pessoas, nomes de uma lista propositalmente neutra.
Se um nome parece real, ele está errado — mesmo que tenha sido inventado.

### 3. O `pre-commit` bloqueia o que não deveria estar aqui

Formato de planilha e de documento (`.xlsx`, `.ods`, `.odt`, `.pdf`), dump de
banco (`.sql`, `.dump`), `.env`, e as pastas de dado e de saída que este
repositório não versiona (`data/`, `output/`, `logs/`).

Duas exceções, as duas estreitas e as duas testadas dos dois lados:

* `prisma/migrations/*/migration.sql` — migração é código, cria tabela e não
  carrega dado, e sem ela um clone novo não tem banco. O `.gitignore` abre a
  mesma exceção; qualquer outro `.sql` na mesma pasta continua barrado.
* `.env.example` — modelo, não segredo. Mostra quais variáveis existem, com
  valores de mentira, e é o arquivo que diz a quem clona o que precisa definir.
  `.env` e `.env.qualquer-coisa` continuam barrados.

Ativação, uma vez por clone:

```bash
git config core.hooksPath .githooks
```

### 4. Captura de tela sai do seed

Print e gravação de tela para o README vêm do banco semeado. Vale também para o
recibo em PDF de exemplo.

## O histórico também conta

Dado apagado num commit posterior continua no histórico, e um repositório
público é clonado inteiro. Não existe "removo depois".

Por isso a barreira é no `pre-commit`, antes de o commit existir — e não numa
revisão de PR, que é tarde.

## Sobre o domínio ser realista

As regras modeladas aqui são específicas: o dia sem lançamento que significa
duas coisas conforme o período esteja aberto, o atestado que paga diária mas não
gera gratificação, a base de remuneração que congela para o histórico não mudar.

Regra pode ser realista. **Dado, não.**

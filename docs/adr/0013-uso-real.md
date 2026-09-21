# ADR 0013 — Este sistema substitui o original, e o dado real fica fora do repositório

**Data:** 2026-09-16
**Estado:** aceito
**Decide:** o que muda quando o sistema deixa de ser só vitrine e passa a
substituir, no uso real, o sistema de onde a especificação saiu — o que entra
no escopo, o que continua fora, e o que precisa existir antes que o primeiro
dado real entre.

---

## Contexto

A especificação ([`dominio.md`](../dominio.md)) foi escrita a partir de um
sistema que já está em uso real: Python, interface Streamlit, dados em JSON,
fora deste repositório. Este projeto reconstruiu o **núcleo** dele — apuração,
conferência, fechamento, remuneração, adiantamento, recibo — e cortou o resto
de propósito, porque o objetivo era uma fatia vertical terminada.

Tudo aqui partia de duas premissas:

1. **O escopo é curto.** A tabela "Fora de escopo" do roadmap cortava cesta
   básica, fechamento mensal, apelidos, alocações, backup.
2. **O dado é inventado.** O [ADR 0003](0003-sem-autenticacao.md) decidiu não
   ter autenticação por causa disso, e terminou com a condição escrita: *"se
   algum dia o dado deixar de ser fictício este ADR precisa ser revisto antes
   de qualquer outra coisa"*.

As duas mudaram. **Este sistema vai substituir o original**, usado por uma
pessoa, na rede do escritório — e o repositório continua público.

Medido em 2026-09-16, comparando os dois sistemas pela documentação e pelo
código do original, sem abrir nenhum dado dele:

* **Não há como cadastrar obra nem funcionário aqui.** A API lista obras e
  edita a remuneração de quem já existe; criar, só o seed cria. O original cria,
  edita, desativa, reativa e move.
* **Não existe admissão nem desligamento aqui.** Somado ao
  [ADR 0005](0005-o-dia-vazio-e-presenca.md) — o dia útil vazio vale presença
  numa obra conferida —, isso **paga**: quem saiu continua recebendo diária, e
  quem entrou no dia 8 recebe desde o dia 1. O seed não tem ninguém entrando
  nem saindo, e por isso nunca apareceu.
* **A configuração que sobe o sistema é de demonstração.** Apaga o banco na
  partida (`SEED_APAGA_TUDO`), congela o "hoje" em 26/08 (`DEMO_TODAY`), usa
  senha à vista e publica a porta do Postgres.
* **Metade do que o original faz não existe aqui:** folhas de ponto, relatórios
  de fechamento, cesta básica e mensal, dados da empresa no recibo, backup e
  histórico de alterações, lembretes, preenchimento em lote, apelidos,
  alocações e checkpoints de encarregado.

## Decisão

### 1. O escopo passa a ser o do original

Entra tudo o que o original faz no uso do dia a dia. A lista, com o estado de
cada item, mora no [roadmap](../roadmap.md) — não aqui.

**Continua fora**, por decisão:

* **o que no original existe só por causa de uma transição** —
  `conferir-fontes`, os scripts de migração do modelo antigo e o
  ligar/desligar do regime de conferência. Aqui o modelo nasceu no formato
  final, e essas peças não teriam o que fazer;
* **a análise de planilha** — exigiria dependência nova para ler `.xlsx`, e
  serve a um fluxo de conferência que o sistema substitui;
* tudo o que já estava fora e não é do original: encargos, tributos, folha
  oficial, rescisão, salário-família, integração contábil, app, notificação.

**A regra do trabalho não muda:** uma funcionalidade por vez, e cada uma entra
**terminada** — domínio, API, tela e teste. Trazer o escopo do original não é
trazer o código dele: as regras se reescrevem aqui, contra a especificação, com
as decisões que este repositório já tomou.

### 2. Sem importação: o cadastro recomeça pela tela

Os dados do original **não são importados**. Obras e funcionários se
recadastram pela tela.

Isso torna o cadastro completo — e o preenchimento em lote de diária e admissão
— parte do caminho da troca, não conforto.

**A troca acontece no início de um fechamento**, nunca no meio: uma quinzena
metade num sistema e metade no outro não se confere em nenhum dos dois.

### 3. O repositório continua público e continua sem dado real

[`dados-ficticios.md`](../dados-ficticios.md) vale **inteiro, e para o
repositório**: código, teste, documentação, mensagem de commit, descrição de
PR, captura de tela, relato de bug. Nada disso muda — inclusive ao consultar o
original: dele se lê regra, nunca dado.

O dado real mora **só no banco da instância real e nos backups dela**, e os dois
ficam fora do repositório. Bug encontrado no uso real se reproduz com o seed,
com nome inventado.

### 4. Duas instâncias, duas configurações

A **demonstração** continua como está: `docker compose up`, banco semeado,
apagado a cada subida. O [ADR 0001](0001-stack-e-fronteiras.md) item 4 continua
valendo para ela.

A **instância real** ganha configuração própria, versionada como código e sem
nenhum segredo dentro: aplica migração e **nunca semeia**, não fixa o "hoje",
lê a senha do banco de um `.env` que não se versiona, e não publica a porta do
Postgres.

### 5. Sem login, com a barreira na rede — revisão do ADR 0003

Com uma pessoa usando e nenhum acesso pela internet, login próprio continua
custando o que o ADR 0003 listou e protegendo pouco. **A barreira é não estar
alcançável:** a instância real escuta só na máquina de quem usa (`127.0.0.1`) —
que é também como o original roda.

Rede do escritório sem autenticação não é barreira: é qualquer pessoa no Wi-Fi
lendo quanto cada um recebe e quem teve atestado. Por isso a decisão tem dois
gatilhos, e **qualquer um dos dois torna autenticação pré-requisito**:

* abrir a instância para **outro aparelho**, mesmo dentro do escritório;
* uma **segunda pessoa** passar a usar — e aí não é só senha: quem conferiu e
  quem fechou vira fato do domínio, como o ADR 0003 já avisava.

### 6. Antes da troca

Nenhum dado real entra aqui antes de existirem, nesta ordem:

1. **configuração da instância real** — sem ela, subir é apagar;
2. **cadastro completo de obra e funcionário** — sem ele, não há onde lançar;
3. **admissão e desligamento** — sem eles, o sistema paga quem não trabalhou;
4. **backup e restauração**, com a restauração **testada** — backup que nunca
   foi restaurado é suposição, e o original, que tem backup, não pode ser
   trocado por um sistema que não tem.

O resto do escopo pode vir antes ou depois da troca; a ordem está no roadmap.

## Alternativas consideradas

**Manter o escopo curto e usar só o núcleo.** Descartada: o original é o que
está em uso, e um substituto que faz metade obriga a manter os dois.

**Importar os dados do original.** Evitaria o recadastro, e é o caminho que
parece natural. Descartada por decisão do dono do produto. O que ela custa está
no item 2: o recadastro passa a ser caminho da troca, e o histórico anterior
continua consultável só no original.

**Repositório privado.** Resolveria a exposição de qualquer configuração, e é
a saída mais curta. Descartada porque o repositório público é parte do
propósito — e porque não resolve o que importa: dado real não deve entrar num
repositório mesmo privado, já que repositório se clona, se compartilha e se
torna público depois.

**Um *fork* privado para o uso real.** Separa as duas coisas, mas cria duas
cópias do código para desencontrar. A configuração da instância real não tem
segredo, então não há o que o *fork* esconderia.

**Autenticação já, antes da troca.** A mais cautelosa. Descartada enquanto a
instância não sai da máquina de quem usa: o gatilho do item 5 está escrito, e
construir antes dele é a mesma antecipação que o ADR 0003 recusou.

## Consequências

**Ganha-se:** um sistema só, o mesmo que o repositório público mostra, e as
regras do original reescritas contra uma especificação e com teste.

**Paga-se:** o escopo deixa de ser curto, e o princípio que protegia o projeto
de terminar pela metade precisa de outra forma — cada funcionalidade terminada
antes da próxima, com o roadmap como fila. E o projeto passa a ter operação:
backup, atualização de versão, migração aplicada num banco que não se pode
apagar. A regra de não editar migração aplicada deixa de ser boa prática e
passa a ser o que separa uma atualização de uma perda de dado.

**LGPD.** Atestado é dado de saúde, categoria sensível. A instância real guarda
o mínimo que o domínio pede, e o que mora no banco não sai dele para lugar
nenhum além do backup.

**O que fica proibido, e não tem exceção:** receber dado real antes dos quatro
itens do item 6.

## Revisto em 2026-09-21 — o que precisa existir antes de a instância sair da máquina

O item 5 escreveu os gatilhos, mas não a lista do que eles exigem. Uma revisão
externa apontou por que a lista precisa estar pronta **antes**: a tentação
costuma vir pequena — "só um ngrok para ver do celular", uma porta
redirecionada no roteador, um túnel público —, e com o sistema de hoje isso
publica salário, faltas e atestado de todo mundo, sem senha e com escrita
liberada. Serviço exposto na internet é achado por varredura em horas.

### A lista

Se qualquer gatilho do item 5 acontecer, ou se a instância for alcançável fora
da máquina de qualquer outro jeito, isto tem de existir antes — nesta ordem:

1. **Autenticação**, revendo o [ADR 0003](0003-sem-autenticacao.md), e o
   **"quem"** em cada linha do histórico ([ADR 0019](0019-historico-de-alteracoes.md)).
2. **HTTPS.**
3. **Um servidor de verdade** no lugar do `vite preview`, que não é feito para
   tráfego aberto — o `Dockerfile` da web já diz isso.
4. **Hosts permitidos explícitos**, e não o padrão.
5. **Limite de requisições**, a começar pela tentativa de login.
6. **Controle de concorrência nas escritas**: com duas pessoas, "a última
   gravação vence" deixa de ser caso raro e vira rotina (ver abaixo).
7. **Rever a retenção**: histórico com o corpo inteiro e nome de pessoa no
   endereço passam a circular por mais lugares (ver abaixo).

O que já existe e continua necessário: escrita só em JSON e nenhuma origem
autorizada ([ADR 0024](0024-escrita-so-em-json.md)); backup cifrado com a
chave fora da máquina ([ADR 0025](0025-backup-cifrado.md)).

### Acesso remoto de uma pessoa só: VPN privada, e uma decisão em aberto

Se o que se quer é só abrir a instância do próprio celular, o caminho certo não
é a lista acima: é uma **VPN privada** (Tailscale sem Funnel, WireGuard), em que
a instância continua invisível para a internet.

Pela regra do item 5, até isso dispara o gatilho — é "outro aparelho". A
revisão recomenda que uma VPN com **só aparelhos do dono** não conte, porque o
motivo do gatilho é outra pessoa na mesma rede, e ali não há. **Isto fica
registrado como decisão a tomar, e não tomada:** muda o gatilho, e decisão que
muda se escreve de propósito, no dia em que for preciso.

### Duas decisões desta revisão, tomadas com o dono do produto

**Uma pessoa, uma aba.** A tela de cadastro salva o que carregou, sem conferir
se o banco mudou desde então: duas abas abertas, e a gravação da mais antiga
passa por cima da outra, em silêncio. Com uma pessoa usando, isso foi aceito
conscientemente em vez de resolvido — controle otimista custaria migração,
repositório, rotas e tela. É o item 6 da lista: entra junto com a segunda
pessoa.

**O histórico guarda tudo, e o log tem teto.** O histórico grava o corpo
inteiro de cada escrita, e o que se corrige ou apaga continua lá na versão
antiga; o identificador de funcionário é o nome, e por isso o nome aparece no
endereço e no log. Decidido: o histórico continua completo — é o que responde
"o que mudou aqui" —, o identificador continua o nome — trocá-lo quebraria
endereços e exigiria migração —, e o log do Docker ganhou teto, três arquivos
de 10 MB. A consequência fica escrita: **apagar no sistema não apaga do
histórico**, e um pedido de remoção de dados pessoais exigiria trabalho manual
no banco. É o item 7 da lista.

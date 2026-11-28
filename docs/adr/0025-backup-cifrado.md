# ADR 0025 — O backup sai cifrado, e a chave que o abre não mora na máquina

**Data:** 2026-09-21
**Estado:** aceito
**Decide:** como o backup da instância real é protegido, e onde fica o que o
abre.

---

## Contexto

O [ADR 0013](0013-uso-real.md), item 6, fez do backup um arquivo por execução,
fora do repositório, e recomendou uma cópia fora da máquina — pendrive, outro
disco. O arquivo saía em claro: nomes, remuneração, faltas e atestados de todo
mundo. Registro de atestado pode ser tratado como dado de saúde, que a LGPD
considera sensível.

Uma revisão externa apontou que é o caminho mais provável de o dado real sair
— não por ataque, por perda. Pendrive esquecido é o banco inteiro.

## Decisão

Tomada com o dono do produto em 2026-09-21.

### 1. Cifra por chave pública, com o `age`

O `backup.sh` cifra com a chave **pública** do [`age`](https://age-encryption.org),
que fica no `.env` da raiz. Abrir pede a chave **privada**, que **não fica na
máquina**: mora no gerenciador de senhas e numa cópia impressa, e só volta
para restaurar.

É por isso que a cifra é assimétrica: o backup roda sozinho, pelo `cron`, e o
que ele precisa para cifrar pode ficar na máquina sem abrir nada. Uma senha
simétrica teria de estar ali para o `cron` usar — e aí quem leva o disco leva
a senha junto.

### 2. Em claro, não sai

Sem a chave pública, o script **recusa** em vez de gravar em claro. O arquivo
em claro existe só enquanto é conferido, na memória (`XDG_RUNTIME_DIR`, tmpfs)
quando ela existe.

### 3. Os backups antigos continuam restauráveis

O `restore.sh` abre o `.dump.age` com a chave privada e continua aceitando o
`.dump` de antes da cifra. Os arquivos em claro que já existem **não são
apagados pelo script** — apagá-los é decisão de quem os tem, depois de conferir
que o primeiro backup cifrado abre.

## Alternativas consideradas

**Só criptografia de disco** (LUKS). Protege o volume e os backups locais, mas
a cópia no pendrive sai do disco cifrado e fica em claro.

**GPG.** Faz o mesmo, com uma superfície de configuração muito maior para uma
tarefa só.

## Consequências

**Perder a chave privada é perder todos os backups cifrados.** Não há
recuperação. A [operação](../operacao.md) pede que, depois do primeiro backup, a chave guardada
seja testada contra ele — uma vez, e de novo sempre que ela mudar de lugar.

A máquina da instância precisa do `age` instalado. O teste de backup gera um
par de chaves descartável a cada execução e confere também as recusas: sem a
chave pública nada se grava, sem a privada nada se restaura, e a errada não
abre.

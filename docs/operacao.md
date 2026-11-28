# Operação da instância real

Como subir, atualizar, guardar e restaurar a instância que é usada de verdade.
A demonstração do [README](../README.md) apaga o banco a cada subida; a
instância real é outra configuração, que **nunca semeia** — o porquê está no
[ADR 0013](adr/0013-uso-real.md).

## Subir e atualizar

```bash
cp .env.example .env        # e defina POSTGRES_PASSWORD
docker compose -f docker-compose.production.yml up -d --build
# abra http://127.0.0.1:4173
```

Atualizar é **backup primeiro**, e depois `git pull` e o mesmo `up -d --build`:
a migração nova se aplica na partida. Parar é
`docker compose -f docker-compose.production.yml down` — **nunca com `-v`**, que
apaga o volume, e o volume é o banco inteiro.

Ela só responde na própria máquina, e recusa subir com o que é da
demonstração: sem senha, com `DEMO_TODAY`, com `SEED_APAGA_TUDO` ou sem fuso. O
porquê de cada recusa está no próprio
[`docker-compose.production.yml`](../docker-compose.production.yml).

## Backup e restauração

```bash
scripts/backup.sh                       # grava em ~/backups/portagentecontrole
BACKUP_IDENTITY=<chave privada> \
  scripts/restore.sh <arquivo.dump.age> # substitui o banco inteiro pelo backup
```

O backup vai para **fora do repositório** — `BACKUP_DIR` muda o destino, e um
destino dentro dele é recusado: o arquivo é o dado real inteiro. Cada execução
grava um arquivo com data e hora no nome, e só depois de conferir que ele se lê.

**E sai cifrado, ou não sai** ([ADR 0025](adr/0025-backup-cifrado.md)): um
pendrive esquecido não pode ser o banco inteiro. A cifra é do
[`age`](https://age-encryption.org), com um par de chaves: a **pública** fica
no `.env` e cifra; a **privada** fica fora da máquina e só volta para
restaurar. Uma vez, antes do primeiro backup:

```bash
sudo apt install age
age-keygen -o ~/chave-backup.txt  # imprime "Public key: age1..."
```

A chave nasce **fora da pasta do repositório**, de propósito: lá dentro ela
estaria a um `git add` de um repositório público. O pre-commit barra qualquer
arquivo com uma chave privada do age, mas a barreira não é motivo para chegar
perto dela.

1. Copie a chave pública para o `.env` da raiz: `BACKUP_RECIPIENT=age1...`.
2. Guarde `~/chave-backup.txt` **fora desta máquina** — no gerenciador de
   senhas, e uma cópia impressa ou num pendrive que não é o dos backups.
3. Depois de conferir que ela abre o primeiro backup (abaixo), apague-a daqui:
   `shred -u ~/chave-backup.txt`.

**Perder a chave privada é perder todos os backups** — não há como abri-los sem
ela. Por isso, depois do primeiro backup, confira uma vez que a chave guardada
abre o arquivo (deve imprimir `PGDMP`):

```bash
age -d -i ~/chave-backup.txt ~/backups/portagentecontrole/<arquivo>.dump.age | head -c 5
```

Sem a chave pública o `backup.sh` recusa, em vez de gravar em claro. Um `.dump`
de antes da cifra ainda se restaura sem chave.

A restauração para a API enquanto carrega, e o carregamento é uma transação só:
se falhar, nada muda. Num banco vazio restaura direto; num banco com dados,
exige `RESTAURAR_SUBSTITUI_TUDO="sim, eu sei"` e **guarda antes um backup do
estado atual**.

Nada disso roda sozinho. Para um backup por dia, uma linha no `crontab -e` da
máquina da instância basta:

```text
0 19 * * * cd /caminho/do/repositorio && scripts/backup.sh >> ~/backups/portagentecontrole/backup.log 2>&1
```

E uma cópia dos arquivos fora da máquina — um pendrive, outro disco —, porque
backup no mesmo disco não sobrevive ao disco.

`scripts/test-backup.sh` faz a prova inteira numa instância descartável: backup,
**volume apagado**, restauração e os dados comparados tabela por tabela. Roda
no CI a cada PR.

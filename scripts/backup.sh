#!/bin/sh
#
# Backup do banco da instância real — ADR 0013, item 6.
#
#   scripts/backup.sh
#
# Grava um arquivo por execução, com data e hora no nome, em
# ~/backups/portagentecontrole — ou em BACKUP_DIR, se definida. **Nunca dentro
# do repositório**: o backup é o dado real inteiro, e o repositório é público.
# O script recusa um destino dentro dele, e o pre-commit barra .dump de
# qualquer jeito.
#
# Precisa da instância real no ar (docker-compose.production.yml) e do .env
# dela, porque é o Postgres de dentro do container que gera o arquivo.
#
# O arquivo só ganha o nome final depois de conferido: um backup que não se lê
# é pior que nenhum, porque parece que existe.
#
# **Sai cifrado, ou não sai** — ADR 0025. É o caminho mais provável de o dado
# real deixar a máquina: um pendrive esquecido é o banco inteiro. O script
# cifra com a chave pública do `age` que está em BACKUP_RECIPIENT (no .env da
# raiz, ou no ambiente); a chave privada não fica nesta máquina, e só é
# preciso tê-la em mãos para restaurar. Sem a chave pública, recusa: um backup
# em claro não se grava.
#
# O arquivo em claro existe só enquanto é conferido, e fica na memória
# (XDG_RUNTIME_DIR, que é tmpfs) quando ela existe — não no disco.

set -eu

raiz=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
destino=${BACKUP_DIR:-$HOME/backups/portagentecontrole}

falha() {
    echo "Backup não foi feito: $1" >&2
    exit 1
}

# COMPOSE_PROJECT só existe para o teste usar uma instância descartável.
compose() {
    if [ -n "${COMPOSE_PROJECT:-}" ]; then
        docker compose -p "$COMPOSE_PROJECT" -f "$raiz/docker-compose.production.yml" "$@"
    else
        docker compose -f "$raiz/docker-compose.production.yml" "$@"
    fi
}

command -v age >/dev/null 2>&1 ||
    falha 'o programa age não está instalado. Instale com: sudo apt install age.'

# A chave pública: do ambiente, se veio definida; senão, do .env da raiz.
if [ -z "${BACKUP_RECIPIENT+definida}" ] && [ -f "$raiz/.env" ]; then
    BACKUP_RECIPIENT=$(sed -n 's/^BACKUP_RECIPIENT=//p' "$raiz/.env" | tail -n 1)
fi
case "${BACKUP_RECIPIENT:-}" in
    age1*) ;;
    '') falha 'falta a chave pública do age em BACKUP_RECIPIENT, no .env da raiz. Sem ela o backup sairia em claro, e isso não se grava. O passo a passo está em docs/operacao.md, em "Backup e restauração".' ;;
    *) falha 'BACKUP_RECIPIENT não parece uma chave pública do age: ela começa com age1.' ;;
esac

umask 077
mkdir -p "$destino"
destino=$(CDPATH='' cd -- "$destino" && pwd)
case "$destino/" in
    "$raiz"/*) falha "o destino $destino fica dentro do repositório, que é público. Use um diretório fora dele em BACKUP_DIR." ;;
esac

compose exec -T db pg_isready -U portagente -d portagente >/dev/null 2>&1 ||
    falha 'o banco da instância real não está no ar. Suba-a com docker compose -f docker-compose.production.yml up -d.'

arquivo="$destino/portagente-$(date +%Y-%m-%d_%H%M%S).dump.age"
parcial="$arquivo.parcial"
claro=$(mktemp "${XDG_RUNTIME_DIR:-$destino}/portagente-XXXXXX")
trap 'rm -f "$parcial" "$claro"' EXIT INT TERM

compose exec -T db pg_dump -U portagente -d portagente --format=custom >"$claro" ||
    falha 'o pg_dump terminou com erro.'
[ -s "$claro" ] || falha 'o arquivo gerado está vazio.'
compose exec -T db pg_restore --list <"$claro" >/dev/null 2>&1 ||
    falha 'o arquivo gerado não se lê como backup.'

age -r "$BACKUP_RECIPIENT" -o "$parcial" "$claro" ||
    falha 'o age não conseguiu cifrar o backup.'
[ "$(head -c 21 "$parcial")" = 'age-encryption.org/v1' ] ||
    falha 'o arquivo cifrado não tem o cabeçalho do age.'

mv "$parcial" "$arquivo"
echo "$arquivo"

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

mkdir -p "$destino"
destino=$(CDPATH='' cd -- "$destino" && pwd)
case "$destino/" in
    "$raiz"/*) falha "o destino $destino fica dentro do repositório, que é público. Use um diretório fora dele em BACKUP_DIR." ;;
esac

compose exec -T db pg_isready -U portagente -d portagente >/dev/null 2>&1 ||
    falha 'o banco da instância real não está no ar. Suba-a com docker compose -f docker-compose.production.yml up -d.'

arquivo="$destino/portagente-$(date +%Y-%m-%d_%H%M%S).dump"
parcial="$arquivo.parcial"
trap 'rm -f "$parcial"' EXIT INT TERM

compose exec -T db pg_dump -U portagente -d portagente --format=custom >"$parcial" ||
    falha 'o pg_dump terminou com erro.'
[ -s "$parcial" ] || falha 'o arquivo gerado está vazio.'
compose exec -T db pg_restore --list <"$parcial" >/dev/null 2>&1 ||
    falha 'o arquivo gerado não se lê como backup.'

mv "$parcial" "$arquivo"
echo "$arquivo"

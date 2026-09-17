#!/bin/sh
#
# Restauração do banco da instância real a partir de um backup.
#
#   scripts/restore.sh ~/backups/portagentecontrole/portagente-AAAA-MM-DD_HHMMSS.dump
#
# **Substitui o banco inteiro** pelo que está no arquivo. A API fica parada
# enquanto isso, para ninguém gravar no meio, e volta sozinha no fim — e, ao
# voltar, aplica as migrações que o backup ainda não tinha.
#
# Num banco vazio — o caso de quem perdeu o disco e subiu a instância de novo —
# restaura direto. Num banco com dados, recusa sem autorização por escrito:
#
#   RESTAURAR_SUBSTITUI_TUDO="sim, eu sei" scripts/restore.sh <arquivo>
#
# e, mesmo autorizado, grava antes um backup do estado atual. Restaurar o
# arquivo errado não pode ser o fim da história.

set -eu

raiz=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
arquivo=${1:-}
autorizacao='sim, eu sei'

falha() {
    echo "Restauração não foi feita: $1" >&2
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

sql() {
    compose exec -T db psql -U portagente -d portagente -tAc "$1"
}

[ -n "$arquivo" ] || falha 'informe o arquivo de backup: scripts/restore.sh <arquivo.dump>.'
[ -s "$arquivo" ] || falha "o arquivo $arquivo não existe ou está vazio."

compose exec -T db pg_isready -U portagente -d portagente >/dev/null 2>&1 ||
    falha 'o banco da instância real não está no ar. Suba-a com docker compose -f docker-compose.production.yml up -d.'
compose exec -T db pg_restore --list <"$arquivo" >/dev/null 2>&1 ||
    falha "o arquivo $arquivo não se lê como backup."

tabelas=$(sql "select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'Site'")
obras=0
if [ "$tabelas" = "1" ]; then
    obras=$(sql 'select count(*) from "Site"')
fi

if [ "$obras" != "0" ]; then
    if [ "${RESTAURAR_SUBSTITUI_TUDO:-}" != "$autorizacao" ]; then
        falha "este banco tem $obras obra(s), e a restauração substitui tudo. Se é isso mesmo, autorize de propósito:
  RESTAURAR_SUBSTITUI_TUDO=\"$autorizacao\" scripts/restore.sh $arquivo"
    fi
    echo 'Guardando o estado atual antes de substituir...'
    antes=$("$raiz/scripts/backup.sh") || falha 'o backup do estado atual não foi feito, e sem ele não se substitui nada.'
    echo "Estado atual guardado em $antes"
fi

compose stop api >/dev/null 2>&1
# A API volta no fim, deu certo ou não: parada, a tela fica sem resposta.
trap 'compose start api >/dev/null 2>&1' EXIT INT TERM

# O schema é recriado do zero, e não só limpo do que o backup conhece: uma
# tabela mais nova que o backup ficaria para trás, e a migração que a cria
# falharia ao subir a API. Apagar e carregar vão numa transação só — se o
# carregamento falhar, o apagar também não acontece.
compose exec -T db sh -c '{
    echo "SET client_min_messages TO warning;"
    echo "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
    pg_restore --no-owner -f -
} | psql -q -v ON_ERROR_STOP=1 --single-transaction -U portagente -d portagente' <"$arquivo" >/dev/null ||
    falha 'o carregamento terminou com erro, e nada foi alterado: a restauração é uma transação só.'

echo "Banco restaurado de $arquivo"

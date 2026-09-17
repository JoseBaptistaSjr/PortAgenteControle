#!/bin/sh
#
# Teste do backup e da restauração — contra uma instância real descartável.
#
#   scripts/test-backup.sh
#
# Backup que nunca foi restaurado é suposição (ADR 0013, item 6). Este teste
# restaura de verdade, e confere, e não só que os comandos terminaram:
#
#   1. sobe a configuração da instância real com outro nome de projeto, e a
#      preenche com o seed;
#   2. faz o backup e tira a impressão digital dos dados, tabela por tabela;
#   3. **apaga o volume** — o banco some — e sobe de novo, vazio;
#   4. restaura, e a impressão digital tem de ser a mesma;
#   5. confere as recusas: sem autorização num banco com dados, nada acontece;
#      com autorização, o estado atual é guardado antes, e uma tabela mais nova
#      que o backup não impede a API de subir.
#
# Precisa de docker. Não toca na instância real nem na demonstração: o projeto,
# o volume e a pasta de backups são próprios, e saem no fim.

set -u

raiz=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)

COMPOSE_PROJECT=verificacao-backup
# Gerada a cada execução: a instância é descartável, e senha escrita no arquivo
# seria uma senha a mais num repositório público.
POSTGRES_PASSWORD=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
BACKUP_DIR=$(mktemp -d)
export COMPOSE_PROJECT POSTGRES_PASSWORD BACKUP_DIR

total=0
falhas=0

compose() {
    docker compose -p "$COMPOSE_PROJECT" -f "$raiz/docker-compose.production.yml" "$@"
}

limpa() {
    compose down -v >/dev/null 2>&1
    rm -rf "$BACKUP_DIR"
}
trap limpa EXIT INT TERM

confere() {
    total=$((total + 1))
    if [ "$2" = "$3" ]; then
        echo "  ok  $1"
    else
        falhas=$((falhas + 1))
        echo "  FALHOU  $1"
        echo "          esperado: $3"
        echo "          obtido:   $2"
    fi
}

sql() {
    compose exec -T db psql -U portagente -d portagente -tAc "$1"
}

# A API aplica as migrações ao subir; só depois disso o banco tem forma.
espera_api() {
    tentativas=0
    until compose exec -T api wget -qO- http://127.0.0.1:3000/saude >/dev/null 2>&1; do
        tentativas=$((tentativas + 1))
        if [ "$tentativas" -gt 90 ]; then
            echo 'A API não respondeu.' >&2
            compose logs api >&2
            exit 1
        fi
        sleep 2
    done
}

# Uma soma por tabela, com as linhas em ordem: o mesmo conteúdo dá a mesma
# impressão digital, qualquer que seja a ordem em que as linhas foram escritas.
impressao() {
    for tabela in $(sql "select table_name from information_schema.tables where table_schema = 'public' order by 1"); do
        printf '%s:' "$tabela"
        sql "select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from \"$tabela\" t"
    done
}

echo 'Subindo a instância descartável...'
compose up -d --build db api >/dev/null 2>&1 || { echo 'A instância não subiu.' >&2; exit 1; }
espera_api
compose exec -T api npm run db:seed >/dev/null 2>&1 || { echo 'O seed não rodou.' >&2; exit 1; }

echo 'Backup e restauração num banco apagado:'
backup=$("$raiz/scripts/backup.sh")
confere 'o backup é gravado na pasta pedida' "$(dirname "$backup")" "$BACKUP_DIR"
antes=$(impressao)
obras=$(sql 'select count(*) from "Site"')
confere 'há o que guardar' "$([ "$obras" -gt 0 ] && echo sim)" 'sim'

compose down -v >/dev/null 2>&1
compose up -d db api >/dev/null 2>&1
espera_api
confere 'o volume apagado sobe vazio' "$(sql 'select count(*) from "Site"')" '0'

"$raiz/scripts/restore.sh" "$backup" >/dev/null 2>&1
espera_api
confere 'os dados voltam iguais, tabela por tabela' "$(impressao)" "$antes"

echo 'Recusas e cuidados num banco com dados:'
if RESTAURAR_SUBSTITUI_TUDO='' "$raiz/scripts/restore.sh" "$backup" >/dev/null 2>&1; then
    confere 'recusa substituir sem autorização' 'restaurou' 'recusou'
else
    confere 'recusa substituir sem autorização' 'recusou' 'recusou'
fi
confere 'sem autorização, nenhum backup extra é gravado' "$(find "$BACKUP_DIR" -name '*.dump' | wc -l | tr -d ' ')" '1'

sql 'create table "MaisNovaQueOBackup" (x int)' >/dev/null
RESTAURAR_SUBSTITUI_TUDO='sim, eu sei' "$raiz/scripts/restore.sh" "$backup" >/dev/null 2>&1
espera_api
confere 'autorizado, guarda o estado atual antes de substituir' "$(find "$BACKUP_DIR" -name '*.dump' | wc -l | tr -d ' ')" '2'
confere 'a tabela mais nova que o backup some com ele' "$(sql "select count(*) from information_schema.tables where table_name = 'MaisNovaQueOBackup'")" '0'
confere 'e os dados continuam os do backup' "$(impressao)" "$antes"

if "$raiz/scripts/restore.sh" "$raiz/README.md" >/dev/null 2>&1; then
    confere 'recusa arquivo que não é backup' 'restaurou' 'recusou'
else
    confere 'recusa arquivo que não é backup' 'recusou' 'recusou'
fi
if BACKUP_DIR="$raiz/docs" "$raiz/scripts/backup.sh" >/dev/null 2>&1; then
    confere 'recusa gravar backup dentro do repositório' 'gravou' 'recusou'
else
    confere 'recusa gravar backup dentro do repositório' 'recusou' 'recusou'
fi

echo
echo "$total verificações, $falhas falha(s)."
[ "$falhas" -eq 0 ]

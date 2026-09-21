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
#      que o backup não impede a API de subir;
#   6. confere a cifra (ADR 0025): o backup sai cifrado, não se lê sem a chave,
#      a chave errada não abre, e sem a chave pública nada se grava.
#
# O par de chaves do age é gerado aqui e jogado fora no fim — nada a ver com a
# chave da instância real.
#
# Precisa de docker e do age. Não toca na instância real nem na demonstração: o projeto,
# o volume e a pasta de backups são próprios, e saem no fim.

set -u

raiz=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)

COMPOSE_PROJECT=verificacao-backup
# Gerada a cada execução: a instância é descartável, e senha escrita no arquivo
# seria uma senha a mais num repositório público.
POSTGRES_PASSWORD=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
BACKUP_DIR=$(mktemp -d)
CHAVES=$(mktemp -d)
BACKUP_IDENTITY=$CHAVES/chave.txt
age-keygen -o "$BACKUP_IDENTITY" 2>/dev/null || { echo 'O age não está instalado.' >&2; exit 1; }
BACKUP_RECIPIENT=$(age-keygen -y "$BACKUP_IDENTITY")
export COMPOSE_PROJECT POSTGRES_PASSWORD BACKUP_DIR BACKUP_RECIPIENT BACKUP_IDENTITY

total=0
falhas=0

compose() {
    docker compose -p "$COMPOSE_PROJECT" -f "$raiz/docker-compose.production.yml" "$@"
}

limpa() {
    compose down -v >/dev/null 2>&1
    rm -rf "$BACKUP_DIR" "$CHAVES"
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

echo 'A cifra:'
confere 'o backup sai cifrado' "$(head -c 21 "$backup")" 'age-encryption.org/v1'
if compose exec -T db pg_restore --list <"$backup" >/dev/null 2>&1; then
    confere 'sem a chave, o conteúdo não se lê' 'leu' 'não leu'
else
    confere 'sem a chave, o conteúdo não se lê' 'não leu' 'não leu'
fi
confere 'nada em claro fica na pasta' "$(find "$BACKUP_DIR" -type f ! -name '*.dump.age' | wc -l | tr -d ' ')" '0'
if BACKUP_RECIPIENT='' "$raiz/scripts/backup.sh" >/dev/null 2>&1; then
    confere 'sem a chave pública, recusa gravar' 'gravou' 'recusou'
else
    confere 'sem a chave pública, recusa gravar' 'recusou' 'recusou'
fi
confere 'e não grava nada' "$(find "$BACKUP_DIR" -type f | wc -l | tr -d ' ')" '1'

compose down -v >/dev/null 2>&1
compose up -d db api >/dev/null 2>&1
espera_api
confere 'o volume apagado sobe vazio' "$(sql 'select count(*) from "Site"')" '0'

"$raiz/scripts/restore.sh" "$backup" >/dev/null 2>&1
espera_api
confere 'os dados voltam iguais, tabela por tabela' "$(impressao)" "$antes"

# Com a autorização dada: a única razão para recusar tem de ser a chave, e a
# frase diz qual.
motivo() {
    RESTAURAR_SUBSTITUI_TUDO='sim, eu sei' "$raiz/scripts/restore.sh" "$backup" 2>&1 >/dev/null |
        grep -o "$1" | head -n 1
}
confere 'sem a chave privada, recusa restaurar' "$(BACKUP_IDENTITY='' motivo 'este backup é cifrado')" 'este backup é cifrado'
age-keygen -o "$CHAVES/outra.txt" 2>/dev/null
confere 'a chave errada não abre' "$(BACKUP_IDENTITY="$CHAVES/outra.txt" motivo 'não abre este backup')" 'não abre este backup'
confere 'e nenhuma das duas mexeu em nada' "$(find "$BACKUP_DIR" -type f | wc -l | tr -d ' ')" '1'

echo 'Recusas e cuidados num banco com dados:'
if RESTAURAR_SUBSTITUI_TUDO='' "$raiz/scripts/restore.sh" "$backup" >/dev/null 2>&1; then
    confere 'recusa substituir sem autorização' 'restaurou' 'recusou'
else
    confere 'recusa substituir sem autorização' 'recusou' 'recusou'
fi
confere 'sem autorização, nenhum backup extra é gravado' "$(find "$BACKUP_DIR" -name '*.dump.age' | wc -l | tr -d ' ')" '1'

sql 'create table "MaisNovaQueOBackup" (x int)' >/dev/null
RESTAURAR_SUBSTITUI_TUDO='sim, eu sei' "$raiz/scripts/restore.sh" "$backup" >/dev/null 2>&1
espera_api
confere 'autorizado, guarda o estado atual antes de substituir' "$(find "$BACKUP_DIR" -name '*.dump.age' | wc -l | tr -d ' ')" '2'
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

#!/bin/sh
#
# Teste do pre-commit — a barreira da política de dados.
#
# Existe por causa da entrada "A barreira da política de dados não via nome
# acentuado" em docs/retrabalhos.md: o hook foi entregue sem enxergar nome
# acentuado, e a verificação da correção tinha sido manual.
#
# Roda sem node, sem docker e sem rede — só git e sh:
#
#   .githooks/test-pre-commit.sh
#
# Aceita um hook alternativo como argumento, que é como se confere que um
# teste falharia antes de uma correção:
#
#   git show <commit>:.githooks/pre-commit > /tmp/hook-antigo
#   chmod +x /tmp/hook-antigo
#   .githooks/test-pre-commit.sh /tmp/hook-antigo

set -u

aqui=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
hook=${1:-$aqui/pre-commit}

if [ ! -x "$hook" ]; then
    echo "hook não encontrado ou sem permissão de execução: $hook" >&2
    exit 2
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT INT TERM

total=0
falhas=0

# Monta um repositório limpo com um arquivo no stage e devolve a saída do hook.
# Repositório novo a cada caso: um teste não pode depender do anterior.
roda_hook() {
    rm -rf "$tmp/r"
    mkdir -p "$tmp/r"
    (
        cd "$tmp/r" || exit 99
        git init -q . >/dev/null 2>&1
        dir=$(dirname -- "$1")
        [ "$dir" = "." ] || mkdir -p -- "$dir"
        printf '%s\n' "${2:-conteudo}" > "$1"
        git add -- "$1" >/dev/null 2>&1
        "$hook" 2>&1
    )
}

detalhe() {
    printf '%s\n' "$1" | sed -n '3,5p' | sed 's/^/          /'
}

# O arquivo tem de ser barrado — e nomeado. Acusar o arquivo errado é quase tão
# ruim quanto não acusar: quem commita não descobre o que precisa tirar.
# Terceiro argumento, opcional: o conteúdo do arquivo.
bloqueia() {
    total=$((total + 1))
    saida=$(roda_hook "$1" "${3:-}")
    st=$?
    if [ $st -eq 0 ]; then
        printf 'FALHOU    %s\n' "$1"
        printf '          esperado bloquear (%s), o hook deixou passar\n' "$2"
        falhas=$((falhas + 1))
        return
    fi
    if printf '%s' "$saida" | grep -qF -- "$1"; then
        printf 'ok        %s\n' "$1"
    else
        printf 'FALHOU    %s\n' "$1"
        printf '          bloqueou, mas acusou outro nome:\n'
        detalhe "$saida"
        falhas=$((falhas + 1))
    fi
}

# O arquivo tem de passar. Barreira que barra o trabalho legítimo é desativada
# na semana seguinte, e aí não protege nada.
passa() {
    total=$((total + 1))
    saida=$(roda_hook "$1")
    st=$?
    if [ $st -eq 0 ]; then
        printf 'ok        %s\n' "$1"
    else
        printf 'FALHOU    %s\n' "$1"
        printf '          esperado passar, o hook bloqueou:\n'
        detalhe "$saida"
        falhas=$((falhas + 1))
    fi
}

echo 'Nome que já escapou da barreira (docs/retrabalhos.md):'
bloqueia 'notas de agosto.csv'   'espaço no nome'
bloqueia 'relatorio 100%.csv'    'porcento no nome'
bloqueia 'apuração.csv'          'acento no nome'

echo
echo 'Formato de dado e de documento:'
bloqueia 'planilha.xlsx'         'planilha'
bloqueia 'ponto.ods'             'planilha'
bloqueia 'recibo.pdf'            'documento'
bloqueia 'dump.sql'              'dump de banco'
bloqueia 'portagente.dump'       'backup'
bloqueia 'portagente.dump.age'   'backup cifrado'
bloqueia 'base.sqlite3'          'banco'
bloqueia 'apps/api/prisma/migrations/despejo.sql' 'sql que não é migração'

echo
echo 'Segredo:'
bloqueia '.env'                  'variável de ambiente'
bloqueia '.env.producao'         'variável de ambiente'
bloqueia 'chave.pem'             'chave'
bloqueia '.env.local'            'variável de ambiente'

echo
echo 'Chave privada do age, pelo conteúdo, qualquer que seja o nome:'
# Montada em pedaços, como no hook, para este arquivo não barrar a si mesmo.
chave="AGE-SECRET""-KEY-1FALSAPARATESTE0000000000000000000000000000000000000000"
bloqueia 'anotacoes.txt'         'chave privada num .txt' "$chave"
bloqueia '.env.example'          'chave privada até no modelo' "$chave"
bloqueia 'docs/chave-backup.md'  'chave privada na documentação' "# a chave
$chave"

echo
echo 'Pasta de dado e de saída:'
bloqueia 'data/qualquer.txt'     'pasta de dado'
bloqueia 'output/recibo.txt'     'pasta de saída'
bloqueia 'logs/api.txt'          'pasta de log'

echo
echo 'O que tem de passar:'
passa 'README.md'
passa 'docs/adr/0002-arredondamento.md'
passa 'packages/domain/src/apuração.ts'
passa 'apps/api/seed/nomes.ts'
passa 'nome com espaço.ts'
passa 'apps/api/prisma/migrations/20260906000550_inicial/migration.sql'
passa '.env.example'
passa 'apps/api/.env.example'

echo
if [ $falhas -eq 0 ]; then
    printf '%s casos, nenhuma falha.\n' "$total"
    exit 0
fi
printf '%s casos, %s com falha.\n' "$total" "$falhas"
exit 1

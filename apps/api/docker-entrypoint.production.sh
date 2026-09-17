#!/bin/sh
#
# Partida da API na instância real — ADR 0013, item 4.
#
# Gera o cliente, aplica a migração e sobe. **Não semeia**, e não por uma
# variável que alguém possa ligar: a linha não existe neste arquivo. O seed
# apaga antes de escrever, e aqui o banco é o único lugar onde o dado existe.
#
# Antes de tudo, recusa o que só faz sentido na demonstração. Cada um desses
# enganos custaria caro e em silêncio, então a partida para e diz qual foi.

set -e

refuse() {
  echo "Instância real recusou subir: $1" >&2
  exit 1
}

if [ -n "${DEMO_TODAY:-}" ]; then
  refuse 'DEMO_TODAY está definida. Ela congela o "hoje", e a tela passaria a lançar num dia que já passou. Remova a variável.'
fi

if [ -n "${SEED_APAGA_TUDO:-}" ]; then
  refuse 'SEED_APAGA_TUDO está definida. Ela é a autorização por escrito para apagar o banco, e este é o banco real. Remova a variável.'
fi

if [ -z "${TZ:-}" ]; then
  refuse 'TZ não está definida. O container roda em UTC, e sem o fuso o dia de trabalho vira às 21h de Brasília.'
fi

echo 'Gerando o cliente do Prisma...'
npm run db:generate

echo 'Aplicando migrações...'
npm run db:migrate

echo 'Subindo a API...'
exec npm run start --workspace @portagentecontrole/api

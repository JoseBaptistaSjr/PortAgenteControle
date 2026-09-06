#!/bin/sh
#
# Partida da API dentro do compose: um comando, sem passo manual.
#
# Gera o cliente, aplica a migração, semeia e sobe. O seed limpa antes de
# escrever, então subir de novo devolve o mesmo banco — determinístico é o que
# a política de dados promete.

set -e

echo 'Gerando o cliente do Prisma...'
npm run db:generate

echo 'Aplicando migrações...'
npm run db:migrate

echo 'Semeando o banco...'
npm run db:seed

echo 'Subindo a API...'
exec npm run start --workspace @portagentecontrole/api

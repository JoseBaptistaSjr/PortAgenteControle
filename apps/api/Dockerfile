# Imagem da API. Versão fixa, como toda dependência deste projeto.
FROM node:22.23.2-alpine

WORKDIR /app

# Os manifestos primeiro: assim `npm ci` só refaz quando uma dependência muda,
# e não a cada linha de código alterada.
COPY package.json package-lock.json ./
COPY packages/domain/package.json packages/domain/
COPY apps/api/package.json apps/api/
RUN npm ci

COPY . .

# O cliente do Prisma, a migração e o seed rodam na partida, e não aqui: é no
# start que a URL do banco existe. São segundos, e em troca a imagem não
# carrega uma URL de mentira só para satisfazer o gerador.
CMD ["sh", "apps/api/docker-entrypoint.sh"]

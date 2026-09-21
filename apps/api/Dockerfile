# Imagem da API. Versão fixa, como toda dependência deste projeto.
FROM node:22.23.2-alpine

WORKDIR /app

# Sem root: o usuário `node` da imagem é dono de tudo que ela cria, desde o
# `npm ci`. Um processo comprometido lá dentro não herda o poder de mexer no
# resto do container.
RUN chown node:node /app
USER node

# Os manifestos primeiro: assim `npm ci` só refaz quando uma dependência muda,
# e não a cada linha de código alterada.
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node packages/domain/package.json packages/domain/
COPY --chown=node:node apps/api/package.json apps/api/
RUN npm ci

COPY --chown=node:node . .

# O cliente do Prisma, a migração e o seed rodam na partida, e não aqui: é no
# start que a URL do banco existe. São segundos, e em troca a imagem não
# carrega uma URL de mentira só para satisfazer o gerador.
CMD ["sh", "apps/api/docker-entrypoint.sh"]

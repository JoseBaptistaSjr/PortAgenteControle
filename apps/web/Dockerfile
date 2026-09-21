# Imagem da web. Versão fixa, como toda dependência deste projeto.
FROM node:22.23.2-alpine

WORKDIR /app

# Sem root: o usuário `node` da imagem é dono de tudo que ela cria, desde o
# `npm ci`. Um processo comprometido lá dentro não herda o poder de mexer no
# resto do container.
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node packages/domain/package.json packages/domain/
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/web/package.json apps/web/
RUN npm ci

COPY --chown=node:node . .
RUN npm run build --workspace @portagentecontrole/web

# `vite preview` serve o que foi construído e mantém o proxy para a API, então
# navegador e API continuam na mesma origem — sem CORS para configurar.
#
# A instância real usa o mesmo servidor, e isso é escolha, não descuido: ele não
# é feito para receber tráfego aberto, e ali não recebe — uma pessoa, e a porta
# publicada só em 127.0.0.1 (ADR 0013, item 5). Trocar por um servidor de
# verdade entra junto com autenticação, no mesmo gatilho: quando a instância for
# aberta para outro aparelho.
CMD ["npm", "run", "preview", "--workspace", "@portagentecontrole/web", "--", "--host", "0.0.0.0"]

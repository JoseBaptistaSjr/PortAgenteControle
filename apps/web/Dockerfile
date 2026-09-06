# Imagem da web. Versão fixa, como toda dependência deste projeto.
FROM node:22.23.2-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/domain/package.json packages/domain/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci

COPY . .
RUN npm run build --workspace @portagentecontrole/web

# `vite preview` serve o que foi construído e mantém o proxy para a API, então
# navegador e API continuam na mesma origem — sem CORS para configurar. É
# servidor de demonstração, não de produção, e a vitrine é o que este projeto
# entrega.
CMD ["npm", "run", "preview", "--workspace", "@portagentecontrole/web", "--", "--host", "0.0.0.0"]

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
# navegador e API continuam na mesma origem — sem CORS para configurar.
#
# A instância real usa o mesmo servidor, e isso é escolha, não descuido: ele não
# é feito para receber tráfego aberto, e ali não recebe — uma pessoa, e a porta
# publicada só em 127.0.0.1 (ADR 0013, item 5). Trocar por um servidor de
# verdade entra junto com autenticação, no mesmo gatilho: quando a instância for
# aberta para outro aparelho.
CMD ["npm", "run", "preview", "--workspace", "@portagentecontrole/web", "--", "--host", "0.0.0.0"]

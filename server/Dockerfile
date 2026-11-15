FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY relay.mjs ./
ENV PORT=8790 BIND=0.0.0.0
EXPOSE 8790
USER node
CMD ["node", "relay.mjs"]

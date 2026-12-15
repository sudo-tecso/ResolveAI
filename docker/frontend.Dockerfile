FROM node:22-alpine AS base

WORKDIR /app

COPY frontend/package*.json ./
RUN npm ci || npm install

COPY frontend ./

EXPOSE 3000

CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

FROM node:22-alpine

WORKDIR /app

RUN mkdir -p /app/data /app/uploads

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

RUN npm run build

EXPOSE 3001

CMD ["npm", "run", "start:prod"]

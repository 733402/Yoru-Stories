FROM node:22-alpine
WORKDIR /app/server
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
ENV CONTENT_DIR=../content PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "node src/migrate.js && node src/index.js"]

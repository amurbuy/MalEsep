FROM node:22-alpine

WORKDIR /app

# package.json is created in the frontend skeleton task.
COPY package*.json ./
RUN if [ -f package.json ]; then npm install; fi

COPY . .

EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

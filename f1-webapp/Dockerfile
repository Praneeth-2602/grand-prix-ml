# f1-webapp — Next.js showcase (fixture mode runs without any backend).
# Build:  docker build -t f1-webapp .
# Run:    docker run -p 3000:3000 f1-webapp
FROM node:20-alpine

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Baked at build time so the browser bundle can reach the backend services
# (Next.js inlines NEXT_PUBLIC_* at build time, not runtime).
ARG NEXT_PUBLIC_TYRE_API_URL=http://localhost:8001
ARG NEXT_PUBLIC_STRATEGY_API_URL=http://localhost:8002
ARG NEXT_PUBLIC_PLATFORM_API_URL=http://localhost:8000
ARG NEXT_PUBLIC_FIXTURE_MODE=true
ENV NEXT_PUBLIC_TYRE_API_URL=$NEXT_PUBLIC_TYRE_API_URL
ENV NEXT_PUBLIC_STRATEGY_API_URL=$NEXT_PUBLIC_STRATEGY_API_URL
ENV NEXT_PUBLIC_PLATFORM_API_URL=$NEXT_PUBLIC_PLATFORM_API_URL
ENV NEXT_PUBLIC_FIXTURE_MODE=$NEXT_PUBLIC_FIXTURE_MODE

COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]

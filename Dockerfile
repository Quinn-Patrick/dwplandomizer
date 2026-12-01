# The Dragon Warrior Plandomizer web app.
#
#   docker compose up -d        (then open http://localhost:8080)
# or
#   docker build -t dw-plandomizer . && docker run -p 8080:80 dw-plandomizer

# Stage 1: compile the randomizer to WebAssembly
ARG EMSDK_VERSION=latest
FROM emscripten/emsdk:${EMSDK_VERSION} AS build
WORKDIR /src
COPY common ./common
COPY plando ./plando
COPY plando-web ./plando-web
COPY webui/sprites ./webui/sprites
RUN sh plando-web/build.sh /site

# Stage 2: serve the static files
FROM nginx:alpine
COPY plando-web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /site /usr/share/nginx/html
EXPOSE 80

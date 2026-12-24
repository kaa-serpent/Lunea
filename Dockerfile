# Images fixées par version et empreinte (index multi-architecture, relevées sur Docker Hub le 24/12/2026).
FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS dependances
WORKDIR /source
ENV CI=1 EXPO_NO_TELEMETRY=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM dependances AS test
COPY . .
RUN node scripts/check-core.mjs && npm run check

# Partir de « test » rend les tests obligatoires pour obtenir l'image finale.
FROM test AS build
RUN npm run build
# Une livraison incomplète doit échouer ici, pas chez les personnes.
RUN for f in index.html app/index.html manifest.webmanifest sw.js sw-reminders.js; do \
      test -s "dist/$f" || { echo "Fichier absent de dist : $f" >&2; exit 1; }; done; \
    test -d dist/_expo/static
# Compression faite une fois pour toutes : la VM n'a plus rien à calculer.
RUN find dist -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.svg' \
      -o -name '*.ttf' -o -name '*.wasm' -o -name '*.webmanifest' \) -size +1k -exec gzip -9 -k -n {} +
ARG LUNEA_SHA
RUN echo "$LUNEA_SHA" | grep -Eq '^[0-9a-f]{40}$' || { echo 'LUNEA_SHA doit être un SHA Git complet' >&2; exit 1; }; \
    sed "s/__LUNEA_SHA__/$LUNEA_SHA/" deploy/image/nginx.conf > /nginx.conf

FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS runtime
ARG LUNEA_SHA
LABEL org.opencontainers.image.title="Lunea" \
      org.opencontainers.image.source="https://github.com/kaa-serpent/Lunea" \
      org.opencontainers.image.revision="$LUNEA_SHA"
COPY --from=build --chown=0:0 /nginx.conf /etc/nginx/nginx.conf
COPY --from=build --chown=0:0 /source/deploy/image/entetes.conf /etc/nginx/entetes.conf
COPY --from=build --chown=0:0 /source/dist/ /usr/share/nginx/html/
USER 101
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --start-interval=2s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/api/health"]
# Remplace l'amorçage de l'image de base, qui voudrait écrire dans /etc/nginx.
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]

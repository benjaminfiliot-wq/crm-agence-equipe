# CRM de l'agence : image de production (Node 22), x86 et ARM64.
#
#   docker compose build
#
# Rien de secret n'entre dans l'image : comptes, données, catalogue d'offres et clés sont des VOLUMES ou des montages de l'hôte
# (voir compose.yaml et docs/HEBERGEMENT.md). Le conteneur tourne avec l'utilisateur `node` (non root).

ARG NODE_IMAGE=node:22-bookworm-slim

# ── 1. Dépendances (better-sqlite3 : binaire précompilé x86 et ARM64 ; la chaîne de compilation ne sert que de repli) ──
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ── 2. Construction de production ─────────────────────────────────────────────
FROM deps AS build
COPY . .
RUN npm run build \
 && rm -rf demo-data .glados-mode .next/cache

# ── 3. Exécution ─────────────────────────────────────────────────────────────
FROM ${NODE_IMAGE} AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=4100 \
    GLADOS_HOST=0.0.0.0 \
    GLADOS_DEFAULT_MODE=real \
    TZ=Europe/Paris
COPY --from=build --chown=node:node /app /app
# Les dossiers de données existent et appartiennent à `node` : un volume nommé neuf en hérite. /app lui-même aussi : le CRM y écrit
# parfois (modules masqués dans Réglages, jeu de démonstration), et `WORKDIR` le crée sous root.
RUN mkdir -p /app/data /app/.crm-comptes /sauvegardes /run/crm \
 && chown node:node /app /app/data /app/.crm-comptes /sauvegardes
USER node
VOLUME ["/app/data", "/app/.crm-comptes", "/sauvegardes"]
EXPOSE 4100
# /api/auth/check est la sonde ouverte du CRM : elle ne livre aucun secret et répond 200 tant que le serveur et sa base vivent.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4100)+'/api/auth/check').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "scripts/serve.mjs", "start"]

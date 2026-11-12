# LearnDBT Labs — image unique des workspaces (niveau 1 de personnalisation).
# Un conteneur par apprenant : VS Code (code-server), terminal Linux, Python, Git, dbt Core + DuckDB.
# Multi-architecture (amd64 / arm64 — ex. Oracle Cloud Always Free A1).
#   docker build -f infra/workspace-image/Dockerfile -t learndbt-workspace:latest .
ARG BASE_IMAGE=python:3.12-slim
FROM ${BASE_IMAGE}

ARG TARGETARCH
# Version épinglée = image reproductible (critère d'acceptation n°5).
ARG CODE_SERVER_VERSION=4.110.0
# true = la construction échoue si une extension est introuvable sur Open VSX.
ARG STRICT_EXTENSIONS=false

ENV PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    DBT_PROFILES_DIR=. \
    DBT_SEND_ANONYMOUS_USAGE_STATS=False

# Certificats supplémentaires optionnels (proxy d'entreprise…) : déposer des *.crt dans infra/workspace-image/certs/.
COPY infra/workspace-image/certs/ /usr/local/share/ca-certificates/
RUN update-ca-certificates >/dev/null 2>&1 || true
ENV PIP_CERT=/etc/ssl/certs/ca-certificates.crt \
    REQUESTS_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt

# Outils système (miroirs HTTPS uniquement).
RUN sed -i 's|http://|https://|g' /etc/apt/sources.list.d/debian.sources \
 && apt-get update \
 && apt-get install -y --no-install-recommends git curl ca-certificates less nano vim-tiny tree bash-completion procps \
 && rm -rf /var/lib/apt/lists/*

# Pile Data alignée sur le livre (dbt-bible, chapitre 2) : dbt Core 1.11 (version de l'examen), DuckDB 1.5.6 —
# bibliothèque Python ET outil en ligne de commande `duckdb`, à la même version —, pandas.
RUN pip install "dbt-core~=1.11.0" "dbt-duckdb~=1.11.0" "duckdb==1.5.6" "duckdb-cli==1.5.6" pandas

# VS Code dans le navigateur : release officielle autonome de code-server (embarque son propre Node.js).
RUN arch="${TARGETARCH:-$(dpkg --print-architecture)}" \
 && curl -fsSL "https://github.com/coder/code-server/releases/download/v${CODE_SERVER_VERSION}/code-server-${CODE_SERVER_VERSION}-linux-${arch}.tar.gz" \
    | tar -xz -C /usr/local/lib \
 && ln -s "/usr/local/lib/code-server-${CODE_SERVER_VERSION}-linux-${arch}/bin/code-server" /usr/local/bin/code-server \
 && code-server --version

# Extensions dans un dossier partagé HORS du volume utilisateur (le volume masquerait l'image — risque R3).
COPY infra/workspace-image/extensions.txt /opt/extensions.txt
RUN mkdir -p /opt/extensions && failed="" \
 && for ext in $(grep -vE '^\s*(#|$)' /opt/extensions.txt); do \
      code-server --extensions-dir /opt/extensions --install-extension "$ext" >/dev/null 2>&1 \
        && echo "extension OK: $ext" || { echo "extension MISSING: $ext"; failed="$failed $ext"; }; \
    done \
 && if [ -n "$failed" ] && [ "$STRICT_EXTENSIONS" = "true" ]; then echo "Missing on Open VSX:$failed"; exit 1; fi \
 && chmod -R a+rX /opt/extensions

RUN git config --system init.defaultBranch main \
 && git config --system safe.directory '*' \
 && git config --system advice.detachedHead false \
 && useradd --uid 1000 --create-home --home-dir /workspace/.home --shell /bin/bash learner

# Défauts du cours (niveau 2) et script de démarrage.
COPY infra/workspace-image/defaults/ /opt/defaults/
COPY infra/workspace-image/start.sh /opt/learndbt/start.sh
COPY services/workspace/sandbox-bin/ /usr/local/bin/
COPY infra/workspace-image/bashrc /etc/bash.bashrc
RUN chmod 755 /usr/local/bin/sql /opt/learndbt/start.sh && chmod -R a+rX /opt/defaults

LABEL org.opencontainers.image.title="learndbt-workspace" \
      org.opencontainers.image.description="LearnDBT Labs learner workspace: code-server, dbt Core, DuckDB, Git"

USER learner
ENV HOME=/workspace/.home
WORKDIR /workspace
EXPOSE 13337
CMD ["/opt/learndbt/start.sh"]

# LearnDBT Labs — per-user sandbox image.
# One container per learner workspace: Linux shell, Python, Git, dbt Core + DuckDB adapter.
# Built from the repository root: docker build -f infra/workspace-image/Dockerfile -t learndbt-workspace .
ARG BASE_IMAGE=python:3.12-slim
FROM ${BASE_IMAGE}

# The curriculum targets dbt Core 1.x (the version covered by the current certification guide).
ENV PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    DBT_PROFILES_DIR=. \
    DBT_SEND_ANONYMOUS_USAGE_STATS=False

# Optional extra CA certificates (corporate proxy…): drop *.crt files in infra/workspace-image/certs/.
COPY infra/workspace-image/certs/ /usr/local/share/ca-certificates/
RUN update-ca-certificates >/dev/null 2>&1 || true
ENV PIP_CERT=/etc/ssl/certs/ca-certificates.crt \
    REQUESTS_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt

# System tools. HTTPS mirrors only (works behind HTTPS-only proxies). Skipped when the
# base image already ships Git (e.g. BASE_IMAGE=python:3.12, useful on networks without apt access).
RUN if ! command -v git >/dev/null; then \
      sed -i 's|http://|https://|g' /etc/apt/sources.list.d/debian.sources \
      && apt-get update \
      && apt-get install -y --no-install-recommends git less nano vim-tiny tree bash-completion \
      && rm -rf /var/lib/apt/lists/*; \
    fi

RUN pip install "dbt-core>=1.10,<2" "dbt-duckdb>=1.10,<2" pandas

RUN git config --system init.defaultBranch main \
 && git config --system safe.directory '*' \
 && git config --system advice.detachedHead false \
 && useradd --uid 1000 --create-home --home-dir /workspace/.home --shell /bin/bash learner

COPY services/workspace/sandbox-bin/ /usr/local/bin/
COPY infra/workspace-image/bashrc /etc/bash.bashrc
RUN chmod 755 /usr/local/bin/sql

USER learner
WORKDIR /workspace
CMD ["sleep", "infinity"]

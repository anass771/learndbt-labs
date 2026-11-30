# LearnDBT Labs

An open-source, self-hostable platform for learning **dbt** and Analytics Engineering by doing.

Every learner gets a real, isolated workspace: VS Code (Monaco) and a Unix terminal, with dbt Core 1.11 and
DuckDB. Labs are checked automatically, step by step. The platform also includes quizzes in the 7 formats of the
**dbt Analytics Engineer** certification exam, mock exams, an Error Notebook, spaced-repetition flashcards and
SQL exercises that run in the browser (DuckDB-WASM).

> The French documentation is in [README.fr.md](README.fr.md) and [`docs/`](docs).

## Features

- **Personalised learning plans**: modules, lessons, labs and quizzes ordered by goal and level.
- **Real workspace per learner**: a Docker container with VS Code, a terminal, dbt, DuckDB and Git. Containers have
  no network access and are isolated from each other.
- **Automatically validated labs**: each lab fails before any work, then each step is checked against the learner's
  project (file contents, `dbt build` results, tests).
- **Certification Center**: quizzes in the 7 exam formats (single/multiple choice, DOMC, hotspot, build list,
  matching, fill in the blank), mock exams, and practice by certification objective.
- **SQL in the browser**: runnable examples and exercises on DuckDB-WASM, with results compared to the expected
  output.
- **Learning tools**: Error Notebook, glossary with inline term cards, flashcards (5-box spaced repetition), daily
  mission, highlights, discussions under each lesson and lab step, badges.
- **Admin portal**: account validation, and versioned editing of plans, modules, lessons, labs, quizzes and exams
  without touching the code.
- **French and English** interface.

## Repository layout

```text
apps/api/              Backend: Fastify + node:sqlite (auth, plans, progress, quizzes, certification, admin)
apps/web/              Frontend: React + Vite (design system, dashboard, lessons, quizzes, Monaco + xterm workspace)
services/workspace/    Workspace service: files, autosave, history, terminal, lab validation
infra/                 Sandbox image (dbt + DuckDB + Git), Dockerfiles, nginx, VPS bootstrap
content/               Curriculum: modules, quizzes, labs, plans, certification objectives, dbt project template
scripts/               Dev launcher, dataset and matrix generation
docs/                  Product analysis, architecture, data model, design system (French)
```

## Quick start (development)

Requirements: Node.js ≥ 22.13 and Python 3. Docker is recommended.

```bash
npm install
```

Build the sandbox image (one isolated container per learner):

```bash
docker build -f infra/workspace-image/Dockerfile -t learndbt-workspace:latest .
```

Start the API (4000), the workspace service (4100) and the frontend (5173):

```bash
npm run dev
```

Open http://127.0.0.1:5173. Demo accounts: `demo@learndbt.dev` / `demo1234` (learner) and
`admin@learndbt.dev` / `admin1234` (admin). Disable them with `SEED_DEMO=false`. New accounts wait for an admin to
approve them in the `/admin` portal.

**Without Docker**, the workspace service falls back to the `local` driver, which runs commands on the host
**without isolation (development only)**. dbt must then be on the `PATH`:

```bash
python3.13 -m venv .venv && .venv/bin/pip install "dbt-core~=1.11.0" "dbt-duckdb~=1.11.0" "duckdb==1.5.6" "duckdb-cli==1.5.6" pandas
```

```bash
WORKSPACE_DRIVER=local WORKSPACE_LOCAL_PATH=$PWD/.venv/bin npm run dev
```

dbt 1.11 runs on Python 3.10 to 3.13, not 3.14.

## Tests

```bash
npm test
```

```bash
npm run typecheck
```

```bash
WORKSPACE_LOCAL_PATH=$PWD/.venv/bin npm run test:e2e -w services/workspace
```

`test:e2e` provisions every lab, checks that it fails before any work, applies a reference solution and checks
that every step passes with a real dbt 1.11 and DuckDB 1.5.

## Deployment

One command installs everything on an Ubuntu VM (Oracle Cloud Always Free ARM, GCP or any VPS): Docker, the
VS Code + dbt image, automatic HTTPS, an isolated network for workspaces, and secrets.

```bash
sudo bash infra/deploy/bootstrap.sh labs.example.com you@example.com
```

`docker-compose.yml` assembles the API, the workspace service (Docker driver) and the nginx-served frontend. The
workspace service needs the Docker socket: run it on dedicated nodes, or replace it with a Kubernetes driver.
Key variables: `WORKSPACE_SECRET` (required, shared by the API and the workspace service), `COOKIE_SECURE=true`
behind HTTPS, `WORKSPACE_SOCKET_DIR`, `WORKSPACE_MEMORY`, `WORKSPACE_CPUS`, `WORKSPACE_IDLE_MINUTES`.

## Not included in this repository

- **Lesson and promo videos**: too large for Git. The video players show nothing until videos are added under
  `apps/web/public/videos/lessons/` and `apps/web/public/promo/`.
- **The source book** the dbt curriculum was first generated from, and its downloadable archive. The generated
  curriculum in `content/` is included, so `scripts/book/*` cannot be re-run from this repository.

## Contributing

Issues and pull requests are welcome. Labs and quizzes are plain YAML files in `content/`. A new lab needs its
steps, automatic checks and a reference solution (`services/workspace/test/solutions.ts`), and must pass
`test:e2e`.

## License

[MIT](LICENSE)

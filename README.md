# TS Coverage Improver

Servicio NestJS y dashboard React que escanea la cobertura de un repositorio TypeScript, genera tests con una CLI de IA y abre un pull request.

## Requisitos

- Node.js 22
- Un fine-grained PAT de GitHub sobre el repositorio objetivo (permisos abajo)
- Una CLI de IA instalada (`agent` para Cursor, `claude` o `codex`)

## Configuración

```bash
cp .env.example .env
```

```
GITHUB_TOKEN=ghp_...
GITHUB_OWNER=rcrespillio
GITHUB_REPO=rodrigo-web,otro-repo
GITHUB_BRANCH=main
COVERAGE_THRESHOLD=80
MAX_WORKERS=1
AI_CLI=cursor
AI_TIMEOUT_MS=600000
CURSOR_API_KEY=key_...
```

`GITHUB_REPO` admite varios repositorios separados por coma. Cada valor es el nombre (`rodrigo-web`) o `owner/name` si el owner no es `GITHUB_OWNER`. No uses la URL.

`GITHUB_BRANCH` es la rama default (código que se escanea y base de los PR). En el dashboard se puede cambiar por repositorio; queda en SQLite.

Hay hasta `MAX_WORKERS` jobs en curso **por repositorio** (default 1). Repos distintos pueden correr en paralelo. Un escaneo sigue siendo exclusivo: no arranca si ese repo ya tiene un job o un scan `running`.

### Permisos del token

En GitHub → Settings → Developer settings → Fine-grained personal access tokens, el token tiene que incluir el repositorio (`GITHUB_OWNER`/`GITHUB_REPO`). Repository permissions:

| Permiso | Nivel | Para qué |
| --- | --- | --- |
| Metadata | Read (ya viene marcado) | Identificar el repo |
| Contents | Read and write | Clonar, fetch y push de la rama de tests |
| Pull requests | Read and write | Abrir el pull request |

Nada más. Si el token solo tiene Metadata, el clon falla con 403 *Write access to repository not granted*. El token no se commitea: queda en `.env`, que está en `.gitignore`.

```bash
npm install --prefix backend
npm install --prefix dashboard
```

## Arranque

Local, en dos terminales:

```bash
npm run dev:backend
npm run dev:dashboard
```

- API: http://localhost:3000/api/health
- Dashboard: http://localhost:5173

Docker (backend + dashboard):

```bash
cp .env.example .env   # si todavía no existe
npm run docker:up
```

- Dashboard: http://localhost:8080 (`/api` va al backend)
- API: http://localhost:3000

`npm run docker:down` para pararlos. SQLite y los clones quedan en el volumen `coverage-data`. La imagen del backend ya trae `agent`, `claude` y `codex`. Para generar tests desde Docker alcanza con la clave del `.env`. En ese contenedor el sandbox de Cursor queda apagado, porque ahí el límite es el propio contenedor.

Al arrancar, el backend encola un escaneo. El dashboard muestra el porcentaje por archivo, el progreso de los jobs y el enlace al pull request. “Escanear” y “Mejorar” vuelven a consultar `/api` cada 2 s mientras hay trabajo en curso.

Si el repositorio ya tiene Jest o Vitest, el escaneo usa ese runner. Si no tiene ninguno, instala Vitest 3 una sola vez en `backend/data/coverage-tools` (fuera del clon, sin tocarlo en git) y lo enlaza solo durante la medición. Los archivos que importan `node:test` no entran en esa corrida. Si no puede escribir el reporte, el escaneo falla: no guarda todos los archivos en 0%. Nada de eso se pushea a GitHub.

## CLI de IA

`RunImprovement` solo llama al puerto `TestGenerator`. Cambiar de herramienta es un adaptador, no un cambio del flujo.

| `AI_CLI` | Binario | Clave |
| --- | --- | --- |
| `cursor` | `agent --print --force --trust` | `CURSOR_API_KEY` o `agent login` |
| `claude` | `claude -p` | `ANTHROPIC_API_KEY` |
| `codex` | `codex exec` | `OPENAI_API_KEY` |

El proceso de la CLI corre en el worktree, con timeout, y sin `GITHUB_TOKEN`. El worker busca `agent` en el PATH y en `~/.local/bin`. Si está en otro lado, `AI_CLI_BIN=/ruta/absoluta`.

## Estructura

- `backend/src/domain` — snapshot, gap, job, umbral; sin Nest ni SQLite
- `backend/src/application` — escanear, pedir mejora, ejecutar job
- `backend/src/infrastructure` — HTTP, SQLite, git, GitHub, worker y el adaptador de IA
- `dashboard` — cobertura, jobs y enlace al PR

Hasta `MAX_WORKERS` jobs en curso **por repositorio**; el resto queda en `queued`. `GITHUB_REPO` puede listar varios, separados por coma.

## Glosario

- **Snapshot** — resultado de un escaneo: porcentaje por archivo.
- **Gap** — archivo TypeScript por debajo del umbral (80% por defecto).
- **Job** — mejora en segundo plano: `queued` → `preparing` → `generating` → `opening_pr` → `completed` o `failed`.
- **Umbral** — porcentaje mínimo. `COVERAGE_THRESHOLD` es el default; el dashboard lo puede cambiar y queda en SQLite.
- **TestGenerator** — puerto de IA. El worker no conoce el binario ni el prompt.

```mermaid
sequenceDiagram
  participant UI as Dashboard
  participant API as Nest
  participant Worker as WorkerLoop
  participant Git as Clone
  participant AI as TestGenerator
  participant GH as GitHub
  UI->>API: POST /api/coverage/scans
  Worker->>Git: fetch e install
  Worker->>API: snapshot SQLite
  UI->>API: POST /api/jobs
  Worker->>AI: generate
  Worker->>GH: pull request
  UI->>API: GET cada 2s
```

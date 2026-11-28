# Contract: Runtime Configuration

The source of truth is the Zod schema in `src/shared/infrastructure/config/env.schema.ts`.
`.env.example` MUST list every variable below, with the default shown. Real values go in `.env`
(gitignored) or the CI/runtime environment.

| Variable | Required | Default | Validation | Used by |
|---|---|---|---|---|
| `NODE_ENV` | no | `development` | `development` \| `test` \| `production` | app |
| `PORT` | no | `3000` | integer 1–65535 | app |
| `MONGODB_URI` | **yes** | — (example: `mongodb://localhost:27017/wallet?directConnection=true`) | starts with `mongodb://` or `mongodb+srv://` | readiness probe |
| `HEALTH_DB_TIMEOUT_MS` | no | `1000` | integer 100–10000 | readiness probe |
| `MONGO_PORT` | no | `27017` | integer 1–65535 | `compose.yaml` only (host port binding) |

**Boot behavior**:

- Invalid or missing required configuration makes the process exit with code 1.
- The log names each failing key and the reason. It never prints the value.

**Secrets policy**:

- `MONGODB_URI` may contain credentials in non-local environments. It is treated as a secret and
  redacted in every log line.

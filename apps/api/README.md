# FastAPI API Service

FastAPI backend service managed with `uv`.

## Development

```bash
# Initialize .venv and install locked dependencies
pnpm --filter @repo/api setup
# or: uv sync --frozen

# Seed PostgreSQL database schema & default RBAC users
pnpm --filter @repo/api seed

# Run with uv directly
uv run --frozen uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Or via pnpm from workspace root
pnpm --filter @repo/api dev
```

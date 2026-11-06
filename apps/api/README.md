# FastAPI API Service

FastAPI backend service managed with `uv`.

## Development

```bash
# Run with uv
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Or via turbo/pnpm from workspace root
pnpm --filter @repo/api dev
```


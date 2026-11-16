import json
import os
import sys
from pathlib import Path

# Ensure apps/api directory is in Python path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# Provide fallback env vars so OpenAPI export works during `pnpm setup` before .env is filled in
if not os.environ.get("SECRET_KEY"):
    os.environ["SECRET_KEY"] = "openapi-export-placeholder-key"
if not os.environ.get("POSTGRES_PASSWORD") and not os.environ.get("DATABASE_URL"):
    os.environ["POSTGRES_PASSWORD"] = "openapi-export-placeholder-password"

from app.main import app


def export_openapi() -> None:
    output_path = Path(__file__).resolve().parent.parent / "openapi.json"
    schema = app.openapi()
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(schema, f, indent=2)
    print(f"Exported OpenAPI schema to {output_path}")


if __name__ == "__main__":
    export_openapi()

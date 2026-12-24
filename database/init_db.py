import os
from pathlib import Path

import database

TABLES = (
    "accounts",
    "associates",
    "resources",
    "questions",
    "assessments",
    "mock_interviews",
)


def main() -> None:
    data_dir = Path(os.getenv("PORTAL_DATA_DIR", "/app/data"))
    db_path = Path(os.getenv("PORTAL_DB_PATH", data_dir / "portal.db"))
    configured_seed = Path(os.getenv("PORTAL_SEED_PATH", data_dir / "seed.json"))
    fallback_seed = Path("/app/seed/seed.json")
    seed_path = configured_seed if configured_seed.is_file() else fallback_seed

    database.initialize(db_path, seed_path)

    with database.connection(db_path) as db:
        integrity = db.execute("PRAGMA integrity_check").fetchone()[0]
        if integrity != "ok":
            raise RuntimeError(f"SQLite integrity check failed: {integrity}")
        version = db.execute("PRAGMA user_version").fetchone()[0]
        counts = {
            table: db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
            for table in TABLES
        }

    summary = ", ".join(f"{table}={count}" for table, count in counts.items())
    print(f"Database ready at {db_path} (schema v{version}, integrity=ok): {summary}")


if __name__ == "__main__":
    main()


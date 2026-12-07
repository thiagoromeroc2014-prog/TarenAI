
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parents[1] / "taren_memory.db"


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(DB_PATH) as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)


def add_memory(content: str):
    content = content.strip()

    if not content:
        return False

    init_db()

    with sqlite3.connect(DB_PATH) as connection:
        connection.execute(
            "INSERT INTO memories (content) VALUES (?)",
            (content,)
        )

    return True


def get_memories():
    init_db()

    with sqlite3.connect(DB_PATH) as connection:
        rows = connection.execute(
            "SELECT id, content, created_at FROM memories ORDER BY id DESC"
        ).fetchall()

    return [
        {
            "id": row[0],
            "content": row[1],
            "created_at": row[2]
        }
        for row in rows
    ]


def delete_memory(memory_id: int):
    init_db()

    with sqlite3.connect(DB_PATH) as connection:
        cursor = connection.execute(
            "DELETE FROM memories WHERE id = ?",
            (memory_id,)
        )

    return cursor.rowcount > 0

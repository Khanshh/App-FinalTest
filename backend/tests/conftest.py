import os

# Unit tests never connect to this placeholder. Integration tests require an explicit URL.
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://test:test@127.0.0.1:1/test")
os.environ.setdefault("APP_ENV", "test")

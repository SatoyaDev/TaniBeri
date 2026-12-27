.PHONY: dev test lint check seed openapi

dev:
	uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

test:
	uv run pytest

lint:
	uv run ruff check .
	uv run ruff format --check .

check: lint test

seed:
	uv run python -m app.seed

openapi:
	uv run python -m scripts.export_openapi

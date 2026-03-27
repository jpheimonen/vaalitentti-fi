.PHONY: up down db dev setup migrate seed clean logs

# Start PostgreSQL
up:
	docker compose up -d
	@echo "Waiting for PostgreSQL..."
	@until docker compose exec -T db pg_isready -U postgres > /dev/null 2>&1; do sleep 0.5; done
	@echo "PostgreSQL is ready."

# Stop PostgreSQL
down:
	docker compose down

# Full setup: install deps, start db, migrate, seed
setup: up
	bun install
	$(MAKE) migrate seed
	@echo "\nReady! Run 'make dev' to start all services."

# Run migrations
migrate:
	cd packages/backend && bun run db:migrate

# Seed the database
seed:
	cd packages/backend && bun run db:seed

# Start all services in dev mode
dev:
	bun run dev

# Start everything from scratch (db + dev servers)
start: up migrate
	bun run dev

# View db logs
logs:
	docker compose logs -f db

# Nuke: stop containers and delete volume
clean:
	docker compose down -v

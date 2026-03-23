.PHONY: help up down dev dev-slm build logs shell-backend shell-frontend install clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

install: ## Install all dependencies
	pnpm install

up: ## Start production stack
	docker compose up -d --build

up-slm: ## Start production stack with local Ollama SLM
	docker compose --profile local-slm up -d --build

down: ## Stop all services
	docker compose down

dev: ## Start development stack with hot reload
	docker compose -f docker-compose.dev.yml up --build

dev-slm: ## Start dev stack with local Ollama SLM
	docker compose -f docker-compose.dev.yml --profile local-slm up --build

build: ## Build all Docker images
	docker compose build

logs: ## Tail all service logs
	docker compose logs -f

logs-backend: ## Tail backend logs
	docker compose logs -f backend

logs-frontend: ## Tail frontend logs
	docker compose logs -f frontend

shell-backend: ## Open shell in backend container
	docker compose exec backend sh

shell-frontend: ## Open shell in frontend container
	docker compose exec frontend sh

pull-model: ## Pull an Ollama model (usage: make pull-model MODEL=codellama:13b-instruct)
	docker compose exec ollama ollama pull $(MODEL)

clean: ## Remove all containers, volumes, and images
	docker compose down -v --rmi all

lint: ## Run linters
	cd frontend && pnpm lint
	cd backend && pnpm lint

typecheck: ## Run type checking
	pnpm -r typecheck

setup: ## First-time setup
	@cp -n .env.example .env || true
	@echo "✓ Created .env from .env.example"
	@echo ""
	@echo "Next steps:"
	@echo "  1. Edit .env and set DEFAULT_LLM_PROVIDER and the corresponding API key"
	@echo "  2. Run: make up          (cloud LLM)"
	@echo "     or:  make up-slm      (local Ollama SLM)"
	@echo "  3. Open http://localhost"

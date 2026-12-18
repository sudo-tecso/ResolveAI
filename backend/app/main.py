import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.ai import router as ai_router
from app.api.v1.auth import router as auth_router
from app.api.v1.incidents import router as incidents_router
from app.api.v1.investigations import router as investigations_router
from app.api.v1.knowledge_analytics import router as knowledge_analytics_router
from app.api.v1.users import router as users_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.supabase import check_supabase_health
from app.schemas.common import HealthResponse
from app.services.llm_gateway import get_llm_gateway
from app.workers.ai_worker import DurableAIWorker


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    configure_logging(settings.log_level)

    stop_event = asyncio.Event()
    worker_task: asyncio.Task | None = None
    if settings.ai_worker_enabled and not settings.validate_required_supabase():
        worker = DurableAIWorker()
        worker_task = asyncio.create_task(worker.run_loop(stop_event))

    try:
        yield
    finally:
        stop_event.set()
        if worker_task is not None:
            worker_task.cancel()
            try:
                await worker_task
            except asyncio.CancelledError:
                pass


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.2.0",
        description="ResolveAI — IT Incident Intelligence and Resolution Platform API (Phase 2)",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    register_exception_handlers(app)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.get(f"{settings.api_v1_prefix}/health", response_model=HealthResponse, tags=["health"])
    def health_check() -> HealthResponse:
        db_ok, db_detail = check_supabase_health()
        _, llm_detail = get_llm_gateway().check_health()
        return HealthResponse(
            status="ok" if db_ok else "degraded",
            service=settings.app_name,
            database=db_detail,
            llm=llm_detail,
        )

    app.include_router(auth_router, prefix=settings.api_v1_prefix)
    app.include_router(users_router, prefix=settings.api_v1_prefix)
    app.include_router(incidents_router, prefix=settings.api_v1_prefix)
    app.include_router(investigations_router, prefix=settings.api_v1_prefix)
    app.include_router(knowledge_analytics_router, prefix=settings.api_v1_prefix)
    app.include_router(ai_router, prefix=settings.api_v1_prefix)

    return app


app = create_app()

"""
Durable AI analysis worker for ResolveAI.

Claims queued jobs from Supabase PostgreSQL (ai_analysis_jobs), recovers stale
running jobs after worker restarts, executes RAG analysis via AIService, and
handles transient Ollama outages with exponential backoff retries.

Can run:
1. Supervised inside FastAPI lifespan (when AI_WORKER_ENABLED=true), or
2. Standalone as a separate worker process: `python -m app.workers.ai_worker`
"""

from __future__ import annotations

import asyncio
import logging
import os
import signal
import socket
import sys
import time
from datetime import datetime, timedelta, timezone

from app.core.config import get_settings
from app.core.supabase import get_supabase_admin
from app.services.ai_service import AIService, _parse_iso_dt

logger = logging.getLogger("resolveai.ai_worker")


class DurableAIWorker:
    def __init__(self, worker_id: str | None = None) -> None:
        self.worker_id = worker_id or f"{socket.gethostname()}-{os.getpid()}"

    def recover_stale_jobs(self) -> int:
        """
        Recover jobs stuck in 'running' state after a worker crash/restart.
        Re-queues if attempt_count < max_attempts, otherwise marks 'failed'.
        """
        settings = get_settings()
        sb = get_supabase_admin()
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(seconds=settings.ai_worker_stale_seconds)

        rows = (
            sb.table("ai_analysis_jobs")
            .select("*")
            .eq("status", "running")
            .execute()
            .data
            or []
        )
        recovered = 0
        for row in rows:
            hb = _parse_iso_dt(row.get("heartbeat_at") or row.get("started_at") or row.get("created_at"))
            if hb is None or hb >= cutoff:
                continue

            attempt_count = int(row.get("attempt_count") or 0)
            max_attempts = int(row.get("max_attempts") or settings.ai_job_max_attempts)
            if attempt_count < max_attempts:
                sb.table("ai_analysis_jobs").update(
                    {
                        "status": "queued",
                        "next_retry_at": now.isoformat(),
                        "last_error_code": "worker_interrupted",
                        "error_message": "Previous worker stopped before completion; job re-queued.",
                        "worker_id": "",
                        "updated_at": now.isoformat(),
                    }
                ).eq("id", row["id"]).eq("status", "running").execute()
            else:
                sb.table("ai_analysis_jobs").update(
                    {
                        "status": "failed",
                        "last_error_code": "worker_interrupted",
                        "error_message": "Analysis failed after worker interruption and max retry attempts.",
                        "completed_at": now.isoformat(),
                        "updated_at": now.isoformat(),
                    }
                ).eq("id", row["id"]).eq("status", "running").execute()
            recovered += 1
        return recovered

    def claim_next_job(self) -> dict | None:
        """Claim the next eligible queued job atomically via RPC, with safe fallback."""
        settings = get_settings()
        sb = get_supabase_admin()

        try:
            rpc_res = sb.rpc(
                "claim_next_ai_analysis_job",
                {
                    "p_worker_id": self.worker_id,
                    "p_stale_after_seconds": settings.ai_worker_stale_seconds,
                },
            ).execute()
            if rpc_res.data:
                return rpc_res.data[0]
            return None
        except Exception:
            # Fallback for environments where RPC is not yet deployed or mocked
            self.recover_stale_jobs()

        now = datetime.now(timezone.utc)
        now_iso = now.isoformat()
        candidates = (
            sb.table("ai_analysis_jobs")
            .select("*")
            .eq("status", "queued")
            .order("created_at", desc=False)
            .limit(5)
            .execute()
            .data
            or []
        )
        for cand in candidates:
            next_retry = _parse_iso_dt(cand.get("next_retry_at"))
            if next_retry is not None and next_retry > now:
                continue
            attempt_count = int(cand.get("attempt_count") or 0) + 1
            claimed = (
                sb.table("ai_analysis_jobs")
                .update(
                    {
                        "status": "running",
                        "attempt_count": attempt_count,
                        "started_at": cand.get("started_at") or now_iso,
                        "heartbeat_at": now_iso,
                        "worker_id": self.worker_id,
                        "updated_at": now_iso,
                    }
                )
                .eq("id", cand["id"])
                .eq("status", "queued")
                .execute()
                .data
                or []
            )
            if claimed:
                return claimed[0]
        return None

    def run_once(self) -> bool:
        """Claim and execute at most one queued job. Returns True if a job was processed."""
        job = self.claim_next_job()
        if not job:
            return False
        AIService.execute_analysis_job(
            job["id"],
            job["incident_id"],
            worker_id=self.worker_id,
            already_claimed=True,
        )
        return True

    async def run_loop(self, stop_event: asyncio.Event) -> None:
        """Async polling loop suitable for FastAPI lifespan supervision."""
        settings = get_settings()
        try:
            recovered = await asyncio.to_thread(self.recover_stale_jobs)
            if recovered:
                logger.info("Recovered %d stale AI analysis jobs on worker startup.", recovered)
        except Exception as exc:
            logger.warning("Initial stale job recovery skipped: %s", exc.__class__.__name__)

        while not stop_event.is_set():
            try:
                processed = await asyncio.to_thread(self.run_once)
                if processed:
                    continue
            except Exception as exc:
                logger.warning("AI worker poll error: %s", exc.__class__.__name__)
            try:
                await asyncio.wait_for(
                    stop_event.wait(),
                    timeout=settings.ai_worker_poll_interval_seconds,
                )
            except asyncio.TimeoutError:
                pass


def main() -> None:
    """Standalone durable worker entrypoint."""
    settings = get_settings()
    logging.basicConfig(level=getattr(logging, settings.log_level.upper(), logging.INFO))
    worker = DurableAIWorker()
    stop_requested = False

    def _handle_sig(_signum, _frame):
        nonlocal stop_requested
        stop_requested = True

    signal.signal(signal.SIGINT, _handle_sig)
    signal.signal(signal.SIGTERM, _handle_sig)

    logger.info("Starting standalone ResolveAI durable worker (%s).", worker.worker_id)
    try:
        recovered = worker.recover_stale_jobs()
        if recovered:
            logger.info("Recovered %d stale jobs on startup.", recovered)
    except Exception as exc:
        logger.warning("Startup stale job recovery failed: %s", exc.__class__.__name__)

    while not stop_requested:
        try:
            processed = worker.run_once()
            if processed:
                continue
        except Exception as exc:
            logger.error("Worker loop error: %s", exc.__class__.__name__)
        time.sleep(settings.ai_worker_poll_interval_seconds)


if __name__ == "__main__":
    sys.exit(main())

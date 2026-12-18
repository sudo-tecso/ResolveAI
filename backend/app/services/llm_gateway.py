import time
from typing import Protocol

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings


class LLMProvider(Protocol):
    """Replaceable LLM gateway interface."""

    def check_health(self) -> tuple[bool, str]: ...
    def smoke_test(self) -> dict: ...


class OllamaGateway:
    """Local Ollama HTTP gateway with strict timeouts and safe error handling."""

    def __init__(self, base_url: str, model: str, timeout_seconds: float = 60.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.timeout_seconds = timeout_seconds

    def check_health(self) -> tuple[bool, str]:
        """Verify Ollama daemon is reachable and the configured model tag is available."""
        try:
            with httpx.Client(timeout=3.0) as client:
                resp = client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                models = resp.json().get("models") or []
                names = {m.get("name", "") for m in models}
                if self.model in names or any(n.startswith(f"{self.model}:") for n in names):
                    return True, f"ready ({self.model})"
                return False, f"model_missing ({self.model})"
        except httpx.TimeoutException:
            return False, "timeout"
        except Exception:
            return False, "unreachable"

    def smoke_test(self) -> dict:
        """Execute a minimal non-sensitive prompt against Ollama to verify inference latency."""
        started = time.perf_counter()
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.post(
                    f"{self.base_url}/api/generate",
                    json={
                        "model": self.model,
                        "prompt": "Respond with the single word: READY",
                        "stream": False,
                        "options": {"temperature": 0.0, "num_predict": 8},
                    },
                )
                resp.raise_for_status()
                data = resp.json()
        except httpx.TimeoutException as exc:
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Local Ollama inference timed out during smoke test.",
            ) from exc
        except httpx.HTTPStatusError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Ollama returned HTTP {exc.response.status_code}. Verify model '{self.model}' is pulled.",
            ) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Local Ollama service is unreachable.",
            ) from exc

        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 1)
        return {
            "provider": "ollama",
            "model": self.model,
            "status": "ok",
            "elapsed_ms": elapsed_ms,
            "response_preview": (data.get("response") or "").strip()[:40],
        }


def get_llm_gateway() -> LLMProvider:
    """Factory returning the configured LLM provider (replaceable without touching routes)."""
    settings = get_settings()
    if settings.llm_provider == "ollama":
        return OllamaGateway(
            base_url=settings.ollama_base_url,
            model=settings.ollama_model,
            timeout_seconds=settings.ollama_timeout_seconds,
        )
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail=f"Unsupported LLM_PROVIDER: {settings.llm_provider}",
    )

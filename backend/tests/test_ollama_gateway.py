import httpx
from fastapi.testclient import TestClient

from app.core.security import AuthenticatedUser, get_current_user
from app.main import app
from app.services.llm_gateway import OllamaGateway


def _eng() -> AuthenticatedUser:
    return AuthenticatedUser(
        id="eng-1",
        email="eng@meridianbank.internal",
        full_name="Daniel Kim",
        role_id="r-1",
        role_name="IT Support Engineer",
        department="Core Infrastructure",
        is_active=True,
    )


def test_ollama_gateway_health_ready_and_missing_model(monkeypatch) -> None:
    class _FakeResp:
        def __init__(self, models):
            self._models = models

        def raise_for_status(self):
            return None

        def json(self):
            return {"models": self._models}

    class _FakeClient:
        def __init__(self, models):
            self._models = models

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def get(self, *_):
            return _FakeResp(self._models)

    monkeypatch.setattr("app.services.llm_gateway.httpx.Client", lambda timeout=3.0: _FakeClient([{"name": "gemma4:e4b"}]))
    ok, detail = OllamaGateway("http://localhost:11434", "gemma4:e4b").check_health()
    assert ok is True
    assert "gemma4:e4b" in detail

    monkeypatch.setattr("app.services.llm_gateway.httpx.Client", lambda timeout=3.0: _FakeClient([{"name": "other:latest"}]))
    ok2, detail2 = OllamaGateway("http://localhost:11434", "gemma4:e4b").check_health()
    assert ok2 is False
    assert "model_missing" in detail2


def test_ollama_smoke_test_timeout_returns_safe_504(monkeypatch) -> None:
    class _TimeoutClient:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def post(self, *_args, **_kwargs):
            raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr("app.services.llm_gateway.httpx.Client", lambda timeout=60.0: _TimeoutClient())
    app.dependency_overrides[get_current_user] = _eng
    client = TestClient(app)
    resp = client.post("/api/v1/ai/smoke-test")
    app.dependency_overrides.clear()
    assert resp.status_code == 504
    assert "timed out" in resp.json()["detail"].lower()


def test_ai_health_and_smoke_test_require_auth() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    assert client.get("/api/v1/ai/health").status_code == 401
    assert client.post("/api/v1/ai/smoke-test").status_code == 401

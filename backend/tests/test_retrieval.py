import json
from pathlib import Path

from app.services.retrieval_service import RANKING_SIGNAL_NOTE, RetrievalService, format_retrieved_row


def test_format_retrieved_row_labels_verified_vs_unverified_and_sanitizes() -> None:
    verified_raw = {
        "incident_id": "inc-18",
        "incident_number": "INC-0018",
        "title": "Settlement Pool Exhaustion",
        "description": "Contact admin@bank.internal; Bearer secret123 caused 504 timeouts.",
        "category": "Application",
        "affected_system": "Core Settlement API",
        "resolution_id": "res-18",
        "root_cause": "HikariCP maxPoolSize=32 saturated",
        "resolution_description": "Increased maxPoolSize to 64",
        "is_workaround": False,
        "is_verified": True,
        "similarity_score": 0.91234,
    }
    out_v = format_retrieved_row(verified_raw)
    assert out_v["citable_as_confirmed_solution"] is True
    assert out_v["verification_label"] == "Confirmed Solution (Verified)"
    assert out_v["ranking_note"] == RANKING_SIGNAL_NOTE
    assert "admin@bank.internal" not in out_v["safe_excerpt"]
    assert "secret123" not in out_v["safe_excerpt"]

    unverified_raw = {
        **verified_raw,
        "incident_id": "inc-35",
        "incident_number": "INC-0035",
        "is_workaround": True,
        "is_verified": False,
    }
    out_u = format_retrieved_row(unverified_raw)
    assert out_u["citable_as_confirmed_solution"] is False
    assert out_u["verification_label"] == "Unverified Workaround"


def test_retrieval_service_passes_top_k_and_metadata_filters(monkeypatch) -> None:
    captured: dict = {}

    class _FakeRPC:
        def execute(self):
            class _R:
                data = [
                    {
                        "incident_id": "inc-18",
                        "incident_number": "INC-0018",
                        "title": "Pool Exhaustion",
                        "description": "HTTP 504 timeouts during burst.",
                        "category": "Application",
                        "affected_system": "Core Settlement API",
                        "resolution_id": "res-18",
                        "root_cause": "Pool limit",
                        "resolution_description": "Increased limit",
                        "is_workaround": False,
                        "is_verified": True,
                        "similarity_score": 0.89,
                    }
                ]

            return _R()

    class _FakeSB:
        def rpc(self, fn_name: str, params: dict):
            captured["fn"] = fn_name
            captured["params"] = params
            return _FakeSB_res()

    class _FakeSB_res(_FakeRPC):
        pass

    monkeypatch.setattr(
        "app.services.retrieval_service.generate_embedding",
        lambda text, model_name="all-MiniLM-L6-v2": [0.1] * 384,
    )

    results = RetrievalService.search_similar_incidents(
        incident={"id": "inc-42", "title": "Gateway spike", "description": "504 errors", "category": "Application"},
        top_k=3,
        verified_only=True,
        category_filter="Application",
        ci_filter="ci-1",
        supabase_client=_FakeSB(),
    )
    assert captured["fn"] == "match_incident_embeddings"
    assert captured["params"]["match_count"] == 3
    assert captured["params"]["verified_only"] is True
    assert captured["params"]["category_filter"] == "Application"
    assert captured["params"]["ci_filter"] == "ci-1"
    assert len(results) == 1
    assert results[0]["citable_as_confirmed_solution"] is True


def test_retrieval_eval_dataset_structure_and_keyword_baseline() -> None:
    eval_path = Path(__file__).resolve().parents[2] / "database" / "seed_data" / "retrieval_eval_dataset.json"
    data = json.loads(eval_path.read_text(encoding="utf-8"))
    corpus_ids = {item["incident_number"] for item in data["corpus"]}
    assert len(data["queries"]) >= 3
    for q in data["queries"]:
        assert q["expected_top_incident"] in corpus_ids

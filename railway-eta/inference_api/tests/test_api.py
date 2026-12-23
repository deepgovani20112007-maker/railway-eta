from app.main import create_app
from fastapi.testclient import TestClient

from conftest import make_payload


def test_health_ok(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok" and r.json()["model_version"] == "test-1"


def test_health_503_without_artifacts(tmp_path):
    with TestClient(create_app(tmp_path)) as c:
        assert c.get("/health").status_code == 503
        assert c.post("/v1/predict-route-eta", json=make_payload()).status_code == 503


def test_prediction_route_requires_configured_key(artifact_dir):
    with TestClient(create_app(artifact_dir, api_key="test-secret")) as c:
        assert c.post("/v1/predict-route-eta", json=make_payload()).status_code == 401
        assert c.post("/v1/predict-route-eta", json=make_payload(), headers={"X-Inference-Key": "wrong"}).status_code == 401
        response = c.post("/v1/predict-route-eta", json=make_payload(), headers={"X-Inference-Key": "test-secret"})
        assert response.status_code == 200
        assert response.json()["train_id"] == "WR1001"


def test_predict_shape_and_invariants(client):
    r = client.post("/v1/predict-route-eta", json=make_payload())
    assert r.status_code == 200
    body = r.json()
    assert [s["station_seq"] for s in body["stops"]] == [2, 3, 4]
    for s in body["stops"]:
        assert s["predicted_delay_min"] >= 0
        assert s["p10_delay_min"] <= s["predicted_delay_min"] <= s["p90_delay_min"]
        assert s["eta_iso"].endswith("Z") and s["primary_delay_driver"]
        assert "Baseline Drift" in s["contributions"]


def test_eta_equals_schedule_plus_delay(client):
    from datetime import datetime, timedelta
    s = client.post("/v1/predict-route-eta", json=make_payload()).json()["stops"][1]
    sched = datetime.fromisoformat(s["scheduled_arrival_iso"])
    eta = datetime.fromisoformat(s["eta_iso"])
    assert abs((eta - sched) - timedelta(minutes=s["predicted_delay_min"])) < timedelta(seconds=1)


def test_delay_never_negative_even_when_ahead(client):
    r = client.post("/v1/predict-route-eta", json=make_payload(current_delay_min=-20, weather_severity=0))
    assert all(s["predicted_delay_min"] >= 0 for s in r.json()["stops"])


def test_validation_rejects_bad_weather(client):
    assert client.post("/v1/predict-route-eta", json=make_payload(weather_severity=7)).status_code == 422


def test_validation_rejects_non_increasing_sequence(client):
    p = make_payload(current_station_seq=3)
    assert client.post("/v1/predict-route-eta", json=p).status_code == 422


def test_validation_rejects_empty_stops(client):
    assert client.post("/v1/predict-route-eta", json=make_payload(remaining_stops=[])).status_code == 422

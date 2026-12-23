from __future__ import annotations

import hmac
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from .config import artifact_dir
from .predictor import EtaPredictor
from .schemas import HealthResponse, PredictRouteRequest, PredictRouteResponse

log = logging.getLogger("inference")


def create_app(artifacts: Path | None = None, api_key: str | None = None) -> FastAPI:
    configured_api_key = api_key if api_key is not None else os.getenv("INFERENCE_API_KEY", "")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        path = artifacts or artifact_dir()
        try:
            app.state.predictor = EtaPredictor(path)
            log.info("loaded model %s from %s", app.state.predictor.model_version, path)
        except Exception as exc:  # readiness stays false; /health reports 503
            app.state.predictor = None
            log.error("could not load artifacts from %s: %s", path, exc)
        yield

    app = FastAPI(title="Train ETA Inference API", version="1.0.0", lifespan=lifespan)

    @app.get("/health", response_model=HealthResponse)
    def health(request: Request):
        p: EtaPredictor | None = request.app.state.predictor
        if p is None:
            return JSONResponse(status_code=503, content={"status": "not_ready"})
        return HealthResponse(status="ok", model_version=p.model_version, metrics=p.metrics)

    @app.post("/v1/predict-route-eta", response_model=PredictRouteResponse)
    def predict(
        req: PredictRouteRequest,
        request: Request,
        inference_key: str | None = Header(default=None, alias="X-Inference-Key"),
    ):
        if configured_api_key and (
            inference_key is None or not hmac.compare_digest(inference_key, configured_api_key)
        ):
            raise HTTPException(status_code=401, detail="invalid inference credentials")
        p: EtaPredictor | None = request.app.state.predictor
        if p is None:
            raise HTTPException(status_code=503, detail="model artifacts not loaded")
        stops = p.predict_route(req)
        return PredictRouteResponse(
            train_id=req.train_id, model_version=p.model_version, stops=stops,
            generated_at=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        )

    return app


app = create_app()

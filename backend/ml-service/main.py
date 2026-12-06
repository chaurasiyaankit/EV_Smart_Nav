"""Legacy standalone ML service (superseded by unified backend/ai-engine/main.py on port 8000)."""

import math
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
import numpy as np
import pandas as pd
from prophet import Prophet
from pydantic import BaseModel, Field
from sklearn.cluster import KMeans
from typing import List
import uvicorn

app = FastAPI(title="EV Infrastructure AI API (Legacy Standalone)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:5173",
        "http://localhost:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class Location(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)


class PlacementRequest(BaseModel):
    zones: List[Location] = Field(..., min_length=1, max_length=5000)
    num_clusters: int = Field(default=5, ge=1, le=50)


class Candidate(BaseModel):
    name: str
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    traffic: float
    ev_density: float
    population: float
    competitor_dist: float


class ScoreRequest(BaseModel):
    candidates: List[Candidate] = Field(..., min_length=1, max_length=2000)


@app.post("/placement/cluster")
def cluster_zones(request: PlacementRequest):
    if not request.zones:
        raise HTTPException(status_code=400, detail="No zones provided")

    coords_deg = np.array([[z.lat, z.lng] for z in request.zones], dtype=float)
    lon_scale = max(0.1, math.cos(math.radians(float(np.mean(coords_deg[:, 0])))))
    coords = np.column_stack([coords_deg[:, 1] * lon_scale, coords_deg[:, 0]])

    kmeans = KMeans(n_clusters=min(len(coords), request.num_clusters), random_state=42, n_init=10)
    kmeans.fit(coords)

    centroids = kmeans.cluster_centers_
    return {"clusters": [{"lat": float(c[1]), "lng": float(c[0] / lon_scale)} for c in centroids]}


@app.post("/placement/score")
def score_candidates(request: ScoreRequest):
    results = []
    for c in request.candidates:
        score = (0.30 * c.traffic) + (0.25 * c.ev_density) + (0.25 * c.competitor_dist) + (0.15 * c.population) + (0.05 * 80)
        results.append({
            "name": c.name,
            "lat": c.lat,
            "lng": c.lng,
            "score": round(score, 1),
            "roi_pct": round(score * 0.25, 1),
            "cost_lakhs": round((c.population * 2 + c.competitor_dist) * 0.5 + 15, 1),
        })
    results.sort(key=lambda x: x["score"], reverse=True)
    return {"scored_candidates": results}


@app.get("/forecast")
def get_forecast(zone: str = "default", weeks: int = Query(default=26, ge=1, le=104)):
    rng = np.random.default_rng(42)
    dates = pd.date_range(start=pd.Timestamp.today().normalize() - pd.Timedelta(weeks=52), periods=52, freq='W')
    y = np.linspace(1000, 2500, 52) + rng.normal(0, 100, 52)
    df = pd.DataFrame({'ds': dates, 'y': y})

    model = Prophet(weekly_seasonality=True)
    model.fit(df)

    future = model.make_future_dataframe(periods=weeks, freq='W')
    forecast = model.predict(future)

    results = forecast[['ds', 'yhat', 'yhat_lower', 'yhat_upper']].tail(weeks).reset_index(drop=True)

    return {
        "forecast": [
            {
                "week": i + 1,
                "timestamp": str(row['ds']),
                "yhat": float(row['yhat']),
                "yhat_lower": float(row['yhat_lower']),
                "yhat_upper": float(row['yhat_upper']),
            }
            for i, row in results.iterrows()
        ],
        "trend": "increasing" if results.iloc[-1]['yhat'] > results.iloc[0]['yhat'] else "decreasing",
        "confidence": 0.85,
        "data_source": "synthetic_demo_baseline",
    }


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8002)

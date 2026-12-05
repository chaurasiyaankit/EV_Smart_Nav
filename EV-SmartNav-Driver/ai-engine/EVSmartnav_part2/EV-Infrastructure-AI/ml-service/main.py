from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import pandas as pd
from prophet import Prophet
from sklearn.cluster import KMeans
import xgboost as xgb
import joblib
import os
import uvicorn
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Dict

app = FastAPI(title="EV Infrastructure AI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class Location(BaseModel):
    lat: float
    lng: float

class PlacementRequest(BaseModel):
    zones: List[Location]
    num_clusters: int = 5

class Candidate(BaseModel):
    name: str
    lat: float
    lng: float
    traffic: float
    ev_density: float
    population: float
    competitor_dist: float

class ScoreRequest(BaseModel):
    candidates: List[Candidate]

@app.post("/placement/cluster")
def cluster_zones(request: PlacementRequest):
    if not request.zones:
        raise HTTPException(status_code=400, detail="No zones provided")
    
    coords = [[z.lng, z.lat] for z in request.zones]
    kmeans = KMeans(n_clusters=min(len(coords), request.num_clusters), random_state=42, n_init=10)
    kmeans.fit(coords)
    
    centroids = kmeans.cluster_centers_
    return {"clusters": [{"lat": c[1], "lng": c[0]} for c in centroids]}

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
            "cost_lakhs": round((c.population * 2 + c.competitor_dist) * 0.5 + 15, 1)
        })
    results.sort(key=lambda x: x["score"], reverse=True)
    return {"scored_candidates": results}

@app.get("/forecast")
def get_forecast(zone: str = "default", weeks: int = 26):
    import numpy as np
    # Generate mock historical data
    np.random.seed(42)
    dates = pd.date_range(start=pd.Timestamp.today() - pd.Timedelta(weeks=52), periods=52, freq='W')
    y = np.linspace(1000, 2500, 52) + np.random.normal(0, 100, 52)
    df = pd.DataFrame({'ds': dates, 'y': y})
    
    model = Prophet(weekly_seasonality=True)
    model.fit(df)
    
    future = model.make_future_dataframe(periods=weeks, freq='W')
    forecast = model.predict(future)
    
    results = forecast[['ds', 'yhat', 'yhat_lower', 'yhat_upper']].tail(weeks)
    
    return {
        "forecast": [
            {
                "week": i+1,
                "timestamp": str(row['ds']),
                "yhat": float(row['yhat']),
                "yhat_lower": float(row['yhat_lower']),
                "yhat_upper": float(row['yhat_upper'])
            }
            for i, row in results.iterrows()
        ],
        "trend": "increasing" if results.iloc[-1]['yhat'] > results.iloc[0]['yhat'] else "decreasing",
        "confidence": 0.85
    }

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)

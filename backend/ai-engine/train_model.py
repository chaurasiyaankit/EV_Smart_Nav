from datetime import datetime, timezone
import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from xgboost import XGBRegressor


def train_and_evaluate() -> dict:
    """Train the synthetic EV energy drain model and record holdout evaluation metrics."""
    # 1. Generate Synthetic Data
    print("Generating synthetic EV telemetry data...")
    np.random.seed(42)
    n_samples = 10000

    # Features:
    # distance_km: 1 to 500 km
    # avg_speed_kmh: 30 to 120 km/h
    # elevation_change_m: -1000 to +1000 meters (negative means downhill)
    # traffic_factor: 1.0 (clear) to 2.0 (heavy stop-and-go)
    distance_km = np.random.uniform(1, 500, n_samples)
    avg_speed_kmh = np.random.uniform(30, 120, n_samples)
    elevation_change_m = np.random.uniform(-1000, 1000, n_samples)
    traffic_factor = np.random.uniform(1.0, 2.0, n_samples)

    # Base consumption: ~0.15 kWh per km for a standard EV
    base_drain = distance_km * 0.15

    # Modifiers
    # Higher speed increases drag (aerodynamic drag scales with velocity squared)
    speed_modifier = 1 + ((avg_speed_kmh - 60) / 60) ** 2 * 0.5

    # Elevation: uphill adds drain, downhill regens
    # ~0.002 kWh per meter of elevation change
    elevation_modifier = elevation_change_m * 0.002

    # Traffic increases drain due to idling/HVAC and stop-and-go
    traffic_modifier = traffic_factor * 1.1

    # Target: battery_drain_kwh
    # We add some random noise to simulate weather/driver behavior
    noise = np.random.normal(0, 1.5, n_samples)
    battery_drain_kwh = (base_drain * speed_modifier * traffic_modifier) + elevation_modifier + noise

    # Ensure no negative drain (even with heavy regen, it's limited)
    battery_drain_kwh = np.maximum(battery_drain_kwh, 0.0)

    df = pd.DataFrame({
        'distance_km': distance_km,
        'avg_speed_kmh': avg_speed_kmh,
        'elevation_change_m': elevation_change_m,
        'traffic_factor': traffic_factor,
        'battery_drain_kwh': battery_drain_kwh,
    })

    feature_names = ['distance_km', 'avg_speed_kmh', 'elevation_change_m', 'traffic_factor']
    X = df[feature_names]
    y = df['battery_drain_kwh']

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    # 2. Train XGBoost Model
    print("Training XGBoost Energy Prediction Model...")
    model = XGBRegressor(n_estimators=100, learning_rate=0.1, max_depth=5, random_state=42)
    model.fit(X_train, y_train)

    # 3. Evaluate on 20% holdout split
    preds = model.predict(X_test)
    rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
    mae = float(mean_absolute_error(y_test, preds))
    r2 = float(r2_score(y_test, preds))
    print(f"Model RMSE: {rmse:.4f} kWh | MAE: {mae:.4f} kWh | R2: {r2:.4f}")

    # 4. Save the model in XGBoost's cross-version JSON format (plus joblib fallback) and metrics metadata
    base_dir = os.path.dirname(os.path.abspath(__file__))
    model_json_path = os.path.join(base_dir, 'ev_energy_model.json')
    model.save_model(model_json_path)
    model_path = os.path.join(base_dir, 'ev_energy_model.joblib')
    joblib.dump(model, model_path)

    metadata = {
        'model_name': 'XGBoost Energy Consumption Regressor',
        'model_version': '1.1.0',
        'data_source': 'synthetic_telemetry',
        'training_note': (
            'Trained on synthetic physics-guided EV telemetry (10,000 samples, 80/20 holdout split); '
            'real vehicle telematics will improve calibration in future releases.'
        ),
        'features': feature_names,
        'sample_count': int(n_samples),
        'train_samples': int(len(X_train)),
        'test_samples': int(len(X_test)),
        'metrics': {
            'rmse_kwh': round(rmse, 4),
            'mae_kwh': round(mae, 4),
            'r2': round(r2, 4),
        },
        'trained_at': datetime.now(timezone.utc).isoformat(),
    }
    meta_path = os.path.join(base_dir, 'ev_energy_model.meta.json')
    with open(meta_path, 'w', encoding='utf-8') as f:
        json.dump(metadata, f, indent=2)

    print(f"Model saved successfully to {model_json_path}, {model_path}, and {meta_path}")
    return metadata


if __name__ == '__main__':
    train_and_evaluate()

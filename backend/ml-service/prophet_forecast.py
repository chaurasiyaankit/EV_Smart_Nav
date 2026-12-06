# Python ML Service
# Time-Series Demand Forecasting using Facebook Prophet

import pandas as pd
from prophet import Prophet
import json

def generate_demand_forecast(historical_csv_path, forecast_weeks=26, confidence_interval=0.95):
    """
    Fits an additive model to historical charging session peaks and forecasts future requirements.
    
    Parameters:
    - historical_csv_path: String path to raw logs containing columns ['ds', 'y']
    - forecast_weeks: Int forecasting scope in weeks (default: 26)
    - confidence_interval: Float confidence bounds width (default: 0.95)
    """
    print(f"Loading data logs from: {historical_csv_path}...")
    df = pd.read_csv(historical_csv_path)
    
    # Initialize Prophet model with weekly and yearly seasonality active
    model = Prophet(
        interval_width=confidence_interval,
        weekly_seasonality=True,
        yearly_seasonality=True,
        daily_seasonality=False
    )
    
    print("Fitting Bayesian regressor curves...")
    model.fit(df)
    
    # Create future projection dates dataframe
    future = model.make_future_dataframe(periods=forecast_weeks, freq='W')
    
    print("Projecting forecast values...")
    forecast = model.predict(future)
    
    # Extract forecast, upper and lower bounds columns
    forecast_results = forecast[['ds', 'yhat', 'yhat_lower', 'yhat_upper']].tail(forecast_weeks)
    
    # Convert to JSON structures
    results = []
    for idx, row in forecast_results.iterrows():
        results.append({
            "timestamp": str(row['ds']),
            "forecast": float(row['yhat']),
            "lower_bound": float(row['yhat_lower']),
            "upper_bound": float(row['yhat_upper'])
        })
        
    print("Bayesian time-series forecasting completed successfully.")
    return results

if __name__ == "__main__":
    # Test script entry
    print("Prophet Forecast Model Loaded.")

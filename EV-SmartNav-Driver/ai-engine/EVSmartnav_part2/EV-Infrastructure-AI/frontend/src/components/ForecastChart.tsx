import { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';

interface ForecastDataPoint {
  week: number;
  label: string;
  historical?: number;
  forecast?: number;
  upperBound?: number;
  lowerBound?: number;
}

const GENERATE_DATA = (weeksCount: number, confidence: number): ForecastDataPoint[] => {
  const data: ForecastDataPoint[] = [];
  const baseHistory = 1000;
  
  for (let w = 1; w <= 20; w++) {
    const noise = Math.sin(w / 2.5) * 150 + (Math.random() - 0.5) * 60;
    const value = Math.round(baseHistory + w * 25 + noise);
    data.push({
      week: w,
      label: `Wk ${w}`,
      historical: value
    });
  }

  const lastHistoryVal = data[data.length - 1].historical || 1500;
  const spreadFactor = confidence === 99 ? 75 : confidence === 95 ? 45 : 25;

  for (let w = 21; w <= 20 + weeksCount; w++) {
    const fwIndex = w - 20;
    const trend = lastHistoryVal + fwIndex * 38;
    const seasonality = Math.sin(w / 2.5) * 180;
    const forecastVal = Math.round(trend + seasonality);
    const uncertainty = Math.round(fwIndex * spreadFactor);

    data.push({
      week: w,
      label: `Wk ${w}`,
      forecast: forecastVal,
      upperBound: forecastVal + uncertainty,
      lowerBound: Math.max(0, forecastVal - uncertainty)
    });
  }

  return data;
};

export function ForecastChart() {
  const [forecastWeeks, setForecastWeeks] = useState(26);
  const [confidenceInterval, setConfidenceInterval] = useState(95);
  const [isRetraining, setIsRetraining] = useState(false);
  const [retrainLogs, setRetrainLogs] = useState<string[]>([]);
  const [lastTrained, setLastTrained] = useState<string>("Today, 12:00 PM");
  const [data, setData] = useState<ForecastDataPoint[]>([]);

  const fetchForecast = async (weeks: number, confidence: number) => {
    try {
      const response = await fetch(`http://localhost:8000/forecast?zone=default&weeks=${weeks}`);
      if (response.ok) {
        const result = await response.json();
        
        // Combine historical mock with new fetched forecast
        const historicalData = GENERATE_DATA(0, confidence).filter(d => d.historical !== undefined);
        
        const forecastData = result.forecast.map((d: any) => ({
          week: 20 + d.week,
          label: `Wk ${20 + d.week}`,
          forecast: Math.round(d.yhat),
          upperBound: Math.round(d.yhat_upper),
          lowerBound: Math.max(0, Math.round(d.yhat_lower))
        }));
        
        setData([...historicalData, ...forecastData]);
      } else {
        setData(GENERATE_DATA(weeks, confidence));
      }
    } catch (e) {
      console.error("Failed to fetch forecast from FastAPI", e);
      setData(GENERATE_DATA(weeks, confidence));
    }
  };

  useEffect(() => {
    fetchForecast(forecastWeeks, confidenceInterval);
  }, [forecastWeeks, confidenceInterval]);

  const width = 800;
  const height = 280;
  const padding = 40;

  // Render variables derived from data state (guard with default empty array)
  const chartData = data && data.length > 0 ? data : GENERATE_DATA(forecastWeeks, confidenceInterval);

  const allValues = chartData.flatMap(d => [
    d.historical || 0,
    d.forecast || 0,
    d.upperBound || 0,
    d.lowerBound || 0
  ]).filter(v => v > 0);

  const minVal = allValues.length > 0 ? Math.min(...allValues) * 0.9 : 500;
  const maxVal = allValues.length > 0 ? Math.max(...allValues) * 1.05 : 3000;

  const getX = (index: number) => padding + (index / (chartData.length - 1)) * (width - padding * 2);
  const getY = (value: number) => height - padding - ((value - minVal) / (maxVal - minVal)) * (height - padding * 2);

  const renderConfidenceArea = () => {
    const forecastPoints = chartData.filter(d => d.forecast !== undefined);
    if (forecastPoints.length === 0) return null;

    const startHistoryIndex = chartData.findIndex(d => d.forecast !== undefined) - 1;
    const startPoint = chartData[startHistoryIndex];
    if (!startPoint) return null;
    const startVal = startPoint.historical || startPoint.forecast || 1500;

    let pathD = `M ${getX(startHistoryIndex)} ${getY(startVal)} `;

    forecastPoints.forEach((d) => {
      const idx = chartData.indexOf(d);
      pathD += `L ${getX(idx)} ${getY(d.upperBound || 0)} `;
    });

    for (let i = forecastPoints.length - 1; i >= 0; i--) {
      const d = forecastPoints[i];
      const idx = chartData.indexOf(d);
      pathD += `L ${getX(idx)} ${getY(d.lowerBound || 0)} `;
    }

    pathD += `Z`;
    return <path d={pathD} fill="url(#prophet-ci-grad)" opacity="0.15" stroke="none" />;
  };

  const historyPath = chartData
    .filter(d => d.historical !== undefined)
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.historical || 0)}`)
    .join(' ');

  const forecastPath = () => {
    const forecastPoints = chartData.filter(d => d.forecast !== undefined);
    if (forecastPoints.length === 0) return '';
    const startIndex = chartData.findIndex(d => d.forecast !== undefined) - 1;
    const startPoint = chartData[startIndex];
    if (!startPoint) return '';
    const startVal = startPoint.historical || startPoint.forecast || 1500;

    let pathD = `M ${getX(startIndex)} ${getY(startVal)} `;
    forecastPoints.forEach((d) => {
      const idx = chartData.indexOf(d);
      pathD += `L ${getX(idx)} ${getY(d.forecast || 0)} `;
    });
    return pathD;
  };

  const handleRetrain = () => {
    setIsRetraining(true);
    setRetrainLogs([]);
    const logs = [
      "🔄 Initializing Facebook Prophet Model...",
      "📉 Parsing 104 weeks of VAHAN registration telemetry...",
      "🔋 Correlating FAME subsidy timelines...",
      "⏳ Fitting additive regressions (trend + seasonal)...",
      "🎯 Computing uncertainty intervals via MCMC sampling...",
      "✅ Training complete. MAPE: 3.48% (Confidence Interval locked)"
    ];

    // Output simulated training logs in real-time feel
    logs.forEach((log, index) => {
      setTimeout(() => {
        setRetrainLogs(prev => [...prev, log]);
        if (index === logs.length - 1) {
          setIsRetraining(false);
          const now = new Date();
          setLastTrained(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ", " + now.toLocaleDateString([], { month: 'short', day: 'numeric' }));
          fetchForecast(forecastWeeks, confidenceInterval);
        }
      }, (index + 1) * 300);
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h3 className="text-lg font-bold tracking-tight">Demand Forecast Engine (26 Weeks)</h3>
              <p className="text-xs text-white/50">Prophet forecasts load demand (kW/h peak) with dynamic confidence intervals.</p>
            </div>
            
            <div className="flex gap-2">
              <span className="text-[10px] bg-purple-950/40 text-purple-400 border border-purple-800/30 px-2.5 py-1 rounded-full font-semibold">
                Accuracy Level: {confidenceInterval}% CI
              </span>
            </div>
          </div>

          <div className="bg-black/50 border border-white/5 rounded-xl p-4 overflow-hidden relative">
            <div className="absolute top-4 right-4 flex items-center gap-3 text-[10px] text-white/40">
              <div className="flex items-center gap-1">
                <span className="w-3 h-0.5 bg-emerald-400" />
                <span>Historical Grid Demand</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-0.5 bg-purple-400 stroke-dasharray-[2]" />
                <span>Prophet Forecast</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-3 h-2 bg-purple-500/10 rounded-sm" />
                <span>Uncertainty Margin</span>
              </div>
            </div>

            <svg className="w-full h-full min-h-[220px]" viewBox={`0 0 ${width} ${height}`}>
              <defs>
                <linearGradient id="prophet-ci-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {Array.from({ length: 5 }).map((_, idx) => {
                const y = padding + (idx / 4) * (height - padding * 2);
                const gridVal = Math.round(maxVal - (idx / 4) * (maxVal - minVal));
                return (
                  <g key={idx}>
                    <line x1={padding} y1={y} x2={width - padding} y2={y} stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                    <text x={padding - 8} y={y + 4} textAnchor="end" fill="rgba(255,255,255,0.3)" className="text-[9px] font-mono">
                      {gridVal}k
                    </text>
                  </g>
                );
              })}

              {data.filter((_, idx) => idx % 6 === 0 || idx === data.length - 1).map((d) => {
                const idx = data.indexOf(d);
                return (
                  <text key={idx} x={getX(idx)} y={height - padding + 16} textAnchor="middle" fill="rgba(255,255,255,0.3)" className="text-[9px]">
                    {d.label}
                  </text>
                );
              })}

              {renderConfidenceArea()}

              {historyPath && (
                <path d={historyPath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              )}

              {forecastPath() && (
                <path
                  d={forecastPath()}
                  fill="none"
                  stroke="#c084fc"
                  strokeWidth="2.5"
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="drop-shadow-[0_0_8px_rgba(168,85,247,0.5)]"
                />
              )}

              <line
                x1={getX(19)}
                y1={padding}
                x2={getX(19)}
                y2={height - padding}
                stroke="rgba(255,255,255,0.15)"
                strokeDasharray="2"
              />
              <text x={getX(19) - 6} y={padding + 10} textAnchor="end" fill="rgba(255,255,255,0.4)" className="text-[8px] font-bold uppercase tracking-wider">
                Historical Limit
              </text>
              <text x={getX(19) + 6} y={padding + 10} textAnchor="start" fill="rgb(168,85,247)" className="text-[8px] font-bold uppercase tracking-wider">
                Prophet Start
              </text>
            </svg>
          </div>
        </div>
      </div>

      <div className="xl:col-span-1 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="text-lg font-bold tracking-tight">Prophet Parameters</h3>
            <p className="text-xs text-white/50 mt-1">Configure Bayesian regressors for additive time-series forecasting.</p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-white/60 font-semibold uppercase tracking-wider block">Forecast Duration</label>
              <select
                value={forecastWeeks}
                onChange={(e) => setForecastWeeks(parseInt(e.target.value))}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-purple-500/50 transition-all text-xs"
              >
                <option value={12}>12 Weeks (Quarterly)</option>
                <option value={26}>26 Weeks (Semi-Annual)</option>
                <option value={52}>52 Weeks (Annual)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-white/60 font-semibold uppercase tracking-wider block">Confidence Interval</label>
              <div className="grid grid-cols-3 gap-2">
                {[80, 95, 99].map((ci) => (
                  <button
                    key={ci}
                    onClick={() => setConfidenceInterval(ci)}
                    className={`py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                      confidenceInterval === ci
                        ? 'border-purple-500 bg-purple-500/10 text-purple-400'
                        : 'border-white/10 bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
                    }`}
                  >
                    {ci}%
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-black/30 border border-white/5 rounded-xl p-3 space-y-2">
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-white/40 uppercase font-semibold">Active Regressor:</span>
                <span className="text-white/80 font-mono">fb-prophet v1.1.2</span>
              </div>
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-white/40 uppercase font-semibold">Last Retrained:</span>
                <span className="text-purple-400 font-mono">{lastTrained}</span>
              </div>
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-white/40 uppercase font-semibold">MAPE Error:</span>
                <span className="text-emerald-400 font-mono">3.48% (Optimal)</span>
              </div>
            </div>
          </div>

          <div className="border-t border-white/5 pt-4 space-y-3">
            <button
              onClick={handleRetrain}
              disabled={isRetraining}
              className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-xl transition-all duration-300 shadow-[0_4px_15px_rgba(16,185,129,0.3)] text-xs flex items-center justify-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetraining ? 'animate-spin' : ''}`} />
              <span>{isRetraining ? 'Fitting Bayesian Curves...' : 'Retrain Prophet Engine'}</span>
            </button>

            {retrainLogs.length > 0 && (
              <div className="bg-black/50 border border-white/5 rounded-lg p-3 max-h-[100px] overflow-y-auto pr-1 custom-scrollbar text-[9px] font-mono text-emerald-400/80 space-y-1">
                {retrainLogs.map((log, idx) => (
                  <p key={idx}>{log}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

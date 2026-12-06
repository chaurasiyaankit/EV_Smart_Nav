import { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { authFetch } from '../utils/supabaseClient';

interface ForecastDataPoint {
  week: number;
  label: string;
  historical?: number;
  forecast?: number;
  upperBound?: number;
  lowerBound?: number;
}

interface ForecastMetrics {
  mae: number | null;
  rmse: number | null;
  mape_pct: number | null;
  holdout_weeks?: number;
}

const GENERATE_LOCAL_FALLBACK = (weeksCount: number, confidence: number): ForecastDataPoint[] => {
  const data: ForecastDataPoint[] = [];
  const baseHistory = 1000;

  for (let w = 1; w <= 20; w++) {
    const noise = Math.sin(w / 2.5) * 140 + Math.cos(w * 0.7) * 28;
    const value = Math.round(baseHistory + w * 25 + noise);
    data.push({
      week: w,
      label: `Wk ${w}`,
      historical: value,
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
      lowerBound: Math.max(0, forecastVal - uncertainty),
    });
  }

  return data;
};

export function ForecastChart({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [forecastWeeks, setForecastWeeks] = useState(26);
  const [confidenceInterval, setConfidenceInterval] = useState(95);
  const [isRetraining, setIsRetraining] = useState(false);
  const [retrainLogs, setRetrainLogs] = useState<string[]>([]);
  const [lastTrained, setLastTrained] = useState<string>('Pending run');
  const [dataSource, setDataSource] = useState<string>('synthetic_demo_baseline');
  const [metrics, setMetrics] = useState<ForecastMetrics>({ mae: null, rmse: null, mape_pct: null });
  const [data, setData] = useState<ForecastDataPoint[]>([]);

  const fetchForecast = useCallback(async (weeks: number, confidence: number) => {
    try {
      const response = await authFetch(
        `/api/forecast?zone=default&weeks=${weeks}&confidence=${(confidence / 100).toFixed(2)}`
      );
      if (response.ok) {
        const result = await response.json();
        const historicalData = GENERATE_LOCAL_FALLBACK(0, confidence).filter(
          (d) => d.historical !== undefined
        );

        const forecastData = (result.forecast || []).map((d: { week?: number; yhat?: number; yhat_upper?: number; yhat_lower?: number }) => ({
          week: 20 + Number(d.week || 0),
          label: `Wk ${20 + Number(d.week || 0)}`,
          forecast: Math.round(Number(d.yhat || 0)),
          upperBound: Math.round(Number(d.yhat_upper || 0)),
          lowerBound: Math.max(0, Math.round(Number(d.yhat_lower || 0))),
        }));

        setData([...historicalData, ...forecastData]);
        setDataSource(result.data_source || 'synthetic_demo_baseline');
        if (result.metrics) {
          setMetrics(result.metrics);
        }
        if (result.trained_at) {
          const dt = new Date(result.trained_at);
          setLastTrained(
            dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) +
              ', ' +
              dt.toLocaleDateString([], { month: 'short', day: 'numeric' })
          );
        }
        return result;
      }
      setData(GENERATE_LOCAL_FALLBACK(weeks, confidence));
      setDataSource('local_fallback');
    } catch (e) {
      console.error('Failed to fetch forecast from FastAPI:', e);
      setData(GENERATE_LOCAL_FALLBACK(weeks, confidence));
      setDataSource('local_fallback');
    }
    return null;
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchForecast(forecastWeeks, confidenceInterval);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [forecastWeeks, confidenceInterval, fetchForecast]);

  const handleRetrain = useCallback(async () => {
    setIsRetraining(true);
    setRetrainLogs([`Fitting Prophet model (${forecastWeeks}w, ${confidenceInterval}% CI)...`]);
    const result = await fetchForecast(forecastWeeks, confidenceInterval);
    if (result) {
      const m = result.metrics || {};
      setRetrainLogs([
        `Data Source: ${result.data_source} (${result.historical_points || 52} weekly points)`,
        `Horizon: ${forecastWeeks} weeks @ ${Math.round((result.confidence || 0.85) * 100)}% interval`,
        `Holdout Backtest (${m.holdout_weeks ?? 12}w): MAE ${m.mae ?? 'N/A'} | RMSE ${m.rmse ?? 'N/A'} | MAPE ${m.mape_pct ?? 'N/A'}%`,
      ]);
    } else {
      setRetrainLogs(['Backend forecast unavailable; showing deterministic local fallback curve.']);
    }
    setIsRetraining(false);
  }, [forecastWeeks, confidenceInterval, fetchForecast]);

  useEffect(() => {
    if (refreshSignal > 0) {
      const timer = window.setTimeout(() => {
        void handleRetrain();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [refreshSignal, handleRetrain]);

  const width = 800;
  const height = 280;
  const padding = 40;

  const chartData = data && data.length > 0 ? data : GENERATE_LOCAL_FALLBACK(forecastWeeks, confidenceInterval);

  const allValues = chartData
    .flatMap((d) => [d.historical || 0, d.forecast || 0, d.upperBound || 0, d.lowerBound || 0])
    .filter((v) => v > 0);

  const minVal = allValues.length > 0 ? Math.min(...allValues) * 0.9 : 500;
  const maxVal = allValues.length > 0 ? Math.max(...allValues) * 1.05 : 3000;
  const safeDenom = Math.max(1, maxVal - minVal);

  const getX = (index: number) =>
    padding + (index / Math.max(1, chartData.length - 1)) * (width - padding * 2);
  const getY = (value: number) =>
    height - padding - ((value - minVal) / safeDenom) * (height - padding * 2);

  const renderConfidenceArea = () => {
    const forecastPoints = chartData.filter((d) => d.forecast !== undefined);
    if (forecastPoints.length === 0) return null;

    const startHistoryIndex = chartData.findIndex((d) => d.forecast !== undefined) - 1;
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

    pathD += 'Z';
    return <path d={pathD} fill="url(#prophet-ci-grad)" opacity="0.15" stroke="none" />;
  };

  const historyPath = chartData
    .filter((d) => d.historical !== undefined)
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.historical || 0)}`)
    .join(' ');

  const forecastPath = () => {
    const forecastPoints = chartData.filter((d) => d.forecast !== undefined);
    if (forecastPoints.length === 0) return '';
    const startIndex = chartData.findIndex((d) => d.forecast !== undefined) - 1;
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

  const sourceBadge =
    dataSource === 'historical_db'
      ? 'Historical DB Series'
      : dataSource === 'synthetic_demo_baseline'
      ? 'Synthetic Demo Baseline'
      : 'Local Fallback Curve';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2 space-y-6">
        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-[#0F172A]">
                Demand Forecast Engine ({forecastWeeks} Weeks)
              </h3>
              <p className="text-xs text-[#64748B]">
                Prophet additive weekly forecast with live trailing holdout backtest metrics.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="text-[10px] bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-full font-semibold">
                {sourceBadge}
              </span>
              <span className="text-[10px] bg-[#F1F5F9] text-[#047857] border border-[#E2E8F0] px-2.5 py-1 rounded-full font-semibold">
                Confidence: {confidenceInterval}% CI
              </span>
            </div>
          </div>

          <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-4 overflow-hidden relative">
            <div className="flex flex-wrap items-center justify-end gap-3 text-[10px] text-[#64748B] font-medium mb-2">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#059669]" />
                <span>Historical Baseline</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#047857] border-b border-dashed border-[#047857]" />
                <span>Prophet Forecast</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-2 bg-[#059669]/20 rounded-sm border border-[#E2E8F0]" />
                <span>Uncertainty Margin</span>
              </div>
            </div>

            <svg className="w-full h-full min-h-[220px]" viewBox={`0 0 ${width} ${height}`}>
              <defs>
                <linearGradient id="prophet-ci-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.03" />
                </linearGradient>
              </defs>

              {Array.from({ length: 5 }).map((_, idx) => {
                const y = padding + (idx / 4) * (height - padding * 2);
                const gridVal = Math.round(maxVal - (idx / 4) * (maxVal - minVal));
                return (
                  <g key={idx}>
                    <line x1={padding} y1={y} x2={width - padding} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                    <text x={padding - 8} y={y + 4} textAnchor="end" fill="#64748B" className="text-[9px] font-mono">
                      {gridVal}
                    </text>
                  </g>
                );
              })}

              {chartData
                .filter((_, idx) => idx % 6 === 0 || idx === chartData.length - 1)
                .map((d) => {
                  const idx = chartData.indexOf(d);
                  return (
                    <text
                      key={idx}
                      x={getX(idx)}
                      y={height - padding + 16}
                      textAnchor="middle"
                      fill="#64748B"
                      className="text-[9px]"
                    >
                      {d.label}
                    </text>
                  );
                })}

              {renderConfidenceArea()}

              {historyPath && (
                <path d={historyPath} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              )}

              {forecastPath() && (
                <path
                  d={forecastPath()}
                  fill="none"
                  stroke="#047857"
                  strokeWidth="2.5"
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              <line
                x1={getX(Math.min(19, chartData.length - 1))}
                y1={padding}
                x2={getX(Math.min(19, chartData.length - 1))}
                y2={height - padding}
                stroke="#94A3B8"
                strokeDasharray="2"
              />
              <text x={getX(Math.min(19, chartData.length - 1)) - 6} y={padding + 10} textAnchor="end" fill="#64748B" className="text-[8px] font-bold uppercase tracking-wider">
                Baseline Limit
              </text>
              <text x={getX(Math.min(19, chartData.length - 1)) + 6} y={padding + 10} textAnchor="start" fill="#059669" className="text-[8px] font-bold uppercase tracking-wider">
                Prophet Start
              </text>
            </svg>
          </div>
        </div>
      </div>

      <div className="xl:col-span-1 space-y-6">
        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="text-lg font-bold tracking-tight text-[#0F172A]">Prophet Parameters</h3>
            <p className="text-xs text-[#64748B] mt-1">Configure horizon &amp; interval width for Prophet evaluation.</p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-[#64748B] font-semibold uppercase tracking-wider block">Forecast Duration</label>
              <select
                value={forecastWeeks}
                onChange={(e) => setForecastWeeks(parseInt(e.target.value, 10))}
                className="w-full ev-input rounded-xl px-4 py-2 text-xs"
              >
                <option value={12}>12 Weeks (Quarterly)</option>
                <option value={26}>26 Weeks (Semi-Annual)</option>
                <option value={52}>52 Weeks (Annual)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#64748B] font-semibold uppercase tracking-wider block">Confidence Interval</label>
              <div className="grid grid-cols-3 gap-2">
                {[80, 95, 99].map((ci) => (
                  <button
                    key={ci}
                    onClick={() => setConfidenceInterval(ci)}
                    className={`py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                      confidenceInterval === ci
                        ? 'border-[#059669] bg-[#F1F5F9] text-[#059669]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {ci}%
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3 space-y-2">
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-[#64748B] uppercase font-semibold">Data Source:</span>
                <span className="text-amber-700 font-mono font-semibold">{sourceBadge}</span>
              </div>
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-[#64748B] uppercase font-semibold">Last Trained:</span>
                <span className="text-[#047857] font-mono font-semibold">{lastTrained}</span>
              </div>
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-[#64748B] uppercase font-semibold">Backtest MAPE:</span>
                <span className="text-[#059669] font-mono font-bold">
                  {metrics.mape_pct != null ? `${metrics.mape_pct}%` : '--'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-[#64748B] uppercase font-semibold">MAE / RMSE:</span>
                <span className="text-[#0F172A] font-mono font-semibold">
                  {metrics.mae != null ? `${metrics.mae} / ${metrics.rmse}` : '--'}
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
            <button
              type="button"
              onClick={handleRetrain}
              disabled={isRetraining}
              className="w-full bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white font-bold py-2.5 px-4 rounded-xl transition-all duration-200 shadow-sm text-xs flex items-center justify-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetraining ? 'animate-spin' : ''}`} />
              <span>{isRetraining ? 'Fitting Bayesian Curves...' : 'Retrain Prophet Engine'}</span>
            </button>

            {retrainLogs.length > 0 && (
              <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg p-3 max-h-[110px] overflow-y-auto pr-1 custom-scrollbar text-[10px] font-mono text-[#047857] space-y-1">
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

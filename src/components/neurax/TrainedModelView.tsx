import React, { useState, useMemo } from 'react';
import {
  Award,
  Cpu,
  TrendingUp,
  ShieldCheck,
  Zap,
  Activity,
  BarChart3,
  Sliders,
  ExternalLink,
  Layers,
  Database,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Play
} from 'lucide-react';
import { neuraxEngine } from '../../services/neuraxService';
import { FORECAST } from '../../services/forecastModel';

const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : 'not measured');
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export const TrainedModelView: React.FC = () => {
  const benchmarks = useMemo(() => neuraxEngine.getPretrainedBenchmarks(), []);
  const rankedProjects = useMemo(() => neuraxEngine.getRankedInfrastructureProjects(), []);
  const scenarioEvaluations = useMemo(() => neuraxEngine.getPretrainedScenarioEvaluations(), []);

  // Interactive Live Inference State
  const [currentSpeed, setCurrentSpeed] = useState<number>(24);
  const [freeFlowSpeed, setFreeFlowSpeed] = useState<number>(60);
  const [flowVph, setFlowVph] = useState<number>(1850);
  const [capacityVph, setCapacityVph] = useState<number>(2200);
  const [queueVeh, setQueueVeh] = useState<number>(14);
  const [occupancyPct, setOccupancyPct] = useState<number>(68);
  const [rainLevel, setRainLevel] = useState<number>(0.2);
  const [hourOfDay, setHourOfDay] = useState<number>(8);

  const inferenceResult = useMemo(() => {
    return neuraxEngine.runPretrainedInference({
      current_speed_kmh: currentSpeed,
      free_flow_speed_kmh: freeFlowSpeed,
      flow_vph: flowVph,
      capacity_vph: capacityVph,
      queue_length_veh: queueVeh,
      occupancy_pct: occupancyPct,
      rain_intensity: rainLevel,
      hour_of_day: hourOfDay
    });
  }, [currentSpeed, freeFlowSpeed, flowVph, capacityVph, queueVeh, occupancyPct, rainLevel, hourOfDay]);

  // Measured in this browser: average time for one forecast + alert.
  const latencyMs = useMemo(() => {
    const n = 2000;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      neuraxEngine.runPretrainedInference({
        current_speed_kmh: 10 + (i % 60), free_flow_speed_kmh: 60, flow_vph: 1800, capacity_vph: 2200,
        queue_length_veh: 10, occupancy_pct: 50, rain_intensity: 0, hour_of_day: i % 24
      });
    }
    return (performance.now() - t0) / n;
  }, []);
  const h15 = FORECAST.horizons['15'];
  const h30 = FORECAST.horizons['30'];
  const h60 = FORECAST.horizons['60'];
  const al = FORECAST.alert;
  const bestRelief = rankedProjects.reduce((m, p) => (p.delay_reduction_pct > m.delay_reduction_pct ? p : m), rankedProjects[0]);

  return (
    <div id="trained-model-view" className="space-y-6 pb-12">
      {/* Top Banner: Verification of Pre-Trained Artifacts */}
      <div className="night bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 border border-indigo-900/50 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold mb-2 border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Tested on real road speeds</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Cpu className="w-7 h-7 text-indigo-400" />
              <span>How Neura-X Forecasts Work</span>
            </h1>
            <p className="text-sm text-slate-300 mt-1.5 max-w-3xl leading-relaxed">
              The speed forecast and the slowdown alert learned from <strong>{FORECAST.data.split_rows.train.toLocaleString()} real 5-minute speed readings</strong> on {FORECAST.data.links} New York City roads (NYC DOT, Jan to Jul 2026),
              then were checked on {FORECAST.data.split_rows.test.toLocaleString()} readings from Oct to Dec that they never saw. The forecast is only 0.5% to 3% better than guessing that nothing changes. The road network on the other pages is a demo city, so its numbers are examples.
              Queue spread, detours and the infrastructure ranking use simple formulas, not learned models, and their savings are examples.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 lg:flex-col lg:items-end">
            <a
              href="https://data.cityofnewyork.us/Transportation/DOT-Traffic-Speeds-NBE/i4gi-tjb9"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              <span>Source data (NYC Open Data)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <span className="text-xs text-slate-400 font-mono">Test period: {FORECAST.data.test}</span>
          </div>
        </div>

        {/* Highlight Scorecard */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6 pt-5 border-t border-slate-800/80">
          <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/60">
            <div className="text-[11px] text-slate-400 font-medium">Learning Readings</div>
            <div className="text-lg font-extrabold text-white mt-0.5">{(FORECAST.data.split_rows.train / 1e6).toFixed(2)}M</div>
            <div className="text-[10px] text-indigo-300">Jan to Jul 2026</div>
          </div>
          <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/60">
            <div className="text-[11px] text-slate-400 font-medium">Test Readings</div>
            <div className="text-lg font-extrabold text-indigo-300 mt-0.5">{FORECAST.data.split_rows.test.toLocaleString()}</div>
            <div className="text-[10px] text-slate-400">Oct to Dec, unseen</div>
          </div>
          <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/60">
            <div className="text-[11px] text-slate-400 font-medium">15 min Typical Error</div>
            <div className="text-lg font-extrabold text-emerald-400 mt-0.5">{f2(h15.test_mae_kmh)} km/h</div>
            <div className="text-[10px] text-slate-400">No-change guess: {f2(h15.test_mae_kmh_persistence)} km/h</div>
          </div>
          <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/60">
            <div className="text-[11px] text-slate-400 font-medium">Slowdown Alert Score (F1)</div>
            <div className="text-lg font-extrabold text-amber-400 mt-0.5">{f2(al.app_test.f1)}</div>
            <div className="text-[10px] text-slate-400">"Slow now" guess: {f2(al.slow_now_rule_test.f1)}</div>
          </div>
          <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/60">
            <div className="text-[11px] text-slate-400 font-medium">Shockwave Velocity</div>
            <div className="text-lg font-extrabold text-amber-400 mt-0.5">12.0 km/h</div>
            <div className="text-[10px] text-slate-400">Assumed queue spread speed</div>
          </div>
          <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/60">
            <div className="text-[11px] text-slate-400 font-medium">Evaluated Projects</div>
            <div className="text-lg font-extrabold text-white mt-0.5">90</div>
            <div className="text-[10px] text-indigo-300">Demo upgrade ideas, ranked</div>
          </div>
        </div>
      </div>

      {/* Interactive Pre-Trained Model Inference Tester */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500" />
              <h2 className="text-base font-bold text-slate-900">
                Try the Forecast
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Move the sliders to see the speed forecast and slowdown alert for a weekday. It runs in your browser.
            </p>
          </div>
          <span className="px-2.5 py-1 bg-amber-50 text-amber-700 text-xs font-semibold rounded-lg border border-amber-200 shrink-0">
            {latencyMs.toFixed(3)} ms per run here
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-5">
          {/* Sliders Input Panel */}
          <div className="lg:col-span-7 space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Current Speed</span>
                  <span className="text-indigo-600 font-mono">{currentSpeed} km/h</span>
                </div>
                <input
                  type="range"
                  aria-label="Current Speed"
                  min="5"
                  max="80"
                  value={currentSpeed}
                  onChange={(e) => setCurrentSpeed(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Free-Flow Speed</span>
                  <span className="text-indigo-600 font-mono">{freeFlowSpeed} km/h</span>
                </div>
                <input
                  type="range"
                  aria-label="Free-Flow Speed"
                  min="30"
                  max="100"
                  value={freeFlowSpeed}
                  onChange={(e) => setFreeFlowSpeed(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Corridor Flow Rate</span>
                  <span className="text-indigo-600 font-mono">{flowVph} vph</span>
                </div>
                <input
                  type="range"
                  aria-label="Corridor Flow Rate"
                  min="200"
                  max="4000"
                  step="50"
                  value={flowVph}
                  onChange={(e) => setFlowVph(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Segment Capacity</span>
                  <span className="text-indigo-600 font-mono">{capacityVph} vph</span>
                </div>
                <input
                  type="range"
                  aria-label="Segment Capacity"
                  min="500"
                  max="4500"
                  step="50"
                  value={capacityVph}
                  onChange={(e) => setCapacityVph(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Queue Accumulation</span>
                  <span className="text-indigo-600 font-mono">{queueVeh} vehicles</span>
                </div>
                <input
                  type="range"
                  aria-label="Queue Accumulation"
                  min="0"
                  max="50"
                  value={queueVeh}
                  onChange={(e) => setQueueVeh(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Lane Occupancy</span>
                  <span className="text-indigo-600 font-mono">{occupancyPct}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Lane Occupancy"
                  min="5"
                  max="100"
                  value={occupancyPct}
                  onChange={(e) => setOccupancyPct(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Rainfall / Monsoon Intensity</span>
                  <span className="text-indigo-600 font-mono">{(rainLevel * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Rainfall / Monsoon Intensity"
                  min="0"
                  max="1"
                  step="0.05"
                  value={rainLevel}
                  onChange={(e) => setRainLevel(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Hour of Day (Peak Factor)</span>
                  <span className="text-indigo-600 font-mono">{hourOfDay}:00 hrs</span>
                </div>
                <input
                  type="range"
                  aria-label="Hour of Day (Peak Factor)"
                  min="0"
                  max="23"
                  value={hourOfDay}
                  onChange={(e) => setHourOfDay(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 text-[11px] text-slate-500 border-t border-slate-200">
              <span>Used: current speed, free-flow speed and hour. The other sliders do not change the result: rain added nothing beyond the current speed, and no real data was available for the rest.</span>
              <span className="font-mono text-indigo-700 font-semibold">3 inputs</span>
            </div>
          </div>

          {/* Inference Output Cards */}
          <div className="lg:col-span-5 space-y-3 flex flex-col justify-between">
            <div className="night bg-slate-900 text-white p-4 rounded-xl border border-slate-800 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Forecast
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    inferenceResult.predicted_state === 'FREE_FLOW'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : inferenceResult.predicted_state === 'MODERATE'
                      ? 'bg-blue-500/20 text-blue-300'
                      : inferenceResult.predicted_state === 'HEAVY'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {inferenceResult.predicted_state}
                </span>
              </div>

              {/* Multi-horizon projections */}
              <div className="grid grid-cols-3 gap-2 text-center pt-2">
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700/60">
                  <div className="text-[10px] text-slate-400">T + 15 min</div>
                  <div className="text-base font-black text-indigo-300">
                    {inferenceResult.predicted_15m_speed_kmh} km/h
                  </div>
                  <div className="text-[9px] text-slate-400">± {f2(h15.test_mae_kmh)} km/h typical</div>
                </div>
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700/60">
                  <div className="text-[10px] text-slate-400">T + 30 min</div>
                  <div className="text-base font-black text-indigo-300">
                    {inferenceResult.predicted_30m_speed_kmh} km/h
                  </div>
                  <div className="text-[9px] text-slate-400">± {f2(h30.test_mae_kmh)} km/h typical</div>
                </div>
                <div className="bg-slate-800/80 p-2.5 rounded-lg border border-slate-700/60">
                  <div className="text-[10px] text-slate-400">T + 60 min</div>
                  <div className="text-base font-black text-indigo-300">
                    {inferenceResult.predicted_60m_speed_kmh} km/h
                  </div>
                  <div className="text-[9px] text-slate-400">± {f2(h60.test_mae_kmh)} km/h typical</div>
                </div>
              </div>

              {/* Incident Probability Score */}
              <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700/60 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300 font-medium">Chance of slow traffic in 30 min:</span>
                  <span
                    className={`font-mono font-bold ${
                      inferenceResult.is_incident_predicted ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {inferenceResult.incident_probability_pct}%
                  </span>
                </div>
                <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      inferenceResult.is_incident_predicted ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${inferenceResult.incident_probability_pct}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-0.5">
                  <span>Congestion Index: <strong>{inferenceResult.predicted_congestion_index}</strong></span>
                  <span>Alert at: {(al.threshold * 100).toFixed(1)}%</span>
                </div>
              </div>

              {/* Action output */}
              <div className="p-2.5 rounded-lg bg-indigo-950/60 border border-indigo-800/60 text-xs text-indigo-200 leading-relaxed">
                <strong className="text-white block mb-0.5">Suggested next step:</strong>
                {inferenceResult.recommended_action}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Model Architectures & Validation Split Scorecards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Model 1 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900">Speed Forecast</h3>
              <span className="text-[10px] text-slate-500">Current speed + usual daily pattern</span>
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Inputs:</span>
              <span className="font-semibold text-slate-800">Speed and time of day</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">15 min test error:</span>
              <span className="font-mono font-bold text-emerald-600">{f2(h15.test_mae_kmh)} km/h</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">60 min test error:</span>
              <span className="font-mono font-bold text-emerald-600">{f2(h60.test_mae_kmh)} km/h</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">80% range holds:</span>
              <span className="font-mono font-bold text-slate-800">{pct(h15.test_interval_coverage)} of the time</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Time per run:</span>
              <span className="font-mono font-semibold text-indigo-600">{latencyMs.toFixed(3)} ms</span>
            </div>
          </div>
        </div>

        {/* Model 2 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900">Slowdown Alert</h3>
              <span className="text-[10px] text-slate-500">Logistic formula, 5 inputs</span>
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Checked against:</span>
              <span className="font-semibold text-slate-800">Real speeds 30 min later</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Test F1:</span>
              <span className="font-mono font-bold text-amber-600">{f2(al.app_test.f1)} (old rule {f2(al.original_rule_test.f1)})</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Precision / Recall:</span>
              <span className="font-mono font-bold text-slate-800">{f2(al.app_test.precision)} / {f2(al.app_test.recall)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Slow in the test:</span>
              <span className="font-mono font-bold text-slate-800">{pct(al.test.base_rate)} of readings</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">F1, roads still clear now:</span>
              <span className="font-mono font-semibold text-slate-700">{f2(al.app_onset_test.f1)}</span>
            </div>
          </div>
        </div>

        {/* Model 3 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900">Queue Spread</h3>
              <span className="text-[10px] text-slate-500">Traffic-wave formula (not learned)</span>
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Assumed wave speed:</span>
              <span className="font-mono font-bold text-amber-600">12.0 km/h</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Max Cascade Depth:</span>
              <span className="font-semibold text-slate-800">4 Upstream Hops</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Hop 1 ETA:</span>
              <span className="font-mono font-bold text-slate-800">4 – 6 min</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Hop 4 ETA:</span>
              <span className="font-mono font-bold text-slate-800">24 – 32 min</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Demo network:</span>
              <span className="font-semibold text-indigo-600">120 junctions, 436 roads</span>
            </div>
          </div>
        </div>

        {/* Model 4 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900">Upgrade Planner</h3>
              <span className="text-[10px] text-slate-500">Standard delay formula (BPR)</span>
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">BPR Parameters:</span>
              <span className="font-mono font-semibold text-slate-800">α=0.15, β=4.0</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Ideas compared:</span>
              <span className="font-mono font-bold text-slate-800">{rankedProjects.length} (demo)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Biggest delay cut:</span>
              <span className="font-mono font-bold text-emerald-600">{bestRelief.delay_reduction_pct}% ({bestRelief.candidate_id})</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Sample scenarios:</span>
              <span className="font-mono font-semibold text-indigo-600">{scenarioEvaluations.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Feature Importance Table & Multi-Horizon Benchmark Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Feature Importance Distribution */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                What the Slowdown Alert Looks At
              </h3>
              <p className="text-xs text-slate-500">
                Share of the alert's weight per input (size of each standardised weight), from the real-data fit.
              </p>
            </div>
            <BarChart3 className="w-5 h-5 text-indigo-600" />
          </div>

          <div className="mt-4 space-y-3">
            {benchmarks.incident_detection.feature_importance.map((f, i) => (
              <div key={i} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700">{f.feature}</span>
                  <span className="font-mono font-bold text-indigo-600">{f.importance_pct}%</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full"
                    style={{ width: `${f.importance_pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Multi-Horizon Evaluation Breakdown */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Forecast Error by Time Ahead
              </h3>
              <p className="text-xs text-slate-500">
                Average error in km/h. Settings were picked on Aug–Sep; the test column is Oct–Dec.
              </p>
            </div>
            <Activity className="w-5 h-5 text-indigo-600" />
          </div>

          <div tabIndex={0} className="mt-4 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Horizon</th>
                  <th className="py-2.5 px-3">Check Error (Aug–Sep)</th>
                  <th className="py-2.5 px-3">Check RMSE</th>
                  <th className="py-2.5 px-3">Learning Error</th>
                  <th className="py-2.5 px-3">Test Error (Oct–Dec)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {benchmarks.forecasting.horizons.map((h, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-800">
                      T + {h.horizon_min} min
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-emerald-600">
                      {h.val_mae} km/h
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {h.val_rmse} km/h
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-400">
                      {h.train_mae} km/h
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {f2(FORECAST.horizons[String(h.horizon_min)].test_mae_kmh)} km/h (no-change {f2(FORECAST.horizons[String(h.horizon_min)].test_mae_kmh_persistence)})
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">How to read this:</div>
            <p>
              "No-change" is the simplest guess: the speed stays as it is now. The forecast only helps where its error is lower than that.
              It learned from New York highways, so on other roads it is a rough guide.
            </p>
          </div>
        </div>
      </div>

      {/* Top 5 Pre-Evaluated Infrastructure Candidates from CSV */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Top Ranked Road Upgrade Ideas (Demo Network)
            </h3>
            <p className="text-xs text-slate-500">
              Delay cuts worked out with the standard BPR delay formula for 90 sample upgrade ideas.
            </p>
          </div>
          <span className="text-xs text-indigo-700 font-semibold bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">
            {rankedProjects.length} ideas
          </span>
        </div>

        <div tabIndex={0} className="mt-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">Rank</th>
                <th className="py-2 px-3">Candidate ID</th>
                <th className="py-2 px-3">Target Corridor</th>
                <th className="py-2 px-3">Intervention</th>
                <th className="py-2 px-3">Cost Index</th>
                <th className="py-2 px-3">Capacity Δ</th>
                <th className="py-2 px-3">Delay Relief</th>
                <th className="py-2 px-3">Daily Veh-Hrs Saved</th>
                <th className="py-2 px-3">ROI Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankedProjects.slice(0, 6).map((proj, idx) => (
                <tr key={proj.candidate_id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-black text-slate-900">#{idx + 1}</td>
                  <td className="py-2 px-3 font-mono font-bold text-indigo-700">{proj.candidate_id}</td>
                  <td className="py-2 px-3 font-semibold text-slate-800">{proj.target_segment}</td>
                  <td className="py-2 px-3 text-slate-600">{proj.intervention_type}</td>
                  <td className="py-2 px-3 font-mono">{proj.cost_index}</td>
                  <td className="py-2 px-3 font-mono font-semibold text-emerald-600">+{proj.capacity_delta_vph} vph</td>
                  <td className="py-2 px-3 font-mono font-bold text-emerald-600">-{proj.delay_reduction_pct}%</td>
                  <td className="py-2 px-3 font-mono text-slate-700">{proj.daily_veh_hours_saved.toLocaleString()} hrs</td>
                  <td className="py-2 px-3">
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {proj.roi_score.toFixed(2)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

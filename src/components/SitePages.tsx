import React, { useEffect, useState } from 'react';
import { Car } from 'lucide-react';
import { linkProps, PATHS, usePath } from '../pages';
import { deleteAll, downloadExport, listFeedback, listReports } from '../services/localStore';
import { FORECAST } from '../services/forecastModel';
import GNN from '../../ml/reports/pems_bay_metrics.json';
import { ErrorText, SourceBadge, ThemeToggle } from './ui';
import { askHelp } from '../services/helpSearch';
import { REPORT_PROBLEM_URL } from '../data/appHelp';

const NAV: [string, string][] = [
  ['Live Radar', PATHS.radar],
  ['3D Globe', PATHS.globe],
  ['Bay Area forecast', PATHS['bay-area']],
  ['Demo city', PATHS['dashboard:overview']],
  ['About', PATHS.about],
  ['Your data', PATHS.data],
];

/** Header for the plain pages: brand, the main screens and the theme switch. */
export const SiteHeader: React.FC = () => {
  const path = usePath();
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
        <a {...linkProps('/')} className="flex items-center gap-2 font-bold text-slate-900">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-blue-600 text-white"><Car className="h-4 w-4" aria-hidden="true" /></span>
          MargaNetra
        </a>
        <nav aria-label="Main" className="order-3 flex w-full flex-wrap gap-x-3 gap-y-1 text-sm sm:order-none sm:w-auto">
          {NAV.map(([label, to]) => (
            <a key={to} {...linkProps(to)} aria-current={path === to ? 'page' : undefined}
              className={`rounded px-1.5 py-1 font-medium ${path === to ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:text-slate-900 hover:underline'}`}>
              {label}
            </a>
          ))}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
};

const Page: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="min-h-screen select-text bg-slate-50 text-slate-900">
    <SiteHeader />
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-slate-700">{children}</div>
    </main>
  </div>
);

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => <h2 className="pt-4 text-lg font-bold text-slate-900">{children}</h2>;
const num = (v: number, d = 2) => <span className="font-mono">{v.toFixed(d)}</span>;

const g = GNN.test;
/** Numbers shown on /about. tests/about.test.ts checks them against ml/reports and the README. */
export const ABOUT_NUMBERS = {
  sensors: GNN.dataset.sensors,
  weights: GNN.model.weights,
  gnn15: g.graph_network['15min'].mae_mph,
  gnn30: g.graph_network['30min'].mae_mph,
  gnn60: g.graph_network['60min'].mae_mph,
  noGraph60: g.no_graph['60min'].mae_mph,
  last60: g.last_value['60min'].mae_mph,
  ha60: g.historical_average['60min'].mae_mph,
};

/** "Ask about MargaNetra": picks one written answer by keyword matching (offline); never makes anything up. */
const HelpBox: React.FC = () => {
  const [q, setQ] = useState('');
  const [result, setResult] = useState<ReturnType<typeof askHelp> | 'none' | null>(null);
  return (
    <section aria-labelledby="help-title" className="rounded-md border border-slate-200 bg-white p-4">
      <h2 id="help-title" className="text-lg font-bold text-slate-900">Ask about MargaNetra</h2>
      <p className="text-sm text-slate-600">Answers come from this app's own help text and work offline. It only knows about MargaNetra.</p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) setResult(askHelp(q) ?? 'none'); }}>
        <label htmlFor="help-q" className="sr-only">Your question</label>
        <input id="help-q" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Is the traffic live?"
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
        <button type="submit" disabled={!q.trim()} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Ask</button>
      </form>
      <div aria-live="polite" className="mt-3 text-[15px]">
        {result === 'none' && <p>I don't have an answer about that. I can only answer questions about MargaNetra; try the pages above or report a problem.</p>}
        {result && result !== 'none' && (
          <div>
            <p className="font-semibold text-slate-900">{result.doc.topic}</p>
            <p>{result.doc.answer}</p>
            {result.doc.link && <a className="text-blue-700 underline" {...linkProps(result.doc.link[1])}>Open {result.doc.link[0]}</a>}
          </div>
        )}
      </div>
      <a className="mt-3 inline-block text-sm text-blue-700 underline" href={REPORT_PROBLEM_URL} target="_blank" rel="noopener noreferrer">Report a problem</a>
    </section>
  );
};

export const AboutPage: React.FC = () => (
  <Page title="About MargaNetra">
    <p>
      MargaNetra is a traffic decision-support demo that runs in your browser. It has no accounts, no server of its own and no
      paid services. It is for learning and for trying out planning ideas: do not use it for emergencies or to direct real traffic.
    </p>

    <H2>Where each result comes from</H2>
    <p>Every result carries a label saying which of these it is. MargaNetra uses no language model and no pretrained encoder.</p>
    <ul className="list-disc space-y-2 pl-5">
      <li><SourceBadge kind="trained" detail="graph neural network" /> The <a className="text-blue-700 underline" {...linkProps(PATHS['bay-area'])}>Bay Area sensor forecast</a>: trained in <code>ml/train_gnn.py</code> on PEMS-BAY and run in your browser.</li>
      <li><SourceBadge kind="trained" detail="logistic regression" /> The slowdown alert in the Traffic Predictor, fitted on New York City road speeds (<code>ml/train.py</code>).</li>
      <li><SourceBadge kind="fitted" /> The New York speed forecast (current speed moved along the usual daily pattern) and the typical traffic in globe place reports.</li>
      <li><SourceBadge kind="rules" /> Queue spread, detours, green wave timing, road upgrade ranking, the closure test and the spoken briefings: simple formulas and templates with assumed values.</li>
      <li><SourceBadge kind="demo" /> The Neura-X city: its 436 roads, junctions, incidents, weekly figures and savings are made up.</li>
      <li><SourceBadge kind="live" /> New York road speeds on the Live Radar (NYC DOT), maps (OpenStreetMap) and weather (Open-Meteo).</li>
      <li><SourceBadge kind="recorded" /> The Bay Area day the forecast replays (14 June 2017, from the test part of PEMS-BAY).</li>
    </ul>

    <H2>The graph neural network</H2>
    <p>
      Trained on <strong>PEMS-BAY</strong>: {ABOUT_NUMBERS.sensors} freeway sensors in the San Francisco Bay Area, a speed every 5 minutes from
      January to June 2017 (Caltrans PeMS, prepared by Li et al. for DCRNN; Zenodo record 4264005, licence CC BY 4.0). The data is split by
      time: the first 70% to learn, the next 10% to stop training, the last 20% to test. The model has {ABOUT_NUMBERS.weights.toLocaleString()} weights:
      each sensor reads its last hour, then two graph layers mix in its 8 nearest sensors. Trained on a laptop CPU in minutes.
    </p>
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <caption className="pb-2 text-left text-slate-600">Average error on the test part (mph, lower is better)</caption>
        <thead><tr className="border-b border-slate-300 text-left"><th className="py-1.5 pr-3">Method</th><th className="pr-3">15 min</th><th className="pr-3">30 min</th><th>60 min</th></tr></thead>
        <tbody>
          {([['Graph neural network', 'graph_network'], ['Same model, no graph', 'no_graph'], ['Last reading stays', 'last_value'], ['Usual speed for that time', 'historical_average']] as const).map(([label, k]) => (
            <tr key={k} className="border-b border-slate-200">
              <td className="py-1.5 pr-3">{label}</td>
              <td className="pr-3">{num(g[k]['15min'].mae_mph)}</td><td className="pr-3">{num(g[k]['30min'].mae_mph)}</td><td>{num(g[k]['60min'].mae_mph)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <p>
      Limits: the graph links sensors by straight-line distance, not by road; it learned from one region in 2017 and was not tested
      anywhere else; it cannot see crashes or closures coming. Details: <code>MODEL_CARD_GNN.md</code>.
    </p>

    <H2>The New York forecast and alert</H2>
    <p>
      Fitted on NYC DOT road speeds (25 roads, 2026). On {FORECAST.data.split_rows.test.toLocaleString()} test readings the 15-minute forecast is
      off by {num(FORECAST.horizons['15'].test_mae_kmh)} km/h on average against {num(FORECAST.horizons['15'].test_mae_kmh_persistence)} km/h for
      "speed stays the same": barely better. See <a className="text-blue-700 underline" {...linkProps(PATHS['dashboard:trained-models'])}>How forecasts work</a>.
    </p>

    <H2>What is a demo</H2>
    <p>
      The Neura-X city is made up, and so are its savings in time, fuel and money. Deploy, broadcast and green wave buttons are practice runs: nothing
      is sent anywhere. The highway video is stock footage. The six San Francisco alerts on first open are samples, labelled as such.
    </p>
    <p>Source code: <a className="text-blue-700 underline" href="https://github.com/nikshith-nooka/Marga-Netra-AI">github.com/nikshith-nooka/Marga-Netra-AI</a>.</p>

    <H2>Works offline / needs the internet</H2>
    <p>
      After the first visit MargaNetra opens offline. Works offline: the Bay Area forecast, the demo city, your alerts, About and Your data.
      Needs the internet: street and satellite maps, live New York speeds, weather, place search and nearby roads.
    </p>

    <HelpBox />
  </Page>
);

export const PrivacyPage: React.FC = () => (
  <Page title="Privacy">
    <p>There are no accounts and no tracking. Your alerts, confirmations, forecast feedback and theme choice stay in this browser.</p>
    <p>These public services receive only what they need to answer:</p>
    <ul className="list-disc space-y-1 pl-5">
      <li>OpenFreeMap and EOX: the map area on screen.</li>
      <li>NYC Open Data: a request for the latest New York speeds.</li>
      <li>Open-Meteo: the coordinates of the place you open.</li>
      <li>Nominatim: your search text, or the point you click.</li>
      <li>Overpass: an area around the place you open.</li>
    </ul>
    <p>The Bay Area forecast runs entirely in your browser from a file on this site. <a className="text-blue-700 underline" {...linkProps(PATHS.data)}>See or delete your data</a>.</p>
  </Page>
);

export const DataPage: React.FC = () => {
  const [counts, setCounts] = useState<{ reports: number; feedback: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const load = () =>
    Promise.all([listReports(), listFeedback()])
      .then(([r, f]) => setCounts({ reports: r.length, feedback: f.length }))
      .catch(() => setError('This browser did not let MargaNetra read its storage.'));
  useEffect(() => { load(); }, []);

  const remove = async () => {
    if (!window.confirm('Delete all MargaNetra data in this browser? This cannot be undone.')) return;
    try {
      await deleteAll();
      setDone(true);
      setCounts({ reports: 0, feedback: 0 });
    } catch {
      setError('Deleting failed. Close other MargaNetra tabs and try again.');
    }
  };

  return (
    <Page title="Your data">
      <p>MargaNetra has no accounts. Everything below lives only in this browser; nothing is uploaded.</p>
      <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-md border border-slate-200 bg-white p-3"><dt className="text-sm text-slate-600">Your alerts</dt><dd className="font-mono text-2xl text-slate-900">{counts ? counts.reports : '…'}</dd></div>
        <div className="rounded-md border border-slate-200 bg-white p-3"><dt className="text-sm text-slate-600">Confirmations and feedback</dt><dd className="font-mono text-2xl text-slate-900">{counts ? counts.feedback : '…'}</dd></div>
      </dl>
      <p className="text-sm">Also kept: your light or dark theme choice, if you picked one.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => downloadExport().catch(() => setError('The download could not be made.'))}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100">Download my data (JSON)</button>
        <button type="button" onClick={remove}
          className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Delete all MargaNetra data in this browser</button>
      </div>
      {done && <p role="status" className="font-semibold text-green-700">Deleted. This browser holds no MargaNetra data now.</p>}
      {error && <ErrorText>{error}</ErrorText>}
    </Page>
  );
};

export const NotFoundPage: React.FC = () => (
  <Page title="There's nothing on this page">
    <p className="font-mono text-sm text-slate-600">404</p>
    <p>The address may be mistyped, or the page has moved. There are no accounts or admin pages in MargaNetra.</p>
    <a {...linkProps('/')} className="inline-flex rounded-md bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700">Go to MargaNetra</a>
  </Page>
);

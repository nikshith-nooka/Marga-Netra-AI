// Every number on /about and in the README about the graph network comes from ml/reports/pems_bay_metrics.json.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ABOUT_NUMBERS } from '../src/components/SitePages';

const report = JSON.parse(readFileSync(new URL('../ml/reports/pems_bay_metrics.json', import.meta.url), 'utf8'));
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const card = readFileSync(new URL('../MODEL_CARD_GNN.md', import.meta.url), 'utf8');

describe('/about numbers match ml/reports', () => {
  it('uses the report', () => {
    expect(ABOUT_NUMBERS.sensors).toBe(report.dataset.sensors);
    expect(ABOUT_NUMBERS.gnn60).toBe(report.test.graph_network['60min'].mae_mph);
    expect(ABOUT_NUMBERS.last60).toBe(report.test.last_value['60min'].mae_mph);
  });
  it('the README and the model card quote the same test errors', () => {
    for (const k of ['graph_network', 'no_graph', 'last_value', 'historical_average'])
      for (const h of ['15min', '30min', '60min']) {
        const v = report.test[k][h].mae_mph.toFixed(2);
        expect(readme, `${k} ${h}`).toContain(v);
        expect(card, `${k} ${h}`).toContain(v);
      }
    expect(readme).toContain(report.model.weights.toLocaleString('en-US'));
  });
});

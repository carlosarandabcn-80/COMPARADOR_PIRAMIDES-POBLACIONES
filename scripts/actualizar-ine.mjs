import {writeFile, rename} from 'node:fs/promises';
import {INE_TERRITORIES, ineTerritoryURL, parseINE, parseINETerritory} from '../lab/comparison-core.mjs';

// Una descarga por tabla. La serie histórica comparte tabla y admite un intervalo de fechas.
const queries = new Map();
for (const [code, territory] of Object.entries(INE_TERRITORIES)) {
  for (let year = territory.start; year <= territory.end; year++) {
    const url = new URL(ineTerritoryURL(code, year));
    url.searchParams.delete('date');
    const key = url.href;
    if (!queries.has(key)) queries.set(key, []);
    queries.get(key).push({code, year});
  }
}
const series = {};
for (const [key, entries] of queries) {
  const years = entries.map(entry => entry.year);
  const url = new URL(key);
  url.searchParams.set('date', Math.min(...years) + '0101:' + Math.max(...years) + '0101');
  const response = await fetch(url, {signal: AbortSignal.timeout(120000)});
  if (!response.ok) throw new Error('INE HTTP ' + response.status + ' — ' + url);
  const rows = await response.json();
  for (const {code, year} of entries) {
    const {meta, cohorts} = code === 'ES' ? parseINE(rows, year) : parseINETerritory(rows, code, year);
    series[code + '-' + year] = {meta, cohorts};
  }
}
const target = new URL('../data/ine-piramides.json', import.meta.url);
const temporary = new URL(target.href + '.' + process.pid + '.tmp');
await writeFile(temporary, JSON.stringify({retrieved: new Date().toISOString().slice(0, 10), series}) + '\n');
await rename(temporary, target);
console.log(Object.keys(series).length + ' pirámides del INE verificadas.');

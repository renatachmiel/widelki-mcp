// Generated snapshot for widelkiplacowe.pl MCP.
import gus from '../../public/data/gus-2024.json';

export const SOURCE = gus.source;
export const INDEX = gus.index;
const groups = new Map(gus.groups.map((g: { c: string; n: string; d: number[] }) => [g.c, g]));

// Składki pracodawcy na umowie o pracę (jak RATES w public/calc.js): emerytalna, rentowa, wypadkowa 1,67%, FP+FS, FGŚP.
const EMPLOYER_RATE = 0.0976 + 0.065 + 0.0167 + 0.0245 + 0.001;

const r10 = (v: number) => Math.round(v / 10) * 10;
export function group(code: string) {
  const g = groups.get(code);
  if (!g) throw new Error(`Brak grupy GUS ${code} w gus-2024.json`);
  const d = g.d.map((v: number) => r10(v * INDEX.factor)); // D1..D9 przeliczone do bieżących płac
  return { code, name: g.n, d, median: d[4], raw: g.d };
}

export const employerCost = (gross: number) => r10(gross * (1 + EMPLOYER_RATE));
const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export const periodGen = (p: string) => { const [y, m] = p.split('-'); return `${MONTHS_GEN[+m - 1]} ${y}`; };
// „z października 2026”, ale „ze stycznia 2027”.
export const fromPeriod = (p: string) => (p.endsWith('-01') ? 'ze ' : 'z ') + periodGen(p);
export const UPDATED: string = (INDEX.to as { checked?: string }).checked ?? SOURCE.checked;

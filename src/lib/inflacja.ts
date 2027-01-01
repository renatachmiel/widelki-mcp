// Generated snapshot for widelkiplacowe.pl MCP.
import cpi from '../data/cpi.json';
export const LAST: string = cpi.last, SPRAWDZONE: string = cpi.checked, URL_CPI: string = cpi.url;
const idx = (ym: string) => (Number(ym.slice(0, 4)) - cpi.first) * 12 + Number(ym.slice(5)) - 1;
/** Ile razy wyższe są ceny w miesiącu `to` niż w `from` ('RRRR-MM'). Pełne lata wstecz ze wskaźników „rok do roku”
    (wynik za 12 miesięcy równa się oficjalnej inflacji), reszta z „miesiąc do miesiąca”. Poza zakresem danych: NaN. */
export function factor(from: string, to = LAST) {
  const a = idx(from), b = idx(to);
  if (!(a >= 0 && a <= b && b < cpi.mom.length)) return NaN;
  let f = 1, i = b;
  for (; i - 12 >= a; i -= 12) f *= cpi.yoy[i] / 100;
  for (; i > a; i--) f *= cpi.mom[i] / 100;
  return f;
}

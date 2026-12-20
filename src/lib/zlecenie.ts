// Generated snapshot for widelkiplacowe.pl MCP.
import { T, type Rates } from './b2b';
const r2 = (v: number) => Math.round(v * 100) / 100;

export interface ZlOpts { student?: boolean; under26?: boolean; sick?: boolean; pit2?: boolean }

/* Jedna umowa zlecenie, jedyny tytuł do ZUS. student = uczeń lub student do 26 lat (bez ZUS i zdrowotnej).
   under26 = ulga dla młodych (PIT 0 do 85 528 zł w roku). pit2 = złożony PIT-2 (300 zł mniej podatku). */
export function zlecenie(gross: number, o: ZlOpts = {}, t: Rates = T) {
  const young = o.student || o.under26;
  const social = o.student ? 0 : r2(r2(gross * (t.eeEmer + t.eeRent)) + (o.sick ? r2(gross * t.eeChor) : 0));
  const health = o.student ? 0 : r2((gross - social) * t.health);
  const kup = r2((gross - social) * 0.2);
  const base = Math.max(0, Math.round(gross - social - kup));
  const pit = young ? 0 : Math.max(0, Math.round(base * t.pitLow - (o.pit2 ? t.pitReduce : 0)));
  const net = r2(gross - social - health - pit);
  const fp = !o.student && gross >= t.minWage ? r2(gross * t.erFp) : 0;
  const erCost = o.student ? gross : r2(gross + r2(gross * t.erEmer) + r2(gross * t.erRent) + r2(gross * t.erWyp) + fp + r2(gross * t.erFgsp));
  return { gross, social, health, pit, net, erCost };
}

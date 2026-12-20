// Generated snapshot for widelkiplacowe.pl MCP.
import { T, zusContrib } from './b2b';
const r2 = (v: number) => Math.round(v * 100) / 100;

export interface ZlOpts { student?: boolean; under26?: boolean; sick?: boolean; pit2?: boolean }

/* Jedna umowa zlecenie, jedyny tytuł do ZUS. student = uczeń lub student do 26 lat (bez ZUS i zdrowotnej).
   under26 = ulga dla młodych (PIT 0 do 85 528 zł w roku). pit2 = złożony PIT-2 (300 zł mniej podatku). */
export function zlecenie(gross: number, o: ZlOpts = {}) {
  const young = o.student || o.under26;
  const social = o.student ? 0 : r2(zusContrib(gross, T.eeEmer) + zusContrib(gross, T.eeRent) + (o.sick ? zusContrib(gross, T.eeChor) : 0));
  const health = o.student ? 0 : r2((gross - social) * T.health);
  const kup = r2((gross - social) * 0.2);
  const base = Math.max(0, Math.round(gross - social - kup));
  const pit = young ? 0 : Math.max(0, Math.round(base * T.pitLow - (o.pit2 ? T.pitReduce : 0)));
  const net = r2(gross - social - health - pit);
  const fp = !o.student && gross >= T.minWage ? r2(gross * T.erFp) : 0;
  const erCost = o.student ? gross : r2(gross + r2(gross * T.erEmer) + r2(gross * T.erRent) + r2(gross * T.erWyp) + fp + r2(gross * T.erFgsp));
  return { gross, social, health, pit, net, erCost };
}

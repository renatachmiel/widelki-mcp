// Generated snapshot for widelkiplacowe.pl MCP.
export const SENIOR_LIMIT = 85528;
export interface Odprawa { gross: number; tax: number; net: number }
export function odprawa(pay: number, months: number, rate: number): Odprawa {
  const gross = Math.round(pay * months * 100) / 100;
  const base = rate === 0 ? Math.round(Math.max(0, gross - SENIOR_LIMIT)) : Math.round(gross);
  const tax = Math.round(base * (rate === 0 ? 0.12 : rate));
  return { gross, tax, net: Math.round((gross - tax) * 100) / 100 };
}

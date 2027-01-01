// Generated snapshot for widelkiplacowe.pl MCP.
import { T27 as TN, employeeHealth, employeeSocial, type Rates } from './b2b.ts';
const r2 = (v: number) => Math.round(v * 100) / 100;
/** Zaokrąglenie do grosza odporne na błąd binarny tuż pod połówką. */
export const r2e = (v: number) => Math.round((v + 1e-9) * 100) / 100;
// Zaokrąglenie w górę na połówce (half-up) w arytmetyce całkowitej: bez błędu binarnego (np. 4 880 zł → 140,365 → 140,37 zł).
const divRound = (num: number, den: number) => Math.floor((num * 2 + den) / (2 * den));
export const EE = TN.eeEmer + TN.eeRent + TN.eeChor; // 13,71%
export type Payer = 'firma' | 'zasilek';

export function l4Month(gross: number, days: number, rate: 80 | 100, payer: Payer = 'firma', fullTime = true, t: Rates = TN) {
  const ee = t.eeEmer + t.eeRent + t.eeChor;
  const keepBp = Math.round((1 - ee) * 10_000);
  // Etatu nie zgadujemy z kwoty: w styczniu średnia z zeszłego roku bywa niższa niż nowa najniższa krajowa.
  const pay = fullTime ? Math.max(gross, t.minWage) : gross;
  const base = divRound(Math.round(pay * 100) * keepBp, 10_000) / 100;
  const daily = divRound(divRound(Math.round(base * 100), 30) * rate, 100) / 100; // ZUS najpierw zaokrągla 1/30 podstawy do grosza, potem bierze 80%
  const sick = r2(daily * days);
  const worked = days >= 30 ? 0 : divRound(Math.round(pay * 100) * (30 - days), 30) / 100;
  return { base, daily, sick, worked, fullTime, pay, lifted: pay > gross, net: net(worked, sick, payer === 'firma', t), normal: net(pay, 0, true, t) };
}

/* Jeden miesiąc na rękę: składki ZUS tylko od pensji za dni pracy, zdrowotna i KUP tylko od przychodu ze stosunku pracy (pensja + wynagrodzenie chorobowe), PIT od całości. */
export function net(worked: number, sick: number, healthOnSick = true, t: Rates = TN) {
  const social = employeeSocial(worked, worked, t);
  const empIncome = worked - social + (healthOnSick ? sick : 0);
  const kup = Math.min(t.kup, Math.max(0, empIncome));
  const base = Math.max(0, Math.round((Math.round(worked * 100) + Math.round(sick * 100) - Math.round(social * 100) - Math.round(kup * 100)) / 100));
  const empBase = healthOnSick
    ? base
    : Math.max(0, Math.round((Math.round(worked * 100) - Math.round(social * 100) - Math.round(kup * 100)) / 100));
  const health = employeeHealth(empIncome, empBase, t);
  const pit = Math.max(0, Math.round(base * t.pitLow - t.pitReduce));
  return r2(worked - social - health - pit + sick);
}

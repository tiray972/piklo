/**
 * Horaires d'ouverture : texte simple par jour (« 9 h 30 - 12 h, 14:00-19:00 », « fermé ») → plages, état « ouvert /
 * fermé » à un instant donné. Fonctions pures, utilisées par le rendu et par les données structurées.
 */
export const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const;
export type Day = (typeof DAYS)[number];
export type Range = { from: number; to: number };

const TIME = String.raw`(\d{1,2})\s*(?:h|:)\s*(\d{2})?`;
const RANGE = new RegExp(`^${TIME}\\s*(?:-|–|—|à|a)\\s*${TIME}$`, 'i');

/** Plages d'un jour en minutes ; `[]` = fermé ; `null` = texte illisible. Une fin à 00:00 ou après minuit est acceptée. */
export function parseDay(value: unknown): Range[] | null {
  const v = String(value ?? '').trim();
  if (!v || /^ferm/i.test(v)) return [];
  const out: Range[] = [];
  for (const part of v.split(/\s*(?:,|;|\/|\bet\b)\s*/i).filter(Boolean)) {
    const m = part.match(RANGE);
    if (!m) return null;
    const [h1, m1, h2, m2] = [m[1], m[2] ?? '0', m[3], m[4] ?? '0'].map(Number);
    if (h1 > 23 || h2 > 24 || m1 > 59 || m2 > 59) return null;
    const from = h1 * 60 + m1; let to = h2 * 60 + m2;
    if (to <= from) to += 1440;
    out.push({ from, to });
  }
  return out.sort((a, b) => a.from - b.from);
}

export const clock = (min: number) => { const m = min % 1440; return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`; };
export const dayText = (ranges: Range[]) => (ranges.length ? ranges.map((r) => `${clock(r.from)} – ${clock(r.to)}`).join(', ') : 'Fermé');

/** Jour de la semaine (0 = lundi) et minute de la journée d'un instant, dans un fuseau. */
export function localMoment(now: Date, timeZone: string): { day: number; minute: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return { day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), minute: Number(p.hour) * 60 + Number(p.minute) };
}

/** État à un instant : ouvert jusqu'à…, ou prochaine ouverture. */
export function openState(week: Range[][], day: number, minute: number): { open: boolean; text: string } {
  const running = week[day]?.find((r) => minute >= r.from && minute < r.to) ?? week[(day + 6) % 7]?.find((r) => minute + 1440 < r.to);
  if (running) return { open: true, text: `Ouvert, ferme à ${clock(running.to)}` };
  for (let i = 0; i < 8; i++) {
    const next = week[(day + i) % 7]?.find((r) => i > 0 || r.from > minute);
    if (next) return { open: false, text: `Fermé, ouvre ${i === 0 ? '' : i === 1 ? 'demain ' : `${DAYS[(day + i) % 7]} `}à ${clock(next.from)}` };
  }
  return { open: false, text: 'Fermé' };
}

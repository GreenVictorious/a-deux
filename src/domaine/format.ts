/** Affichage français : euros en centimes, dates en Europe/Paris. */
const nf0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });
export const euros = (c: number | null | undefined): string => (c === null || c === undefined ? 'Inconnu' : (c % 100 === 0 ? nf0 : nf2).format(c / 100));
export const ecart = (c: number): string => (c > 0 ? `+\u00a0${euros(c)}` : c < 0 ? `−\u00a0${euros(-c)}` : 'Aucun écart');
export const nombre = (n: number) => new Intl.NumberFormat('fr-FR').format(n);

/** « 1 200,50 » → 120050. Null si illisible. */
export function lireEuros(s: string): number | null {
  const n = s.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(n)) return null;
  return Math.round(Number(n) * 100);
}
export const saisieEuros = (c: number | null | undefined) => (c === null || c === undefined ? '' : (c / 100).toFixed(c % 100 ? 2 : 0).replace('.', ','));

const partiesParis = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
export const jourParis = (d: Date | string): string => partiesParis.format(typeof d === 'string' ? new Date(d) : d);
export const aujourdhui = (maintenant = new Date()): string => jourParis(maintenant);

/** Une journée entière est manipulée à midi UTC : aucun décalage de fuseau possible. */
const midi = (d: string) => new Date(`${d}T12:00:00Z`);
const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o });
  return (d: string) => f.format(midi(d)).replace(/\b1 (?=janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv|févr|avr|juil|sept|oct|nov|déc)/, '1er ');
};
export const dateLongue = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const dateJour = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const dateMoyenne = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
export const dateCourte = fmt({ day: 'numeric', month: 'short' });
export const mois = fmt({ month: 'long', year: 'numeric' });
export const jourNum = fmt({ day: 'numeric' });
export const moisCourt = fmt({ month: 'short' });

export const ajouterJours = (d: string, n: number): string => new Date(midi(d).getTime() + n * 86400000).toISOString().slice(0, 10);
export const joursEntre = (a: string, b: string): number => Math.round((midi(b).getTime() - midi(a).getTime()) / 86400000);

export function dateRelative(d: string, ref = aujourdhui()): string {
  const n = joursEntre(ref, d);
  if (n === 0) return 'aujourd’hui';
  if (n === 1) return 'demain';
  if (n === -1) return 'hier';
  if (n < 0) return n > -31 ? `il y a ${-n} jours` : `le ${dateMoyenne(d)}`;
  if (n < 14) return `dans ${n} jours`;
  if (n < 60) return `dans ${Math.round(n / 7)} semaines`;
  return `le ${dateMoyenne(d)}`;
}
export function compteARebours(d: string, ref = aujourdhui()): string {
  const n = joursEntre(ref, d);
  if (n < 0) return `Mariés depuis ${-n} jour${n < -1 ? 's' : ''}`;
  if (n === 0) return 'C’est aujourd’hui';
  if (n === 1) return 'C’est demain';
  if (n < 100) return `Dans ${n} jours`;
  const m = Math.round(n / 30.44);
  return m < 24 ? `Dans ${m} mois` : `Dans ${Math.floor(m / 12)} ans${m % 12 ? ` et ${m % 12} mois` : ''}`;
}
export function instantCourt(iso: string, ref = new Date()): string {
  const j = jourParis(iso);
  const h = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const n = joursEntre(j, aujourdhui(ref));
  return n === 0 ? h : n === 1 ? `hier à ${h}` : n < 7 ? `${dateJour(j).split(' ')[0]} à ${h}` : dateCourte(j);
}
export const heureFr = (h: string | undefined | null) => (h ? `${Number(h.slice(0, 2))} h${h.slice(3) === '00' ? '' : ` ${h.slice(3)}`}` : '');

export const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${nombre(n)} ${n > 1 ? plusieurs : un}`;
export const enumerer = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
export const sansAccent = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
/** « l'eau »/« le vin » : comparaison souple pour repérer doublons et homonymes. */
export const cleTexte = (s: string) => sansAccent(s).replace(/[^a-z0-9]+/g, ' ').trim();

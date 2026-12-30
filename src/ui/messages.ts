/** Un mot bref en bas de l'écran, avec parfois de quoi revenir en arrière. */
import { useSyncExternalStore } from 'react';
import { annuler, type Suivi } from '../donnees/carnet.ts';
export type Message = { n: number; texte: string; genre: 'info' | 'erreur'; action?: { libelle: string; faire: () => void } };
let m: Message | null = null; let n = 0; let t: ReturnType<typeof setTimeout> | undefined; const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());
export const useMessage = () => useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, () => m);
let suite: (() => void) | null = null;
export const taire = () => { m = null; const s = suite; suite = null; if (s) s(); else prevenir(); };
/** Une nouvelle de l'autre. Elle attend son tour : elle ne prend jamais la place d'un « Annuler » ou d'une erreur. */
export const annoncer = (texte: string, action: Message['action']) => { const f = () => dire(texte, { action }); if (m) suite = f; else f(); };
export function dire(texte: string, o: { genre?: 'info' | 'erreur'; action?: Message['action']; duree?: number } = {}) { m = { n: ++n, texte, genre: o.genre ?? 'info', action: o.action }; clearTimeout(t); t = setTimeout(taire, o.duree ?? (o.action ? 7000 : 3500)); prevenir(); }
/** Dit ce qui vient d'être fait, et propose de l'annuler. Un refus du serveur prend la place du message. */
export function direAvecRetour(texte: string, s: Suivi) {
  dire(texte, { action: { libelle: 'Annuler', faire: () => void annuler(s).then((r) => dire(r.message, { genre: r.ok ? 'info' : 'erreur' })) } });
  void s.fin.then((r) => { if (r.statut === 'refuse' || r.statut === 'cle_reutilisee') dire(r.message ?? 'Le serveur a refusé ce changement', { genre: 'erreur' }); });
}

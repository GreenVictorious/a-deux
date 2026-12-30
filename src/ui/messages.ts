/** Un mot bref en bas de l'écran, avec parfois de quoi revenir en arrière. */
import { useSyncExternalStore } from 'react';
import { annuler, type Suivi } from '../donnees/carnet.ts';
export type Message = { n: number; texte: string; genre: 'info' | 'erreur'; action?: { libelle: string; faire: () => void }; reste?: number };
let m: Message | null = null; let n = 0; let t: ReturnType<typeof setTimeout> | undefined; const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());
export const useMessage = () => useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, () => m);
let suite: (() => void) | null = null; let retour: (() => void) | null = null;
/** Le mot affiché, s'il y en a un. */
export const lu = () => m?.texte;
export const taire = () => { m = null; const s = suite ?? retour; if (suite) suite = null; else retour = null; if (s) s(); else prevenir(); };
/** Une nouvelle de l'autre. Elle attend son tour derrière un « Annuler » ou une erreur ; un message fait pour rester lui cède la place, puis revient. */
export const annoncer = (texte: string, action: Message['action']) => { const f = () => dire(texte, { action }); const p = m; if (p?.reste) { retour = () => dire(p.texte, { genre: p.genre, action: p.action, duree: p.reste }); f(); } else if (p) suite = f; else f(); };
export function dire(texte: string, o: { genre?: 'info' | 'erreur'; action?: Message['action']; duree?: number } = {}) { m = { n: ++n, texte, genre: o.genre ?? 'info', action: o.action, ...((o.duree ?? 0) > 60000 ? { reste: o.duree } : {}) }; clearTimeout(t); t = setTimeout(taire, o.duree ?? (o.action ? 7000 : 3500)); prevenir(); }
/** Dit ce qui vient d'être fait, et propose de l'annuler. Un refus du serveur prend la place du message. */
export function direAvecRetour(texte: string, s: Suivi) {
  dire(texte, { action: { libelle: 'Annuler', faire: () => void annuler(s).then((r) => dire(r.message, { genre: r.ok ? 'info' : 'erreur' })) } });
  void s.fin.then((r) => { if (r.statut === 'refuse' || r.statut === 'cle_reutilisee') dire(r.message ?? 'Le serveur a refusé ce changement', { genre: 'erreur' }); });
}

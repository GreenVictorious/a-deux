/** Routeur par ancre : aucune configuration serveur, et chaque fiche a son adresse. */
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export type Route = { brut: string; chemin: string[]; q: URLSearchParams };
const lire = (): Route => { const brut = location.hash.replace(/^#\/?/, ''); const [c, q] = brut.split('?'); return { brut, chemin: c.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(q) }; };
let courante = lire();
const abonnes = new Set<() => void>();
const hauteurs = new Map<string, number>();
let revient = false;
if (typeof history !== 'undefined') history.scrollRestoration = 'manual';

// ───────────── Feuilles ouvertes : une seule entrée d'historique chacune, remise d'aplomb après coup ─────────────
const feuilles: { fermer: () => void }[] = []; let poussees = 0; let ignorer = 0; let prevu = false;
function accorder() {
  if (prevu) return; prevu = true;
  setTimeout(() => {
    prevu = false; const ecart = feuilles.length - poussees;
    for (let i = 0; i < ecart; i++) history.pushState({ feuille: true }, '');
    poussees = feuilles.length; if (ecart < 0) { ignorer++; history.go(ecart); }
  }, 0);
}
export function ouvrirFeuille(fermer: () => void) { const f = { fermer }; feuilles.push(f); accorder(); return () => { const i = feuilles.indexOf(f); if (i >= 0) feuilles.splice(i, 1); accorder(); }; }

addEventListener('popstate', () => {
  if (ignorer) { ignorer--; return; }
  if (feuilles.length && poussees) { poussees--; feuilles.at(-1)!.fermer(); return; }
  revient = true; setTimeout(() => { revient = false; }, 0);
});
addEventListener('scroll', () => hauteurs.set(courante.brut, scrollY), { passive: true });

const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function changer() {
  const avant = courante; const apres = lire(); if (avant.brut === apres.brut) return;
  const retour = revient && hauteurs.has(apres.brut); const y = retour ? hauteurs.get(apres.brut)! : 0;
  const poser = () => { courante = apres; flushSync(() => abonnes.forEach((f) => f())); scrollTo(0, y); };
  const large = matchMedia('(min-width: 1000px)').matches; const memeSection = avant.chemin[0] === apres.chemin[0];
  if (!document.startViewTransition || calme() || (large && memeSection) || document.querySelector('dialog[open]')) { poser(); if (large && memeSection && !retour) return; return; }
  document.documentElement.dataset.sens = apres.chemin.length === avant.chemin.length && !memeSection ? 'fondu' : retour || apres.chemin.length < avant.chemin.length ? 'arriere' : 'avant';
  document.startViewTransition(poser);
}
addEventListener('hashchange', changer);
export const useRoute = () => useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, () => courante);
/** Depuis une feuille ouverte, on remplace son entrée d'historique : « retour » revient à la page, pas à la feuille. */
export function aller(lien: string, o: { remplacer?: boolean } = {}) {
  const h = lien.startsWith('#') ? lien : `#${lien}`;
  if (o.remplacer || poussees) { poussees = Math.max(0, poussees - 1); history.replaceState(null, '', h); changer(); } else location.hash = h;
}
export const revenir = (defaut: string) => { if (hauteurs.size > 1 && history.length > 1 && !history.state?.debut) history.back(); else aller(defaut, { remplacer: true }); };

/** Ce que Pinterest dit d'une épingle est redemandé à chaque ouverture du carnet, et oublié en le fermant : rien n'est enregistré. */
import { useEffect, useState } from 'react';
import { lireLienPinterest, type Epingle } from '../domaine/epingles.ts';
import { etatCourant, leTransport } from './carnet.ts';

export type VueEpingle = { etat: 'attente' | 'pret' | 'rien'; e?: Epingle; tableau?: string; url?: string; erreur?: string };
type Reponse = Epingle | { tableau: string; url: string } | { erreur: string; definitif?: boolean };
const vues = new Map<string, VueEpingle>(); export const oublierEpingles = () => vues.clear();

/** Les demandes faites au même moment partent ensemble : une planche de trente épingles coûte trois appels, pas trente. */
let lot = new Map<string, { ok: (x: VueEpingle) => void; p: Promise<VueEpingle> }>(); let prevu = false;
function partir() {
  const l = [...lot]; lot = new Map(); prevu = false;
  for (let i = 0; i < l.length; i += 12) {
    const part = l.slice(i, i + 12);
    void leTransport().api<{ epingles: Reponse[] }>('epingles', { espace: etatCourant().espace.id, liens: part.map(([u]) => u) }).then((r) => part.forEach(([u, d], k) => {
      const x = r.epingles[k]; const v: VueEpingle = !x ? { etat: 'rien' } : 'erreur' in x ? { etat: 'rien', erreur: x.erreur } : 'tableau' in x ? { etat: 'rien', tableau: x.tableau, url: x.url } : { etat: 'pret', e: x, url: x.url };
      // Sans image, on ne retient rien : Pinterest répondra peut-être mieux dans un instant.
      if (v.e?.vignette || v.tableau || (x && 'definitif' in x && x.definitif)) { vues.set(u, v); if (v.url) vues.set(v.url, v); } d.ok(v);
    }), (e: Error) => part.forEach(([, d]) => d.ok({ etat: 'rien', erreur: e.message })));
  }
}
export function demanderEpingle(brut: string, encore = false): Promise<VueEpingle> {
  const l = lireLienPinterest(brut); if (!l) return Promise.resolve({ etat: 'rien' }); if (l.genre === 'tableau') return Promise.resolve({ etat: 'rien', tableau: l.nom, url: l.url });
  const sue = encore ? undefined : vues.get(l.url); if (sue) return Promise.resolve(sue); const deja = lot.get(l.url); if (deja) return deja.p;
  let ok!: (x: VueEpingle) => void; const p = new Promise<VueEpingle>((a) => { ok = a; }); lot.set(l.url, { ok, p }); if (!prevu) { prevu = true; setTimeout(partir, 40); } return p;
}
export function useEpingle(brut: string | undefined): VueEpingle & { cassee: () => void } {
  const l = lireLienPinterest(brut); const u = l?.url; const depart = (): VueEpingle => (!l ? { etat: 'rien' } : l.genre === 'tableau' ? { etat: 'rien', tableau: l.nom, url: l.url } : vues.get(l.url) ?? { etat: 'attente' });
  const [v, poser] = useState<VueEpingle>(depart); const [essai, reessayer] = useState(0);
  useEffect(() => { if (!u) { poser({ etat: 'rien' }); return; } let vivant = true; if (!essai) poser(depart()); void demanderEpingle(u, essai > 0).then((x) => { if (vivant) poser(x); }); return () => { vivant = false; }; }, [u, essai]); // eslint-disable-line
  // De retour en ligne, les images manquantes se redemandent d'elles-mêmes.
  useEffect(() => { const f = () => { if (v.etat === 'rien' && !v.tableau) reessayer((n) => n + 1); }; addEventListener('online', f); return () => removeEventListener('online', f); }, [v]);
  // Une image qui ne vient pas : on redemande une fois, puis on montre la carte.
  return { ...v, cassee: () => { if (!essai) reessayer(1); else poser((x) => ({ ...x, etat: 'rien', e: x.e && { ...x.e, vignette: undefined } })); } };
}

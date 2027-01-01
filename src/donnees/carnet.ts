/**
 * Le carnet en mémoire : l'état confirmé par le serveur, plus les gestes en attente.
 *
 * Chaque geste est d'abord affiché et inscrit dans la file locale, puis envoyé dans l'ordre.
 * Une coupure ne perd rien ; un conflit ne s'écrase pas, il se tranche dans l'app.
 */
import { useSyncExternalStore } from 'react';
import { cleContrat } from '../domaine/contrat.ts';
import { appliquerLot, egal, lire as lireChamp } from '../domaine/fusion.ts';
import { valeursDecisives } from '../domaine/decisions.ts';
import { uid } from '../domaine/metier.ts';
import { etatVide, type Avis, type Conflit, type Etat, type FicheBrute, type Lot, type Operation, type Recu, type ValeurAvis } from '../domaine/types.ts';
import { oublierBrouillons } from './brouillons.ts';
import { oublierEpingles } from './epingles.ts';
import * as idb from './idb.ts';
import { ErreurServeur, type Sync, type Transport } from './transport.ts';

type Geste = { cle: string; n: number; le: string; /** Qui le fait, quand ce n'est pas la personne au clavier. */ qui?: string; statut: 'attente' | 'conflit' | 'refus'; message?: string; conflits?: Conflit[]; resume?: string } & (
  | { genre: 'lot'; lot: Lot; canal: string }
  | { genre: 'fichier'; chemin: string }
  | { genre: 'rpc'; nom: string; args: Record<string, unknown> }
);
export type GesteVu = Geste;
export type Statut = { attente: number; problemes: Geste[]; envoi: boolean; enLigne: boolean; pret: boolean; derniere: number | null; panne: string | null; /** Le téléphone refuse de garder les changements en attente. */ fragile: boolean; /** L'autre profil, connecté lui aussi devant cet écran. */ duo: string | null };
export type Suivi = { cle: string; fin: Promise<Recu> };

let transport: Transport | null = null;
/** À deux devant le même ordinateur : la connexion de l'autre. Ses avis partent par elle, jamais par celle de la personne au clavier. */
let second: Transport | null = null;
let base: Etat = etatVide();
let file: Geste[] = [];
let vue: Etat = base;
let statut: Statut = { attente: 0, problemes: [], envoi: false, enLigne: true, pret: false, derniere: null, panne: null, fragile: false, duo: null };
const abonnes = new Set<() => void>();
const prevenir = () => { for (const a of abonnes) a(); };
const attentes = new Map<string, { ok: (r: Recu) => void }>();
const recus = new Map<string, Recu>();
let arreter: (() => void) | null = null;
let canalOnglets: BroadcastChannel | null = null;
let n = 0;

const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };
export const useEtat = (): Etat => useSyncExternalStore(abonner, () => vue);
export const useStatut = (): Statut => useSyncExternalStore(abonner, () => statut);
export const etatCourant = () => vue;
export const leTransport = () => { if (!transport) throw new Error('Carnet fermé'); return transport; };
const majStatut = (s: Partial<Statut> = {}) => { statut = { ...statut, ...s, attente: file.filter((g) => g.statut === 'attente').length, problemes: file.filter((g) => g.statut !== 'attente'), fragile: idb.fragile() }; };

/** L'état affiché = ce que le serveur a confirmé + les gestes encore en attente. */
function recalculer(s: Partial<Statut> = {}) {
  let e = base;
  for (const g of file) {
    if (g.statut !== 'attente') continue;
    if (g.genre === 'lot') e = { ...e, fiches: appliquerLot(e.fiches, g.lot, { auteur: g.qui ?? base.moi, le: g.le, souple: true }).fiches };
    else if (g.genre === 'rpc') e = simuler(e, g.nom, g.args, g.le, g.qui);
  }
  vue = e; majStatut(s); prevenir();
}
function simuler(e: Etat, nom: string, a: Record<string, any>, le: string, qui: string = e.moi): Etat {
  const meme = (x: Avis) => x.sujet_id === a.p_sujet && x.option === (a.p_option ?? '') && x.nature === a.p_nature && x.auteur === qui;
  if (nom === 'donner_avis') return { ...e, avis: [...e.avis.filter((x) => !meme(x)), { id: `local-${qui}-${a.p_sujet}-${a.p_nature}-${a.p_option ?? ''}`, sujet_id: a.p_sujet, option: a.p_option ?? '', auteur: qui, nature: a.p_nature, valeur: a.p_valeur, commentaire: a.p_commentaire ?? null, groupe: a.p_groupe ?? null, fige: a.p_fige ?? null, modifie_le: le, supprime_le: null }] };
  if (nom === 'retirer_avis') return { ...e, avis: e.avis.filter((x) => !meme(x)) };
  if (nom === 'devoiler') return e.devoilements.some((d) => d.groupe === a.p_groupe && d.auteur === qui) ? e : { ...e, devoilements: [...e.devoilements, { groupe: a.p_groupe, auteur: qui, le }] };
  if (nom === 'refuser_proposition') return { ...e, propositions: e.propositions.map((p) => (p.id === a.p_id ? { ...p, statut: 'refusee' } : p)) };
  if (nom === 'marquer_vu') return { ...e, membres: e.membres.map((m) => (m.user_id === qui ? { ...m, vu_seq: Math.max(m.vu_seq, a.p_seq) } : m)) };
  if (nom === 'choisir_encre') return { ...e, membres: e.membres.map((m) => (m.user_id === qui ? { ...m, encre: a.p_encre } : m)) };
  if (nom === 'marquer_sauvegarde') return { ...e, espace: { ...e.espace, sauvegarde_le: le } };
  return e;
}

function fusionner(s: Sync, complet: boolean) {
  const fiches = new Map(complet ? [] : base.fiches);
  for (const f of s.fiches) { const a = fiches.get(f.id); if (!a || a.version <= f.version) fiches.set(f.id, f); }
  // Un avis donné ici porte un nom provisoire. Dès que le serveur parle de cet avis, c'est lui qui fait foi, même pour dire qu'il a été retiré.
  const memeAvis = (a: Avis) => [a.auteur, a.sujet_id, a.nature, a.option].join(' '); const dits = new Set(s.avis.map(memeAvis));
  const avis = new Map((complet ? [] : base.avis.filter((a) => !(a.id.startsWith('local-') && dits.has(memeAvis(a))))).map((a) => [a.id, a]));
  for (const a of s.avis) if (a.supprime_le) avis.delete(a.id); else avis.set(a.id, a);
  const journal = complet ? s.journal : [...base.journal, ...s.journal.filter((j) => !base.journal.some((x) => x.id === j.id))].slice(-600);
  base = { ...base, espace: s.espace!, membres: s.membres, fiches, avis: [...avis.values()], votesCaches: s.votes_caches, devoilements: s.devoilements, journal, propositions: s.propositions, acces: s.acces };
}
let ecriture: Promise<unknown> | null = null; let aEcrire = false;
/** Écrit l'état sur le téléphone sans attendre : fermer l'app juste après ne fait rien perdre. */
function garder() {
  if (ecriture) { aEcrire = true; return; }
  if (!transport || !base.espace.id) return;
  ecriture = idb.ecrire('cache', 'etat', { ...base, fiches: [...base.fiches.values()] }).catch(() => undefined).finally(() => { ecriture = null; if (aEcrire) { aEcrire = false; garder(); } });
}

let enCours: Promise<void> | null = null; let encore = false;
/** Va chercher ce qui a changé. Les demandes simultanées sont regroupées. */
export function synchroniser(): Promise<void> {
  if (enCours) { encore = true; return enCours; }
  enCours = (async () => {
    do {
      encore = false;
      const t = transport; if (!t) return;
      try {
        const depuis = base.espace.id ? base.espace.seq : 0;
        const s = await t.synchroniser(base.espace.id || null, depuis);
        if (t !== transport) continue;
        if (!s.espace) { recalculer({ pret: true, panne: 'Ce compte n’est rattaché à aucun carnet.' }); return; }
        fusionner(s, depuis === 0); garder(); recalculer({ pret: true, enLigne: true, derniere: Date.now(), panne: null });
      } catch (x) {
        const e = x as ErreurServeur;
        recalculer({ enLigne: !e.reseau, ...(e.statut === 403 ? { panne: 'Ce compte n’a pas accès au carnet.', pret: true } : {}) });
        if (!e.reseau && !(x instanceof ErreurServeur)) console.error(x);
        return;
      }
    } while (encore);
  })().finally(() => { enCours = null; });
  return enCours;
}

/** Le compte qui doit porter ce geste. Aucun repli : sans la bonne connexion, le geste attend ou s'arrête. */
const porteur = (g: Geste): Transport | null => (!g.qui || g.qui === transport?.moi ? transport : second?.moi === g.qui ? second : null);
async function executer(t: Transport, g: Geste): Promise<Recu> {
  if (t.moi !== (g.qui ?? base.moi)) return { cle: g.cle, statut: 'refuse', message: 'Ce changement appartient à l’autre profil' };
  if (g.genre === 'fichier') {
    const f = await idb.lire<{ blob: Blob }>('fichiers', g.chemin);
    if (!f) return { cle: g.cle, statut: 'refuse', message: 'Le fichier n’est plus sur cet appareil' };
    await t.deposer(g.chemin, f.blob); return { cle: g.cle, statut: 'applique' };
  }
  if (g.genre === 'rpc') { await t.rpc(g.nom, { p_espace: base.espace.id, ...g.args }); return { cle: g.cle, statut: 'applique' }; }
  return (await t.rpc<Recu[]>('appliquer_lots', { p_espace: base.espace.id, p_lots: [g.lot], p_canal: g.canal }))[0];
}
let vidage = false; let essais = 0; let relance: ReturnType<typeof setTimeout> | undefined;
/** Une seule file d'envoi à la fois, même avec deux onglets. Là où le navigateur refuse les verrous, on envoie sans. */
const avecVerrou = async <T,>(f: () => Promise<T>): Promise<T> => {
  if (!navigator.locks) return f();
  let commence = false; try { return await navigator.locks.request(`a-deux-file-${base.moi}`, () => { commence = true; return f(); }) as T; } catch (x) { if (commence) throw x; return f(); }
};

/** Envoie les gestes un par un, dans l'ordre. Un seul onglet le fait à la fois. */
async function vider() {
  if (vidage || !transport || !base.espace.id) return;
  vidage = true; clearTimeout(relance);
  try {
    await avecVerrou(async () => {
      for (;;) {
        if (!transport) return;
        const g = file.filter((x) => x.statut === 'attente' && porteur(x)).sort((a, b) => a.n - b.n)[0];
        if (!g) return;
        const t = porteur(g)!;
        // Un autre onglet a pu l'envoyer pendant l'attente du verrou.
        if (!(await idb.lire('file', g.cle).catch(() => g))) { file = file.filter((x) => x.cle !== g.cle); recalculer(); continue; }
        if (!statut.envoi) { majStatut({ envoi: true }); prevenir(); }
        let r: Recu;
        try { r = await executer(t, g); } catch (x) {
          const e = x instanceof ErreurServeur ? x : new ErreurServeur('Erreur inattendue');
          if (e.reseau) { recalculer({ enLigne: false }); relance = setTimeout(vider, Math.min(60000, 2000 * 2 ** essais++)); return; }
          r = { cle: g.cle, statut: 'refuse', message: e.message };
        }
        essais = 0;
        if (r.statut === 'applique' || r.statut === 'deja_applique') {
          await idb.effacer('file', g.cle); file = file.filter((x) => x.cle !== g.cle);
          if (r.fiches) { const f = new Map(base.fiches); for (const x of r.fiches) if (x.data && (f.get(x.id)?.version ?? 0) <= x.version) f.set(x.id, x); base = { ...base, fiches: f }; }
          else if (g.genre === 'rpc') base = simuler(base, g.nom, g.args, g.le, g.qui);
        } else {
          const i = file.findIndex((x) => x.cle === g.cle);
          const maj: Geste = { ...g, statut: r.statut === 'conflit' ? 'conflit' : 'refus', message: r.message ?? 'Refusé', conflits: r.conflits };
          if (i >= 0) file = file.with(i, maj);
          await idb.ecrire('file', g.cle, maj);
        }
        recus.set(g.cle, r); attentes.get(g.cle)?.ok(r); attentes.delete(g.cle);
        recalculer({ enLigne: true });
        if (!file.some((x) => x.statut === 'attente')) void synchroniser();
      }
    });
  } catch (x) { console.error(x); relance = setTimeout(vider, Math.min(60000, 2000 * 2 ** essais++)); return; } finally { vidage = false; majStatut({ envoi: false }); prevenir(); canalOnglets?.postMessage('file'); }
  if (file.some((x) => x.statut === 'attente' && porteur(x)) && statut.enLigne) void vider();
}

type SansSuivi<T> = T extends unknown ? Omit<T, 'cle' | 'n' | 'le' | 'statut'> : never;
function inscrire(g: SansSuivi<Geste>, cle: string = uid()): Suivi {
  const geste = { ...g, cle, n: Date.now() * 1000 + (n++ % 1000), le: new Date().toISOString(), statut: 'attente' } as Geste;
  file = [...file, geste]; recalculer();
  const fin = new Promise<Recu>((ok) => attentes.set(cle, { ok }));
  void idb.ecrire('file', cle, geste).then(() => { if (idb.fragile() !== statut.fragile) { majStatut(); prevenir(); } return vider(); });
  return { cle, fin };
}
/** Enregistrer un geste. Rien n'attend le réseau. */
export function agir(operations: Operation[], o: { resume?: string; canal?: 'app' | 'import' | 'assistant_valide' | 'restauration'; contrat?: { id: string }; proposition?: string; cle?: string; qui?: string } = {}): Suivi {
  if (!operations.length) return { cle: '', fin: Promise.resolve({ cle: '', statut: 'applique' }) };
  const cle = o.contrat ? cleContrat(o.contrat.id) : (o.cle ?? uid());
  return inscrire({ genre: 'lot', canal: o.canal ?? 'app', resume: o.resume, ...pour(o.qui), lot: { cle, operations, ...(o.contrat ? { contrat: o.contrat } : {}), ...(o.proposition ? { proposition_id: o.proposition } : {}) } }, cle);
}
const pour = (qui?: string) => (qui && qui !== base.moi ? { qui } : {});
const geste = (nom: string, args: Record<string, unknown>, qui?: string) => inscrire({ genre: 'rpc', nom, args, ...pour(qui) });

/** Annuler : retire le geste s'il n'est pas parti, sinon demande au serveur, qui refuse d'écraser plus récent. */
export async function annuler(s: Suivi): Promise<{ ok: boolean; message: string }> {
  const g = file.find((x) => x.cle === s.cle && x.statut === 'attente');
  if (g && !statut.envoi) { file = file.filter((x) => x.cle !== s.cle); await idb.effacer('file', s.cle); recalculer(); return { ok: true, message: 'Annulé' }; }
  const r = recus.get(s.cle) ?? await s.fin;
  return r.lot ? annulerLot(r.lot) : { ok: false, message: r.message ?? 'Rien à annuler' };
}
export async function annulerLot(lot: string): Promise<{ ok: boolean; message: string }> {
  try {
    const r = await leTransport().rpc<Recu>('annuler_lot', { p_espace: base.espace.id, p_lot: lot });
    await synchroniser();
    return { ok: r.statut === 'applique', message: r.statut === 'applique' ? 'Annulé' : (r.message ?? 'Annulation impossible') };
  } catch (x) { return { ok: false, message: (x as Error).message }; }
}

// ───────────── Avis ─────────────
export const donnerAvis = (sujet: string, valeur: ValeurAvis | null, o: { commentaire?: string | null; option?: string; groupe?: string | null; qui?: string } = {}) =>
  geste('donner_avis', { p_sujet: sujet, p_nature: 'avis', p_valeur: valeur, p_commentaire: o.commentaire ?? null, p_option: o.option ?? '', p_groupe: o.groupe ?? null }, o.qui);
export function donnerAccord(sujet: string, option = '', qui?: string) {
  const f = vue.fiches.get(sujet);
  return geste('donner_avis', { p_sujet: sujet, p_nature: 'accord', p_valeur: 'oui', p_option: option, p_fige: f ? valeursDecisives(vue, f) : null }, qui);
}
export const retirerAvis = (sujet: string, nature: 'avis' | 'accord', option = '', qui?: string) => geste('retirer_avis', { p_sujet: sujet, p_nature: nature, p_option: option }, qui);
export const devoiler = (groupe: string) => geste('devoiler', { p_groupe: groupe });
export const choisirEncre = (encre: string) => geste('choisir_encre', { p_encre: encre });
export const noterCopie = () => geste('marquer_sauvegarde', {});
export const refuserProposition = (id: string) => geste('refuser_proposition', { p_id: id });
export const marquerVu = (seq: number) => { if (seq > (vue.membres.find((m) => m.user_id === vue.moi)?.vu_seq ?? 0)) geste('marquer_vu', { p_seq: seq }); };

// ───────────── Conflits et refus ─────────────
export async function abandonner(cle: string) { file = file.filter((g) => g.cle !== cle); await idb.effacer('file', cle); recalculer(); }
/** Garder ma valeur malgré tout : on repart de la valeur actuelle, avec une nouvelle clé. */
export async function maintenir(g: Geste) {
  await abandonner(g.cle);
  if (g.genre === 'fichier') { inscrire({ genre: 'fichier', chemin: g.chemin }); return; }
  if (g.genre === 'rpc') { geste(g.nom, g.args, g.qui); return; }
  const ops = g.lot.operations.flatMap((o): Operation[] => {
    const f = base.fiches.get(o.id);
    if (o.action !== 'modifier') return [o.action === 'supprimer' && f ? { ...o, base: f.version } : o];
    if (!f || f.supprime_le) return [];
    const champs = Object.fromEntries(Object.entries(o.champs).filter(([k, v]) => !egal(lireChamp(f.data, k), v)));
    return Object.keys(champs).length ? [{ action: 'modifier', id: o.id, champs, avant: Object.fromEntries(Object.keys(champs).map((k) => [k, lireChamp(f.data, k) ?? null])) }] : [];
  });
  if (ops.length) agir(ops, { canal: g.canal as 'app', resume: g.resume, qui: g.qui });
}

// ───────────── Fichiers ─────────────
const adresses = new Map<string, string>();
export async function garderFichier(chemin: string, blob: Blob) { await idb.ecrire('fichiers', chemin, { blob, vu: Date.now(), chemin }); }
export function envoyerFichier(chemin: string) { return inscrire({ genre: 'fichier', chemin }); }
export async function lireFichier(chemin: string): Promise<Blob> {
  const g = await idb.lire<{ blob: Blob }>('fichiers', chemin).catch(() => undefined);
  if (g) return g.blob;
  const b = await leTransport().telecharger(chemin); void garderFichier(chemin, b).then(alleger); return b;
}
export async function adresseFichier(chemin: string): Promise<string> {
  const a = adresses.get(chemin); if (a) return a;
  const u = URL.createObjectURL(await lireFichier(chemin)); adresses.set(chemin, u); return u;
}
export const adresseConnue = (chemin: string) => adresses.get(chemin);
/** Garde sur l'appareil les fichiers récents, 200 Mo au plus. Ce qui n'est pas encore envoyé n'est jamais retiré. */
async function alleger() {
  const tous = (await idb.lireTout<{ blob: Blob; vu: number; chemin: string }>('fichiers')).sort((a, b) => b.vu - a.vu); let total = 0;
  for (const f of tous) { total += f.blob.size; if (total > 200e6 && !file.some((g) => g.genre === 'fichier' && g.chemin === f.chemin)) await idb.effacer('fichiers', f.chemin); }
}

// ───────────── Ouverture et fermeture ─────────────
const surRetour = () => { if (document.visibilityState === 'visible') { void synchroniser(); void vider(); } };
const surReseau = () => { essais = 0; void synchroniser(); void vider(); };
const surCoupure = () => recalculer({ enLigne: false });
export async function ouvrir(t: Transport) {
  fermer(); transport = t; idb.choisirBase(t.genre === 'demo' ? 'a-deux-demonstration' : `a-deux-${t.moi}`);
  base = etatVide(t.moi); file = []; vue = base;
  statut = { attente: 0, problemes: [], envoi: false, enLigne: navigator.onLine !== false, pret: false, derniere: null, panne: null, fragile: false, duo: null };
  try {
    const c = await idb.lire<Omit<Etat, 'fiches'> & { fiches: FicheBrute[] }>('cache', 'etat');
    // Un avis resté provisoire dans ce qui était gardé ici peut être périmé : on redemande tout, une fois.
    if (c?.espace.id && c.moi === t.moi) { base = { ...etatVide(t.moi), ...c, ...(c.avis.some((a) => a.id.startsWith('local-')) ? { espace: { ...c.espace, seq: 0 } } : {}), fiches: new Map(c.fiches.map((f) => [f.id, f])) }; statut.pret = true; }
    file = (await idb.lireTout<Geste>('file')).sort((a, b) => a.n - b.n);
  } catch { /* stockage indisponible : l'app marche en ligne */ }
  recalculer();
  // Le carnet déjà sur le téléphone s'affiche tout de suite ; la mise à jour arrive ensuite.
  const maj = synchroniser(); void maj.then(() => { if (transport === t) void vider(); }); if (!statut.pret) await maj;
  if (base.espace.id) arreter = t.ecouter(base.espace.id, () => void synchroniser());
  const minuterie = setInterval(() => { if (document.visibilityState === 'visible') { void synchroniser(); if (file.length) void vider(); } }, 45000);
  document.addEventListener('visibilitychange', surRetour); addEventListener('online', surReseau); addEventListener('offline', surCoupure);
  if (typeof BroadcastChannel !== 'undefined') {
    canalOnglets = new BroadcastChannel(`a-deux-${t.moi}`);
    canalOnglets.onmessage = async () => { file = (await idb.lireTout<Geste>('file').catch(() => file)).toSorted((a, b) => a.n - b.n); recalculer(); void synchroniser(); };
  }
  const precedent = arreter;
  arreter = () => { precedent?.(); clearInterval(minuterie); document.removeEventListener('visibilitychange', surRetour); removeEventListener('online', surReseau); removeEventListener('offline', surCoupure); canalOnglets?.close(); canalOnglets = null; };
}
// ───────────── À deux devant le même ordinateur ─────────────
/** L'autre se connecte lui aussi, avec son mot de passe. On vérifie que c'est bien le second profil de ce carnet. */
export async function accueillir(t: Transport): Promise<void> {
  if (!transport) return;
  if (t.moi !== transport.moi && !base.membres.some((m) => m.user_id === t.moi)) await synchroniser();
  if (t.moi === transport.moi) throw new ErreurServeur('Ce compte est déjà celui qui tient le clavier');
  if (!base.membres.some((m) => m.user_id === t.moi)) throw new ErreurServeur('Ce compte n’a pas accès à ce carnet');
  second = t; statut = { ...statut, duo: t.moi }; recalculer(); void vider();
}
/** L'autre s'en va. Ce qu'il n'avait pas encore envoyé n'est pas envoyé à sa place : on le signale. */
export async function laisser() {
  second = null; statut = { ...statut, duo: null };
  for (const g of file.filter((x) => x.statut === 'attente' && x.qui && x.qui !== base.moi)) {
    const maj: Geste = { ...g, statut: 'refus', message: `${base.membres.find((m) => m.user_id === g.qui)?.profil ?? 'L’autre'} doit d’abord se reconnecter ici` };
    file = file.map((x) => (x.cle === g.cle ? maj : x)); await idb.ecrire('file', g.cle, maj);
  }
  recalculer();
}
/** Vrai quand rien n'attend : on peut passer le clavier sans laisser un changement derrière soi. */
export const toutEstParti = () => file.length === 0;
export function fermer() { arreter?.(); arreter = null; transport = null; second = null; aEcrire = false; clearTimeout(relance); }
/** Se déconnecter efface tout ce que le carnet avait laissé sur l'appareil. */
export async function quitter() {
  const t = transport; if (!t) return;
  for (const u of adresses.values()) URL.revokeObjectURL(u); adresses.clear();
  const autre = second; fermer(); await ecriture; await idb.toutEffacer().catch(() => undefined);
  if (autre) { await idb.effacerBase(`a-deux-${autre.moi}`); await autre.deconnecter().catch(() => undefined); }
  oublierBrouillons(); oublierEpingles();
  await t.deconnecter();
  base = etatVide(); vue = base; file = []; recalculer({ pret: false });
}

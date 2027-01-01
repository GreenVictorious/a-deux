/**
 * La copie de secours : d'un geste, ou toute seule dans un dossier choisi sur l'ordinateur.
 * Rien ne part ailleurs : le fichier reste là où on le range.
 */
import { useSyncExternalStore } from 'react';
import { aujourdhui } from '../domaine/format.ts';
import { toutes } from '../domaine/types.ts';
import { telecharger } from '../ui/fichiers.ts';
import { etatCourant, leTransport, noterCopie, synchroniser } from './carnet.ts';
import * as idb from './idb.ts';

type Acces = 'granted' | 'denied' | 'prompt';
type Dossier = FileSystemDirectoryHandle & { queryPermission(o: { mode: 'readwrite' }): Promise<Acces>; requestPermission(o: { mode: 'readwrite' }): Promise<Acces>; values(): AsyncIterable<FileSystemHandle> };
type Memoire = { dossier: Dossier; /** Dernière copie complète dans ce dossier. */ le?: string; /** Dernier jour où l'on a essayé : une fois par jour au plus. */ essai?: string; erreur?: string };
export type Copies = { /** Ce que l'on est en train de faire, à dire sur le bouton. */ enCours: string | null; dossier: string | null; accord: boolean; le: string | null; erreur: string | null };
export type Faite = { nom: string; blob: Blob; dans: string | null; manquants: number; fiches: number };

const CLE = 'copies'; const JOUR = 86_400_000; const GARDEES = 4; const RW = { mode: 'readwrite' } as const;
const choisir = () => (window as unknown as { showDirectoryPicker?: (o: object) => Promise<Dossier> }).showDirectoryPicker;
/** Les téléphones ne gardent pas durablement l'accès à un dossier : la copie automatique est une affaire d'ordinateur. */
export const automatiquePossible = () => !!choisir() && !/android|iphone|ipad/i.test(navigator.userAgent);

let memoire: Memoire | null = null; let pour = '';
let etat: Copies = { enCours: null, dossier: null, accord: false, le: null, erreur: null };
const abonnes = new Set<() => void>();
const maj = (x: Partial<Copies> = {}) => { etat = { ...etat, ...x, dossier: memoire?.dossier.name ?? null, le: memoire?.le ?? null, erreur: memoire?.erreur ?? null }; for (const f of abonnes) f(); };
export const useCopies = () => useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, () => etat);
const retenir = async (m: Memoire | null) => { memoire = m; if (m) await idb.ecrire('cache', CLE, m); else await idb.effacer('cache', CLE); maj(); };
const accordDe = async (d: Dossier) => (await d.queryPermission(RW).catch(() => 'denied' as const)) === 'granted';

/** À l'ouverture du carnet, et quand le clavier change de main : chacun a son réglage. */
export async function retrouverDossier() {
  const moi = leTransport().moi; pour = moi; const m = automatiquePossible() ? await idb.lire<Memoire>('cache', CLE).catch(() => undefined) : undefined; const accord = m ? await accordDe(m.dossier) : false;
  if (pour !== moi) return; memoire = m ?? null; maj({ accord });
}
/** Au-delà de 200 Mo de fichiers, une fois par mois suffit : la formule gratuite limite ce qui est téléchargé. */
export const rythme = () => (toutes(etatCourant(), 'document').reduce((n, d) => n + Number(d.data.taille ?? 0), 0) > 200e6 ? 30 : 7);
export const copieDue = () => !!memoire && (!memoire.le || Date.now() - Date.parse(memoire.le) > (rythme() - 0.5) * JOUR);

/** Garde les plus récentes. Seuls les fichiers que le carnet a lui-même écrits ici sont concernés. */
async function elaguer(d: Dossier, base: string) {
  const noms: string[] = []; for await (const f of d.values()) if (f.kind === 'file' && new RegExp(`^${base}-auto-\\d{4}-\\d{2}-\\d{2}\\.zip$`).test(f.name)) noms.push(f.name);
  for (const n of noms.sort().slice(0, -GARDEES)) await d.removeEntry(n);
}
async function ranger(d: Dossier, nom: string, blob: Blob) {
  const f = await d.getFileHandle(nom, { create: true }); const w = await f.createWritable(); await w.write(blob); await w.close();
  if ((await f.getFile()).size !== blob.size) throw new Error('Copie incomplète');
}
/** `seule` : personne n'a rien demandé, donc rien n'est téléchargé à côté si le dossier ne répond pas. */
async function copier(seule: boolean): Promise<Faite | null> {
  if (etat.enCours) return null;
  const t = leTransport(); const base = t.genre === 'demo' ? 'a-deux-exemple' : 'a-deux'; const jour = aujourdhui(); maj({ enCours: 'Préparation' });
  const suivre = async (x: Partial<Memoire>) => { if (memoire && leTransport().moi === t.moi) await retenir({ ...memoire, ...x }); };
  try {
    await synchroniser(); const { faireSauvegarde } = await import('./zip.ts');
    const { blob, manquants, fiches } = await faireSauvegarde((n, tous) => maj({ enCours: `Fichiers : ${n} sur ${tous}` })); const d = etat.accord ? memoire?.dossier : undefined;
    if (d) try {
      const nom = `${base}-auto-${jour}.zip`; await ranger(d, nom, blob);
      if (manquants.length) await suivre({ essai: jour, erreur: 'La dernière copie est incomplète : des fichiers n’ont pas pu être lus.' });
      else { await suivre({ le: new Date().toISOString(), essai: jour, erreur: undefined }); await elaguer(d, base).catch(() => undefined); }
      if (!manquants.length || !seule) noterCopie(); return { nom, blob, dans: d.name, manquants: manquants.length, fiches };
    } catch { await suivre({ essai: jour, erreur: `Le dossier « ${d.name} » n’est plus accessible. Choisissez-le à nouveau.` }); }
    if (seule) return null;
    const nom = `${base}-${jour}.zip`; telecharger(blob, nom); noterCopie(); return { nom, blob, dans: null, manquants: manquants.length, fiches };
  } finally { maj({ enCours: null }); }
}
export const sauver = () => copier(false);
/** Appelée régulièrement pendant que le carnet est ouvert. Un seul onglet s'en charge. */
export async function copierSiBesoin() {
  if (!memoire || !etat.accord || etat.enCours || !copieDue() || memoire.essai === aujourdhui()) return;
  const faire = async () => { const m = await idb.lire<Memoire>('cache', CLE).catch(() => undefined); if (m) memoire = m; if (memoire && copieDue() && memoire.essai !== aujourdhui()) await copier(true).catch(() => undefined); };
  if (navigator.locks) await navigator.locks.request('a-deux-copie', { ifAvailable: true }, async (v) => { if (v) await faire(); }); else await faire();
}
/** Renvoie `null` si l'on a refermé la fenêtre sans choisir. */
export async function choisirDossier(): Promise<Faite | null> {
  let d: Dossier; try { d = await choisir()!({ id: 'a-deux-copies', mode: 'readwrite', startIn: 'documents' }); } catch (x) { if ((x as Error).name === 'AbortError') return null; throw new Error('Ce dossier ne peut pas être utilisé. Essayez-en un autre.'); }
  if (!(await accordDe(d)) && (await d.requestPermission(RW)) !== 'granted') return null;
  await retenir({ dossier: d }); maj({ accord: true }); return copier(false);
}
export async function redonnerAccord(): Promise<Faite | null> {
  if (!memoire || (await memoire.dossier.requestPermission(RW).catch(() => 'denied')) !== 'granted') return null;
  maj({ accord: true }); return copieDue() ? copier(false) : null;
}
export const arreterAutomatique = async () => { await retenir(null); maj({ accord: false }); };

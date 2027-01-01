import { strFromU8, strToU8, unzip, zip, type AsyncZippable, type Unzipped } from 'fflate';
import { csvBudget, csvInvites, csvPaiements, csvPrestataires, csvTaches, evenementsCalendrier, ics } from '../domaine/exports.ts';
import { lireSauvegarde, planifierRestauration, sauvegarder, type Sauvegarde } from '../domaine/sauvegarde.ts';
import { toutes } from '../domaine/types.ts';
import { agir, envoyerFichier, etatCourant, garderFichier, lireFichier } from './carnet.ts';

const LISEZ = `À deux : sauvegarde complète

carnet.json      tout le carnet, à redonner à l'app pour le restaurer (page Sauvegarde, « Restaurer »)
tableaux/        les mêmes informations en CSV, lisibles dans un tableur
calendrier.ics   échéances et rendez-vous
fichiers/        photos, devis, contrats

Ce dossier contient des données personnelles, dont celles de vos invités. Gardez-le dans un endroit privé.
`;
export async function faireSauvegarde(progres: (fait: number, total: number) => void): Promise<{ blob: Blob; manquants: string[]; fiches: number }> {
  const e = etatCourant(); const docs = toutes(e, 'document'); const manquants: string[] = []; const f: AsyncZippable = {
    'LISEZ-MOI.txt': strToU8(LISEZ), 'carnet.json': strToU8(JSON.stringify(sauvegarder(e), null, 1)), 'calendrier.ics': strToU8(ics(evenementsCalendrier(e))),
    'tableaux/invites.csv': strToU8(csvInvites(e)), 'tableaux/budget.csv': strToU8(csvBudget(e)), 'tableaux/paiements.csv': strToU8(csvPaiements(e)), 'tableaux/taches.csv': strToU8(csvTaches(e)), 'tableaux/prestataires.csv': strToU8(csvPrestataires(e)),
  };
  let n = 0; for (const d of docs) { try { f[`fichiers/${d.data.chemin.split('/').pop()}`] = [new Uint8Array(await (await lireFichier(d.data.chemin)).arrayBuffer()), { level: 0 }]; } catch { manquants.push(d.data.nom); } progres(++n, docs.length); }
  const u = await new Promise<Uint8Array<ArrayBuffer>>((ok, ko) => zip(f, (x, b) => (x ? ko(x) : ok(b as Uint8Array<ArrayBuffer>))));
  // Une copie ne vaut que si elle se relit : on la rouvre avant de dire qu'elle est faite.
  const relu = await new Promise<Unzipped>((ok, ko) => unzip(u, { filter: (x) => x.name === 'carnet.json' }, (x, b) => (x ? ko(x) : ok(b)))); const fiches = lireSauvegarde(JSON.parse(strFromU8(relu['carnet.json'])))?.fiches.length ?? 0;
  if (fiches !== lireSauvegarde(sauvegarder(e))?.fiches.length) throw new Error('La copie ne se relit pas. Réessayez.');
  return { blob: new Blob([u], { type: 'application/zip' }), manquants, fiches };
}
export type Archive = { sauvegarde: Sauvegarde; fichiers: Unzipped };
export async function ouvrirArchive(f: File): Promise<Archive> {
  const u = new Uint8Array(await f.arrayBuffer()); const z = f.name.endsWith('.json') ? { 'carnet.json': u } : await new Promise<Unzipped>((ok, ko) => unzip(u, (x, b) => (x ? ko(new Error('Ce fichier n’est pas une archive lisible')) : ok(b))));
  let s: Sauvegarde | null = null; try { s = lireSauvegarde(JSON.parse(strFromU8(z['carnet.json']))); } catch { /* traité juste après */ } if (!s) throw new Error('Ce fichier ne contient pas de sauvegarde du carnet'); return { sauvegarde: s, fichiers: z };
}
export async function restaurer(a: Archive, mode: 'manquantes' | 'retour', progres: (x: string) => void): Promise<{ ok: boolean; message: string }> {
  const e = etatCourant(); const plan = planifierRestauration(e, a.sauvegarde, mode); if (!plan.lots.length) return { ok: true, message: 'Tout est déjà là : rien à restaurer' };
  let i = 0; for (const f of plan.fichiers) { const b = a.fichiers[`fichiers/${f.chemin.split('/').pop()}`]; progres(`Fichiers : ${++i} sur ${plan.fichiers.length}`); if (!b) continue; const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv' }[f.vers.split('.').pop() ?? ''] ?? (a.sauvegarde.fiches.find((x) => x.data.chemin === f.chemin)?.data.mime as string | undefined) ?? 'application/octet-stream'; await garderFichier(f.vers, new Blob([b as Uint8Array<ArrayBuffer>], { type: mime })); envoyerFichier(f.vers); }
  i = 0; for (const l of plan.lots) { progres(`Fiches : ${++i} sur ${plan.lots.length}`); const r = await agir(l, { canal: 'restauration', resume: 'Restauration' }).fin; if (r.statut !== 'applique') return { ok: false, message: r.message ?? 'Restauration interrompue. Rien n’a été perdu.' }; }
  return { ok: true, message: 'Carnet restauré' };
}

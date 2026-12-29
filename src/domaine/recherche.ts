/** Recherche de prestataires : construire une requête et filtrer ce que l'on sait déjà. */
import { sansAccent } from './format.ts';
import { projet, toutes, type Etat, type Fiche } from './types.ts';
import { offreCourante } from './decisions.ts';
import { montantDevis } from './budget.ts';

export type Criteres = {
  categorie: string; secteur?: string; mots?: string; assis?: number; debout?: number; budgetMax?: number; distanceMax?: number;
  hebergement?: boolean; exclusivite?: boolean; plan_pluie?: boolean; accessibilite?: boolean; stationnement?: boolean; traiteur_libre?: boolean; finApres?: string;
};
export type ResultatWeb = { titre: string; url: string; extrait: string; site: string };

const PLURIEL: Record<string, string> = { Lieu: 'lieu de réception mariage', Traiteur: 'traiteur mariage', Photographe: 'photographe mariage', Vidéaste: 'vidéaste mariage', DJ: 'DJ mariage', Fleuriste: 'fleuriste mariage', Hébergement: 'gîte de groupe hébergement', Transport: 'location navette minibus avec chauffeur' };
export function requete(c: Criteres): string {
  return [PLURIEL[c.categorie] ?? `${c.categorie.toLowerCase()} mariage`, c.secteur, c.assis ? `${c.assis} personnes assises` : '', c.hebergement ? 'avec hébergement' : '', c.traiteur_libre ? 'traiteur libre' : '', c.accessibilite ? 'accessible PMR' : '', c.mots].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
export const lienWeb = (c: Criteres) => `https://www.google.com/search?q=${encodeURIComponent(requete(c))}`;
export const lienCarte = (c: Criteres) => `https://www.google.com/maps/search/${encodeURIComponent([PLURIEL[c.categorie] ?? c.categorie, c.secteur].filter(Boolean).join(' '))}`;
export function demandeAssistant(e: Etat, c: Criteres): string {
  const p = projet(e)?.data;
  const souhaits = [c.assis && `${c.assis} places assises au moins`, c.debout && `${c.debout} personnes debout`, c.budgetMax && `moins de ${c.budgetMax / 100} €`, c.hebergement && 'hébergement sur place', c.exclusivite && 'exclusivité du lieu', c.plan_pluie && 'solution en cas de pluie', c.accessibilite && 'accessible en fauteuil', c.stationnement && 'stationnement', c.traiteur_libre && 'traiteur libre', c.finApres && `fête possible après ${c.finApres}`].filter(Boolean);
  return `Cherche sur le web ${PLURIEL[c.categorie] ?? c.categorie.toLowerCase()} ${c.secteur ? `dans ce secteur : ${c.secteur}` : ''}${p?.date ? `, pour le ${p.date}` : p?.periode ? `, pour ${p.periode}` : ''}. ${souhaits.length ? `Ce qui compte : ${souhaits.join(', ')}. ` : ''}${c.mots ? `Précision : ${c.mots}. ` : ''}Privilégie les sites officiels. Donne pour chaque piste la page source et la date de consultation, et dis clairement ce qui est inconnu. La disponibilité et le prix restent à vérifier tant que le prestataire ne les a pas confirmés. Propose-moi les meilleures pistes avec vendor.create.`;
}

export type Verdict = 'oui' | 'non' | 'inconnu';
const OUI_NON_CRITERES = ['hebergement', 'exclusivite', 'plan_pluie', 'accessibilite', 'stationnement', 'traiteur_libre'] as const;
/** Chaque critère vaut oui, non ou inconnu : une information absente n'élimine jamais une piste. */
export function evaluer(e: Etat, v: Fiche<'prestataire'>, c: Partial<Criteres>): { critere: string; verdict: Verdict }[] {
  const d = v.data; const r: { critere: string; verdict: Verdict }[] = [];
  const seuil = (nom: string, val: number | null | undefined, ok: (n: number) => boolean) => r.push({ critere: nom, verdict: val == null ? 'inconnu' : ok(val) ? 'oui' : 'non' });
  if (c.secteur) { const s = sansAccent(`${d.ville ?? ''} ${d.adresse ?? ''}`); if (s.trim() && s.includes(sansAccent(c.secteur))) r.push({ critere: c.secteur, verdict: 'oui' }); }
  if (c.assis) seuil(`${c.assis} assis`, d.capacite_assise, (n) => n >= c.assis!);
  if (c.debout) seuil(`${c.debout} debout`, d.capacite_debout, (n) => n >= c.debout!);
  if (c.distanceMax) seuil(`à moins de ${c.distanceMax} km`, d.distance_km, (n) => n <= c.distanceMax!);
  if (c.budgetMax) { const o = offreCourante(e, v.id); seuil('dans le budget', o ? montantDevis(e, o) : null, (n) => n <= c.budgetMax!); }
  const noms: Record<string, string> = { hebergement: 'hébergement', exclusivite: 'exclusivité', plan_pluie: 'plan pluie', accessibilite: 'accessible', stationnement: 'stationnement', traiteur_libre: 'traiteur libre' };
  for (const k of OUI_NON_CRITERES) if (c[k]) r.push({ critere: noms[k], verdict: (d[k] as Verdict | undefined) ?? 'inconnu' });
  if (c.finApres) { const h = (x: string) => { const n = Number(x.slice(0, 2)) * 60 + Number(x.slice(3)); return n < 600 ? n + 1440 : n; }; r.push({ critere: `jusqu’à ${c.finApres.replace(':00', ' h')}`, verdict: d.heure_fin ? (h(d.heure_fin) >= h(c.finApres) ? 'oui' : 'non') : 'inconnu' }); }
  return r;
}
export function filtrer(e: Etat, c: Partial<Criteres>) {
  return toutes(e, 'prestataire').filter((v) => !c.categorie || v.data.categorie === c.categorie).map((v) => { const criteres = evaluer(e, v, c); return { v, criteres, ecarte: criteres.some((x) => x.verdict === 'non'), inconnus: criteres.filter((x) => x.verdict === 'inconnu').length }; })
    .sort((a, b) => Number(a.ecarte) - Number(b.ecarte) || a.inconnus - b.inconnus || a.v.data.nom.localeCompare(b.v.data.nom, 'fr'));
}
/** Distance à vol d'oiseau entre deux points, en kilomètres. */
export function volOiseau(a: [number, number], b: [number, number]): number {
  const r = (x: number) => (x * Math.PI) / 180; const [la, lo] = a; const [lb, lp] = b;
  const h = Math.sin(r(lb - la) / 2) ** 2 + Math.cos(r(la)) * Math.cos(r(lb)) * Math.sin(r(lp - lo) / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)));
}

export function courriel(e: Etat, v: Fiche<'prestataire'>, genre: 'devis' | 'visite' | 'relance', questions: string[]): { objet: string; corps: string } {
  const p = projet(e)?.data; const quand = p?.date ? `le ${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${p.date}T12:00:00Z`))}` : p?.periode ? `${p.periode} (date encore souple)` : 'à une date encore ouverte';
  const combien = p?.effectif_max ? `${p.effectif_min && p.effectif_min !== p.effectif_max ? `${p.effectif_min} à ` : ''}${p.effectif_max} personnes` : null;
  const intro = { devis: `Nous préparons notre mariage, prévu ${quand}${combien ? `, avec ${combien}` : ''}. Pourriez-vous nous dire si vous êtes disponibles et nous adresser un devis détaillé, TTC ?`, visite: `Nous préparons notre mariage, prévu ${quand}${combien ? `, avec ${combien}` : ''}. Nous aimerions vous rencontrer sur place. Quels jours vous conviendraient ?`, relance: `Nous revenons vers vous au sujet de notre mariage, prévu ${quand}${combien ? `, avec ${combien}` : ''}. Avez-vous pu regarder notre demande ?` }[genre];
  const objet = { devis: 'Mariage : demande de devis', visite: 'Mariage : demande de visite', relance: 'Mariage : suite de notre demande' }[genre];
  return { objet, corps: `Bonjour${v.data.contact_nom ? ` ${v.data.contact_nom}` : ''},\n\n${intro}\n${questions.length ? `\nQuelques questions pour nous aider à avancer :\n${questions.map((q) => `- ${q}`).join('\n')}\n` : ''}\nMerci beaucoup, et bonne journée,\nRebecca et Laurent` };
}

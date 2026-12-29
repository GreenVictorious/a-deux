import { coutDevis, effectifDans, scenarioActif, type CoutDevis } from './budget.ts';
import { euros } from './format.ts';
import { offreCourante } from './decisions.ts';
import { PRESTATIONS, type Effectif, type Prestation } from './schema.ts';
import { fiche, type Etat, type Fiche } from './types.ts';

export type EtatPrestation = 'inclus' | 'en_sus' | 'absent' | 'inconnu';
export type Offre = {
  prestataire: Fiche<'prestataire'>; devis?: Fiche<'devis'>; cout: CoutDevis | null;
  prestations: Record<Prestation, { etat: EtatPrestation; montant?: number | null }>;
  aVerifier: string[]; complet: boolean;
};
export type Comparaison = {
  offres: Offre[]; verdict: { concluant: boolean; phrase: string; moinsChere?: string };
  lignes: { cle: Prestation; nom: string; cellules: Offre['prestations'][Prestation][]; differe: boolean }[];
};

/** Compare des offres à effectif identique. Tant qu'un frais est inconnu, aucune économie n'est annoncée. */
export function comparer(e: Etat, ids: string[], effectifs?: Record<string, Effectif>): Comparaison {
  const s = scenarioActif(e);
  const eff = (m: string): Effectif => effectifs?.[m] ?? effectifDans(e, s, m);
  const offres = ids.slice(0, 4).flatMap((id): Offre[] => {
    const devisDirect = fiche(e, 'devis', id);
    const prestataire = fiche(e, 'prestataire', devisDirect?.data.prestataire_id ?? id);
    if (!prestataire) return [];
    const devis = devisDirect ?? offreCourante(e, prestataire.id);
    const cout = devis ? coutDevis(e, devis, eff) : null;
    const prestations = Object.fromEntries(Object.keys(PRESTATIONS).map((k) => {
      const etat = devis?.data.prestations?.[k] ?? 'inconnu';
      return [k, { etat, ...(etat === 'en_sus' ? { montant: devis?.data.supplements?.[k] ?? null } : {}) }];
    })) as Offre['prestations'];
    const aVerifier = [
      ...(!devis ? ['Aucun devis enregistré'] : []),
      ...(devis && devis.data.ttc !== 'ttc' ? [devis.data.ttc === 'ht' ? 'Prix hors taxes' : 'TTC ou HT ?'] : []),
      ...(cout?.inconnus ?? []).map((x) => `${x} : prix inconnu`),
      ...(Object.entries(prestations) as [Prestation, { etat: EtatPrestation }][]).filter(([, v]) => v.etat === 'inconnu').map(([k]) => `${PRESTATIONS[k]} : non précisé`),
      ...(devis?.data.incertitudes ?? []),
    ];
    return [{ prestataire, devis, cout, prestations, aVerifier, complet: !!cout && cout.total !== null && aVerifier.length === 0 }];
  });
  const lignes = (Object.keys(PRESTATIONS) as Prestation[]).map((cle) => {
    const cellules = offres.map((o) => o.prestations[cle]);
    return { cle, nom: PRESTATIONS[cle], cellules, differe: new Set(cellules.map((c) => c.etat)).size > 1 };
  });
  return { offres, lignes, verdict: conclure(offres) };
}
function conclure(offres: Offre[]): Comparaison['verdict'] {
  if (offres.length < 2) return { concluant: false, phrase: 'Choisissez au moins deux offres.' };
  const sansPrix = offres.filter((o) => o.cout?.total == null);
  if (sansPrix.length) return { concluant: false, phrase: `Pas encore comparable : il manque un prix pour ${sansPrix.map((o) => o.prestataire.data.nom).join(' et ')}.` };
  const tri = [...offres].sort((a, b) => a.cout!.total! - b.cout!.total!);
  const [a, b] = tri; const d = b.cout!.total! - a.cout!.total!;
  // Une prestation non proposée devra être payée ailleurs : elle empêche aussi de conclure.
  const manques = offres.filter((o) => !o.complet || o.cout!.aPrevoir.length);
  if (manques.length) {
    return { concluant: false, phrase: `${a.prestataire.data.nom} affiche ${euros(d)} de moins, mais ce n’est pas une économie : ${manques.map((o) => { const n = o.aVerifier.length + o.cout!.aPrevoir.length; return `${n} point${n > 1 ? 's' : ''} à vérifier chez ${o.prestataire.data.nom}`; }).join(', ')}.` };
  }
  return d === 0 ? { concluant: true, phrase: 'Même coût, à périmètre égal.' } : { concluant: true, moinsChere: a.prestataire.id, phrase: `À périmètre égal, ${a.prestataire.data.nom} coûte ${euros(d)} de moins.` };
}

/** Ce qu'il faut demander pour pouvoir trancher, déduit des trous de la fiche et du devis. */
export function questionsAPoser(e: Etat, prestataireId: string): string[] {
  const p = fiche(e, 'prestataire', prestataireId); if (!p) return [];
  const o = comparer(e, [prestataireId]).offres[0]; const q: string[] = []; const d = p.data;
  const lieu = d.categorie === 'Lieu'; const repas = d.categorie === 'Traiteur';
  if (d.disponibilite !== 'confirmee') q.push('Êtes-vous disponible à notre date, et jusqu’à quand pouvez-vous poser une option sans frais ?');
  if (lieu) {
    if (!d.capacite_assise || !d.capacite_debout) q.push('Quelle est la capacité assise, et la capacité debout ?');
    if (!d.heure_fin) q.push('Jusqu’à quelle heure peut-on rester, et que coûte une heure supplémentaire ?');
    if (!d.plan_pluie) q.push('Que se passe-t-il s’il pleut ? Peut-on voir la salle de repli ?');
    if (!d.exclusivite) q.push('Avons-nous le lieu pour nous seuls ?');
    if (!d.traiteur_libre) q.push('Peut-on venir avec notre traiteur ?');
    if (!d.nuisances) q.push('Y a-t-il une limite sonore ou des voisins à ménager ?');
    if (!d.stationnement) q.push('Où se gare-t-on, et pour combien de voitures ?');
    if (!d.accessibilite) q.push('Le lieu est-il accessible en fauteuil, toilettes comprises ?');
    if (!d.hebergement) q.push('Peut-on dormir sur place ? Combien de couchages, à quel prix ?');
  }
  const utiles: Partial<Record<Prestation, string>> = lieu
    ? { mobilier: 'Les tables et les chaises sont-elles comprises ?', menage: 'Le ménage est-il inclus ?', bouchon: 'Y a-t-il un droit de bouchon ?', heures_sup: 'Combien coûte une heure supplémentaire ?' }
    : repas
      ? { personnel: 'Combien de personnes en salle et en cuisine, jusqu’à quelle heure ?', vaisselle: 'La vaisselle et le nappage sont-ils compris ?', boissons: 'Quelles boissons sont comprises ?', bouchon: 'Y a-t-il un droit de bouchon ?', livraison: 'La livraison et la reprise sont-elles comprises ?', heures_sup: 'Que coûte une heure supplémentaire de service ?' }
      : { livraison: 'Les frais de déplacement sont-ils compris ?', heures_sup: 'Que coûte une heure supplémentaire ?' };
  for (const [k, v] of Object.entries(utiles)) if (o?.prestations[k as Prestation].etat === 'inconnu') q.push(v);
  if (o?.devis?.data.ttc !== 'ttc') q.push('Le prix annoncé est-il bien TTC ?');
  if (repas) q.push('Quel est le minimum facturé, et la date limite pour l’effectif définitif ?');
  if (!o?.devis?.data.annulation) q.push('Quelles sont les conditions d’annulation et de report ?');
  return [...new Set(q)];
}

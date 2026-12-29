import { euros, joursEntre, aujourdhui, pluriel } from './format.ts';
import { effectifPrevu, moments } from './invites.ts';
import { PRESTATIONS, type Effectif, type Prestation, type TarifMoment } from './schema.ts';
import { fiche, projet, toutes, type Etat, type Fiche } from './types.ts';

export type Ligne = { libelle: string; montant: number | null; note?: string; ficheId?: string };
export type Explication = { titre: string; phrase: string; lignes: Ligne[]; total: number | null };

export type Minimum = { moment: string; minimum: number; reels: number; factures: number; surcout: number };
export type CoutDevis = { total: number | null; lignes: Ligne[]; inconnus: string[]; aPrevoir: string[]; minimums: Minimum[]; effectifs: { moment: string; effectif: Effectif }[] };

export type Scenario = Fiche<'scenario'>;
export const effectifDans = (e: Etat, s: Scenario | null | undefined, momentId: string): Effectif => s?.data.effectifs?.[momentId] ?? effectifPrevu(e, momentId);

/** Ce que coûte une offre pour un effectif donné. Un prix absent reste inconnu, il ne vaut jamais zéro. */
export function coutDevis(e: Etat, d: Fiche<'devis'>, effectif: (momentId: string) => Effectif, tarifs?: TarifMoment[]): CoutDevis {
  const r: CoutDevis = { total: null, lignes: [], inconnus: [], aPrevoir: [], minimums: [], effectifs: [] };
  const x = d.data;
  let connu = 0; let auMoinsUn = false;
  const ajouter = (libelle: string, montant: number | null | undefined, note?: string) => {
    if (montant === null || montant === undefined) { r.lignes.push({ libelle, montant: null, note }); r.inconnus.push(libelle); return; }
    connu += montant; auMoinsUn = true; r.lignes.push({ libelle, montant, note });
  };
  const lt = tarifs ?? x.tarifs ?? [];
  if (x.base === 'par_personne' && lt.length) {
    if (x.fixe !== undefined) ajouter('Part fixe', x.fixe);
    for (const t of lt) {
      const m = fiche(e, 'moment', t.moment_id)?.data.nom ?? 'Moment';
      const eff = effectif(t.moment_id);
      r.effectifs.push({ moment: m, effectif: eff });
      const mini = t.minimum ?? 0;
      const reels = t.minimum_base === 'couverts' ? eff.adultes + eff.enfants : eff.adultes;
      const manquants = Math.max(0, mini - reels);
      if (t.adulte === null || t.adulte === undefined) ajouter(`${m} · adultes`, null);
      else {
        const factures = eff.adultes + manquants;
        ajouter(`${m} · ${pluriel(factures, 'adulte')} × ${euros(t.adulte)}`, factures * t.adulte,
          manquants ? `Minimum facturé de ${mini} : ${pluriel(manquants, 'couvert')} payé${manquants > 1 ? 's' : ''} sans convive` : undefined);
        if (mini) r.minimums.push({ moment: m, minimum: mini, reels, factures: reels + manquants, surcout: manquants * t.adulte });
      }
      if (eff.enfants) ajouter(`${m} · ${pluriel(eff.enfants, 'enfant')}${t.enfant != null ? ` × ${euros(t.enfant)}` : ''}`, t.enfant == null ? null : eff.enfants * t.enfant);
    }
  } else {
    ajouter(x.base === 'par_personne' ? 'Tarif par personne' : 'Forfait', x.montant ?? x.fixe);
  }
  for (const [k, etat] of Object.entries(x.prestations ?? {})) {
    const nom = PRESTATIONS[k as Prestation] ?? k;
    if (etat === 'en_sus') ajouter(nom, x.supplements?.[k], 'En sus');
    if (etat === 'absent') r.aPrevoir.push(nom);
  }
  r.total = auMoinsUn ? connu : null;
  return r;
}
export const prestationsNonPrecisees = (d: Fiche<'devis'>): string[] =>
  Object.entries(PRESTATIONS).filter(([k]) => !d.data.prestations?.[k]).map(([, v]) => v);

/** Le montant d'un devis dans la situation courante (scénario actif compris). */
export const montantDevis = (e: Etat, d: Fiche<'devis'>, s: Scenario | null = scenarioActif(e)): number | null =>
  coutDevis(e, d, (m) => effectifDans(e, s, m), s?.data.tarifs?.[d.id]).total;

export const scenarioActif = (e: Etat): Scenario | null => fiche(e, 'scenario', projet(e)?.data.scenario_actif) ?? null;

export type SourcePrevision = 'engagement' | 'offre' | 'hypothese' | 'estimation' | 'inconnu';
export type LignePoste = {
  poste: Fiche<'poste'> | null; nom: string; enveloppe: number | null; prevision: number | null; source: SourcePrevision; engage: number; paye: number; solde: number;
  lignes: Ligne[]; notes: string[]; inconnus: string[]; depenses: Fiche<'depense'>[];
};
export type Budget = {
  scenario: Scenario | null;
  postes: LignePoste[];
  plafond: number | null; reserve: number; enveloppes: number; prevision: number; engage: number; paye: number; solde: number; marge: number | null;
  rembourse: number; cautions: { versees: number; rendues: number; dehors: number }; contributions: { recues: number; attendues: number };
  sansChiffre: string[]; inconnus: string[];
  explications: Record<'enveloppe' | 'prevision' | 'engage' | 'paye' | 'solde' | 'marge', Explication>;
};

export const paiementsDe = (e: Etat, depenseId: string) =>
  toutes(e, 'paiement').filter((p) => p.data.depense_id === depenseId).sort((a, b) => (a.data.paye_le ?? a.data.prevu_le ?? '9').localeCompare(b.data.paye_le ?? b.data.prevu_le ?? '9'));
export const payeSur = (e: Etat, depenseId: string) => {
  let sorti = 0; let rendu = 0;
  for (const p of paiementsDe(e, depenseId)) if (p.data.paye_le) { if (p.data.sens === 'remboursement') rendu += p.data.montant; else sorti += p.data.montant; }
  return { sorti, rendu, net: sorti - rendu };
};

export function calculerBudget(e: Etat, scenario: Scenario | null = scenarioActif(e)): Budget {
  const p = projet(e)?.data;
  const depenses = toutes(e, 'depense');
  const postes = [...toutes(e, 'poste')].filter((x) => !x.data.sans_objet).sort((a, b) => (a.data.ordre ?? 99) - (b.data.ordre ?? 99) || a.data.nom.localeCompare(b.data.nom, 'fr'));
  const connus = new Set(postes.map((x) => x.id));
  const effectif = (m: string) => effectifDans(e, scenario, m);

  const calculer = (poste: Fiche<'poste'> | null, siennes: Fiche<'depense'>[]): LignePoste => {
    const l: LignePoste = {
      poste, nom: poste?.data.nom ?? 'Sans poste', enveloppe: poste?.data.enveloppe ?? null, prevision: null, source: 'inconnu', engage: 0, paye: 0, solde: 0,
      lignes: [], notes: [], inconnus: [], depenses: siennes,
    };
    const actives = siennes.filter((d) => d.data.statut !== 'annulee' && d.data.nature !== 'caution');
    let projete = 0;
    for (const d of actives) {
      const { net } = payeSur(e, d.id);
      l.engage += d.data.montant; l.paye += net; l.solde += Math.max(0, d.data.montant - net);
      // Un contrat au couvert se recalcule quand le scénario change l'effectif ; le contrat, lui, ne bouge pas.
      const dv = fiche(e, 'devis', d.data.devis_id);
      let vu = d.data.montant; let note: string | undefined;
      if (dv && dv.data.base === 'par_personne' && (dv.data.tarifs ?? []).some((t) => scenario?.data.effectifs?.[t.moment_id])) {
        const c = coutDevis(e, dv, effectif, scenario?.data.tarifs?.[dv.id]);
        if (c.total !== null) { vu = c.total; note = `Contrat recalculé à l’effectif du scénario (engagé : ${euros(d.data.montant)})`; }
      }
      projete += vu;
      l.lignes.push({ libelle: d.data.libelle, montant: vu, ficheId: d.id, note });
    }
    for (const d of siennes) {
      if (d.data.statut !== 'annulee' || d.data.nature === 'caution') continue;
      const { net } = payeSur(e, d.id);
      if (net > 0) { l.paye += net; projete += net; l.lignes.push({ libelle: `${d.data.libelle} (annulé)`, montant: net, ficheId: d.id, note: 'Versé et non remboursé' }); }
    }

    const choisi = poste ? fiche(e, 'devis', scenario?.data.devis_retenus?.[poste.id]) : undefined;
    const autreContrat = choisi && actives.length > 0 && !actives.some((d) => d.data.devis_id === choisi.id);
    const suppose = poste ? scenario?.data.couts?.[poste.id] : undefined;
    if (suppose !== undefined) {
      l.source = 'hypothese'; l.prevision = suppose; l.lignes = [{ libelle: 'Hypothèse du scénario', montant: suppose, ficheId: scenario!.id }];
      if (actives.length) l.notes.push(`Un engagement de ${euros(l.engage)} existe déjà sur ce poste.`);
    } else if (choisi && (autreContrat || !actives.length)) {
      const c = coutDevis(e, choisi, effectif, scenario?.data.tarifs?.[choisi.id]);
      l.source = 'offre'; l.prevision = c.total; l.inconnus.push(...c.inconnus);
      l.lignes = c.lignes.map((x) => ({ ...x, ficheId: choisi.id }));
      if (autreContrat) { l.notes.push(`Contrat déjà signé pour ${euros(l.engage)} : frais d’annulation à vérifier.`); l.inconnus.push('Frais d’annulation'); }
    } else if (l.lignes.length) {
      l.source = 'engagement';
      const reste = poste?.data.reste_a_prevoir ?? 0;
      if (reste) l.lignes.push({ libelle: 'Reste à prévoir', montant: reste, ficheId: poste!.id });
      l.prevision = projete + reste;
      if (poste?.data.estimation) l.notes.push(`L’estimation de ${euros(poste.data.estimation)} est remplacée par les engagements.`);
    } else if (poste?.data.estimation !== undefined) {
      l.source = 'estimation'; l.prevision = poste.data.estimation;
      l.lignes = [{ libelle: 'Estimation', montant: poste.data.estimation, ficheId: poste.id, note: poste.data.estimation_source ?? 'Notre estimation, pas un prix obtenu' }];
    }
    return l;
  };

  const lignes = postes.map((x) => calculer(x, depenses.filter((d) => d.data.poste_id === x.id)));
  const orphelines = depenses.filter((d) => d.data.nature !== 'caution' && !(d.data.poste_id && connus.has(d.data.poste_id)));
  if (orphelines.length) lignes.push(calculer(null, orphelines));

  const somme = (f: (l: LignePoste) => number | null) => lignes.reduce((s, l) => s + (f(l) ?? 0), 0);
  const enveloppes = somme((l) => l.enveloppe);
  const prevision = somme((l) => l.prevision);
  const engage = somme((l) => l.engage);
  const paye = somme((l) => l.paye);
  const solde = somme((l) => l.solde);
  const plafond = p?.plafond ?? null;
  const reserve = p?.reserve ?? 0;
  const marge = plafond === null ? null : plafond - reserve - prevision;
  const sansChiffre = lignes.filter((l) => l.prevision === null).map((l) => l.nom);

  const cautions = { versees: 0, rendues: 0, dehors: 0 };
  let rembourse = 0;
  for (const d of depenses) {
    const x = payeSur(e, d.id);
    if (d.data.nature === 'caution') { cautions.versees += x.sorti; cautions.rendues += x.rendu; } else rembourse += x.rendu;
  }
  cautions.dehors = cautions.versees - cautions.rendues;
  const contributions = { recues: 0, attendues: 0 };
  for (const c of toutes(e, 'contribution')) if (c.data.recu_le) contributions.recues += c.data.montant; else contributions.attendues += c.data.montant;

  const parPoste = (f: (l: LignePoste) => number | null, garder: (l: LignePoste) => boolean = () => true): Ligne[] =>
    lignes.filter(garder).map((l) => ({ libelle: l.nom, montant: f(l), ficheId: l.poste?.id }));
  const toutesDepenses = lignes.flatMap((l) => l.depenses.filter((d) => d.data.statut !== 'annulee'));

  return {
    scenario, postes: lignes, plafond, reserve, enveloppes, prevision, engage, paye, solde, marge, rembourse, cautions, contributions, sansChiffre,
    inconnus: lignes.flatMap((l) => l.inconnus.map((x) => `${l.nom} · ${x}`)),
    explications: {
      enveloppe: { titre: 'Enveloppes', phrase: 'Ce que nous avons décidé de consacrer à chaque poste.', lignes: parPoste((l) => l.enveloppe, (l) => l.enveloppe !== null), total: enveloppes },
      prevision: {
        titre: 'Prévision totale', total: prevision,
        phrase: 'Pour chaque poste, la meilleure information connue, comptée une seule fois : un engagement remplace l’estimation, une offre retenue dans le scénario remplace l’estimation. Les offres concurrentes ne comptent pas.',
        lignes: lignes.map((l) => ({ libelle: l.nom, montant: l.prevision, ficheId: l.poste?.id, note: LIBELLE_SOURCE[l.source] })),
      },
      engage: { titre: 'Montant engagé', phrase: 'Les contrats signés et les achats directs, hors cautions.', total: engage, lignes: toutesDepenses.map((d) => ({ libelle: d.data.libelle, montant: d.data.montant, ficheId: d.id })) },
      paye: {
        titre: 'Montant payé', total: paye, phrase: 'Les paiements réglés, moins les remboursements reçus. Les cautions sont suivies à part.',
        lignes: lignes.flatMap((l) => l.depenses).flatMap((d) => paiementsDe(e, d.id).filter((x) => x.data.paye_le).map((x) => ({
          libelle: `${d.data.libelle} · ${x.data.libelle ?? (x.data.sens === 'remboursement' ? 'remboursement' : 'paiement')}`, montant: x.data.sens === 'remboursement' ? -x.data.montant : x.data.montant, ficheId: d.id,
        }))),
      },
      solde: { titre: 'Solde engagé à régler', phrase: 'Ce qui reste dû sur les engagements : montant engagé moins paiements déjà faits.', total: solde, lignes: toutesDepenses.map((d) => ({ libelle: d.data.libelle, montant: Math.max(0, d.data.montant - payeSur(e, d.id).net), ficheId: d.id })).filter((l) => l.montant > 0) },
      marge: {
        titre: 'Marge estimée', total: marge, phrase: plafond === null ? 'Indiquez un plafond pour connaître la marge.' : 'Le plafond, moins la réserve pour imprévus, moins la prévision totale.',
        lignes: [{ libelle: 'Plafond', montant: plafond }, { libelle: 'Réserve pour imprévus', montant: -reserve }, { libelle: 'Prévision totale', montant: -prevision, note: sansChiffre.length ? `${pluriel(sansChiffre.length, 'poste')} sans chiffre : la marge réelle sera plus faible` : undefined }],
      },
    },
  };
}
export const LIBELLE_SOURCE: Record<SourcePrevision, string> = {
  engagement: 'Engagé', offre: 'Offre du scénario', hypothese: 'Hypothèse', estimation: 'Estimation', inconnu: 'Pas encore chiffré',
};

export type Echeance = { paiement: Fiche<'paiement'>; depense: Fiche<'depense'>; retard: boolean; jours: number | null };
export function echeances(e: Etat, ref = aujourdhui()): Echeance[] {
  return toutes(e, 'paiement').flatMap((p) => {
    const d = fiche(e, 'depense', p.data.depense_id);
    if (!d || d.data.statut === 'annulee' || p.data.paye_le || p.data.sens === 'remboursement') return [];
    const jours = p.data.prevu_le ? joursEntre(ref, p.data.prevu_le) : null;
    return [{ paiement: p, depense: d, jours, retard: jours !== null && jours < 0 }];
  }).sort((a, b) => (a.paiement.data.prevu_le ?? '9').localeCompare(b.paiement.data.prevu_le ?? '9'));
}
/** Soldes engagés pour lesquels aucun paiement n'est prévu. */
export function aPlanifier(e: Etat): { depense: Fiche<'depense'>; montant: number }[] {
  return toutes(e, 'depense').filter((d) => d.data.statut !== 'annulee').flatMap((d) => {
    const prevu = paiementsDe(e, d.id).reduce((s, p) => s + (p.data.sens === 'remboursement' ? (p.data.paye_le ? -p.data.montant : 0) : p.data.montant), 0);
    return d.data.montant - prevu > 0 ? [{ depense: d, montant: d.data.montant - prevu }] : [];
  });
}
export function sortiesParMois(e: Etat, ref = aujourdhui()) {
  const m = new Map<string, { total: number; lignes: Echeance[] }>();
  for (const x of echeances(e, ref)) {
    const k = x.retard ? 'retard' : (x.paiement.data.prevu_le?.slice(0, 7) ?? 'sans_date');
    const g = m.get(k) ?? { total: 0, lignes: [] };
    g.total += x.paiement.data.montant; g.lignes.push(x); m.set(k, g);
  }
  return [...m].map(([cle, v]) => ({ cle, ...v })).sort((a, b) => ordreMois(a.cle).localeCompare(ordreMois(b.cle)));
}
const ordreMois = (k: string) => (k === 'retard' ? '0' : k === 'sans_date' ? '9999' : k);

// ───────────── Répartition proposée ─────────────

export const POSTES_DEPART: { nom: string; categorie?: string; part: number }[] = [
  { nom: 'Lieu', categorie: 'Lieu', part: 22 },
  { nom: 'Repas et boissons', categorie: 'Traiteur', part: 36 },
  { nom: 'Photo et vidéo', categorie: 'Photographe', part: 9 },
  { nom: 'Musique', categorie: 'DJ', part: 6 },
  { nom: 'Fleurs et décoration', categorie: 'Fleuriste', part: 8 },
  { nom: 'Tenues et alliances', categorie: 'Tenue', part: 10 },
  { nom: 'Papeterie', categorie: 'Papeterie', part: 2 },
  { nom: 'Transport et hébergement', categorie: 'Hébergement', part: 4 },
  { nom: 'Le reste', part: 3 },
];
export const HYPOTHESE_REPARTITION = 'Répartition indicative de départ, à ajuster selon vos priorités : elle ne vient pas de prix obtenus. Les postes cités dans vos priorités reçoivent un peu plus, les autres un peu moins.';
/** Répartit plafond − réserve, en favorisant les priorités. Arrondi à la dizaine d'euros, total exact. */
export function proposerEnveloppes(plafond: number, reserve: number, priorites: string[], postes = POSTES_DEPART): { nom: string; categorie?: string; enveloppe: number }[] {
  const mots = priorites.map((x) => x.toLowerCase());
  const poids = postes.map((x) => ({ ...x, poids: x.part * (mots.some((m) => m.includes(x.nom.toLowerCase()) || x.nom.toLowerCase().includes(m) || (x.categorie && m.includes(x.categorie.toLowerCase()))) ? 1.25 : 1) }));
  const total = poids.reduce((s, x) => s + x.poids, 0);
  const dispo = Math.max(0, plafond - reserve);
  const r = poids.map((x) => ({ nom: x.nom, categorie: x.categorie, enveloppe: Math.round((dispo * x.poids) / total / 1000) * 1000 }));
  const dernier = r.at(-1);
  if (dernier) dernier.enveloppe += dispo - r.reduce((s, x) => s + x.enveloppe, 0);
  return r;
}

// ───────────── Scénarios ─────────────

export type EcartScenario = {
  avant: Budget; apres: Budget; difference: number;
  postes: { nom: string; avant: number | null; apres: number | null; difference: number | null; notes: string[] }[];
  effectifs: { moment: string; avant: Effectif; apres: Effectif }[];
  inconnus: string[]; explications: string[];
};
export function comparerScenarios(e: Etat, a: Scenario | null, b: Scenario | null): EcartScenario {
  const avant = calculerBudget(e, a); const apres = calculerBudget(e, b);
  const postes = apres.postes.map((x) => {
    const y = avant.postes.find((z) => z.poste?.id === x.poste?.id);
    return { nom: x.nom, avant: y?.prevision ?? null, apres: x.prevision, difference: x.prevision === null || y?.prevision == null ? null : x.prevision - y.prevision, notes: x.notes };
  });
  const effectifs = moments(e).map((m) => ({ moment: m.data.nom, avant: effectifDans(e, a, m.id), apres: effectifDans(e, b, m.id) }))
    .filter((x) => x.avant.adultes !== x.apres.adultes || x.avant.enfants !== x.apres.enfants);
  return {
    avant, apres, difference: apres.prevision - avant.prevision, postes, effectifs, inconnus: apres.inconnus.concat(apres.sansChiffre.map((x) => `${x} · pas encore chiffré`)),
    explications: expliquerMinimums(e, a, b),
  };
}
const offresActives = (e: Etat, s: Scenario | null): Fiche<'devis'>[] => {
  const ids = new Set([...Object.values(s?.data.devis_retenus ?? {}), ...toutes(e, 'depense').filter((d) => d.data.statut !== 'annulee').map((d) => d.data.devis_id)].filter(Boolean) as string[]);
  return [...ids].map((id) => fiche(e, 'devis', id)).filter((d): d is Fiche<'devis'> => !!d);
};
function expliquerMinimums(e: Etat, a: Scenario | null, b: Scenario | null): string[] {
  return offresActives(e, b).flatMap((d) => {
    const avant = coutDevis(e, d, (m) => effectifDans(e, a, m), a?.data.tarifs?.[d.id]);
    const apres = coutDevis(e, d, (m) => effectifDans(e, b, m), b?.data.tarifs?.[d.id]);
    return apres.minimums.flatMap((m, i) => {
      const avantM = avant.minimums[i];
      if (!m.surcout || !avantM || m.reels >= avantM.reels) return [];
      const nom = fiche(e, 'prestataire', d.data.prestataire_id)?.data.nom ?? d.data.libelle ?? 'Ce prestataire';
      const eco = (avant.total ?? 0) - (apres.total ?? 0);
      return [eco <= 0
        ? `${nom} facture au moins ${m.minimum} couverts (${m.moment}). Vous êtes déjà à ce minimum ou en dessous : réduire l’effectif ne change rien à la facture.`
        : `${nom} facture au moins ${m.minimum} couverts (${m.moment}). Avec ${m.reels}, ${m.factures - m.reels} couverts sont payés sans convive : l’économie réelle est de ${euros(eco)}, pas de ${euros(eco + m.surcout - avantM.surcout)}.`];
    });
  });
}
/** « Que gagnerait-on si douze adultes venaient seulement au vin d'honneur ? » */
export function simulerRetrait(e: Etat, base: Scenario | null, momentId: string, retrait: Effectif): EcartScenario {
  const eff = effectifDans(e, base, momentId);
  const s: Scenario = {
    ...(base ?? { id: 'simulation', type: 'scenario', version: 0, cree_par: null, cree_le: '', modifie_par: null, modifie_le: '', supprime_le: null }),
    data: {
      ...(base?.data ?? {}), nom: 'Simulation',
      effectifs: { ...(base?.data.effectifs ?? {}), [momentId]: { adultes: Math.max(0, eff.adultes - retrait.adultes), enfants: Math.max(0, eff.enfants - retrait.enfants) } },
    },
  } as Scenario;
  return comparerScenarios(e, base, s);
}

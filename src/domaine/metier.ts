/** Gestes qui touchent plusieurs fiches à la fois. Chacun renvoie des opérations appliquées en un seul lot. */
import { nomCategorie, RATTACHEMENTS } from './categories.ts';
import { ajouterJours, aujourdhui } from './format.ts';
import { HYPOTHESE_REPARTITION, montantDevis, paiementsDe, payeSur, proposerEnveloppes } from './budget.ts';
import { apercuDeplacement } from './taches.ts';
import { fiche, projet, toutes, type Etat, type Fiche, type Operation } from './types.ts';
import { nettoyer } from './validation.ts';
import type { Donnees, TypeFiche } from './schema.ts';

export const uid = (): string => crypto.randomUUID();
const ranger = (type: string | undefined, champs: Record<string, unknown>) => ((type === 'prestataire' || type === 'poste') && typeof champs.categorie === 'string' && champs.categorie.trim() ? { ...champs, categorie: nomCategorie(champs.categorie) } : champs);
export const creer = <T extends TypeFiche>(type: T, champs: Donnees<T>, id = uid()): Operation => ({ action: 'creer', type, id, champs: ranger(type, nettoyer(champs as Record<string, unknown>)) });
export const modifier = (f: { id: string; data: object }, champs: Record<string, unknown>): Operation => ({
  action: 'modifier', id: f.id, champs: ranger((f as { type?: string }).type, champs),
  avant: Object.fromEntries(Object.keys(champs).map((k) => { const [r, s] = k.split('.'); const v = (f.data as Record<string, any>)[r]; return [k, (s ? v?.[s] : v) ?? null]; })),
});
export const supprimer = (f: { id: string; version: number }): Operation => ({ action: 'supprimer', id: f.id, base: f.version });

/** Les fiches créées à la naissance du carnet. */
export function demarrage(): Operation[] {
  const m = (nom: string, genre: Donnees<'moment'>['genre'], repas: Donnees<'moment'>['repas'], ordre: number) => creer('moment', { nom, genre, repas, ordre });
  return [
    creer('projet', { ceremonies: ['civile'], secteur: 'Yvelines' }),
    m('Mairie', 'mairie', 'aucun', 1), m('Cérémonie', 'ceremonie', 'aucun', 2), m('Vin d’honneur', 'cocktail', 'cocktail', 3), m('Dîner', 'diner', 'assis', 4), m('Soirée', 'soiree', 'aucun', 5), m('Brunch', 'brunch', 'buffet', 6),
    ...PLANCHES_DEPART.map((p, i) => creer('planche', { ...p, ordre: i + 1, statut: 'exploration' })),
  ];
}
/** Trois pistes contrastées, entièrement remplaçables. */
export const PLANCHES_DEPART: (Donnees<'planche'> & { modele: string })[] = [
  { modele: 'demeure', nom: 'Dîner aux chandelles', ambiance: 'Une demeure ancienne à la nuit tombée, longues tables, voix basses, cire et bois patiné.', palette: ['#2E2A26', '#6E1F2A', '#B98A4B', '#DDD0BC', '#F6F1E7'], typo: 'romain', motif: 'filet', matieres: 'Lin lourd, velours, laiton patiné', fleurs: 'Dahlias, hellébores, feuillage sombre', lumiere: 'Chandeliers, rien d’électrique à table', tables: 'Une seule grande tablée' },
  { modele: 'jardin', nom: 'Fête de jardin', ambiance: 'Un après-midi qui déborde sur la nuit, couleurs franches, enfants pieds nus, assiettes dépareillées.', palette: ['#E2502E', '#F2B632', '#E88BA5', '#2F7A5B', '#FFF6E4'], typo: 'affiche', motif: 'confetti', matieres: 'Coton rayé, papier découpé, terre cuite', fleurs: 'Cosmos, capucines, zinnias en vrac', lumiere: 'Guirlandes et lampions', tables: 'Tables rondes, nappes toutes différentes' },
  { modele: 'epure', nom: 'Réception épurée', ambiance: 'Peu de choses, très bien choisies. Du blanc, de la pierre, une branche.', palette: ['#17191C', '#7B8288', '#C9CDC9', '#EFEFEA', '#9FB3A5'], typo: 'moderne', motif: 'aucun', matieres: 'Béton ciré, verre, coton blanc', fleurs: 'Une branche par table', lumiere: 'Rasante, chaude, indirecte', tables: 'Lignes droites, vaisselle blanche' },
];

/** Proposée dans « Notre style », jamais ajoutée d'office. */
export const PLANCHE_NOEL: Donnees<'planche'> & { modele: string } = { modele: 'noel-princier', nom: 'Noël princier', ambiance: 'Un soir d’hiver dans une demeure de conte : velours sapin, or patiné, rubans bordeaux, et des bougies partout.', palette: ['#0F3328', '#84142A', '#B98B3B', '#E6C886', '#FAFAF5'], typo: 'royale', motif: 'sapin', matieres: 'Velours, laiton doré, porcelaine blanche', fleurs: 'Branches de sapin, houx, roses rouge sombre, hellébores', lumiere: 'Bougies à toutes les hauteurs, lustres tamisés', tenues: 'Longue traîne, cape, velours et bijoux anciens', papeterie: 'Monogramme doré, cachet de cire bordeaux', tables: 'Longues tables, chemin de sapin et de baies, verres filetés d’or' };

export function repartirBudget(e: Etat, plafond: number, reserve: number, priorites: string[]): Operation[] {
  const p = projet(e); const ops: Operation[] = p ? [modifier(p, { plafond, reserve, hypotheses: HYPOTHESE_REPARTITION })] : [];
  const existants = toutes(e, 'poste');
  proposerEnveloppes(plafond, reserve, priorites).forEach((x, i) => {
    const deja = existants.find((y) => y.data.nom === x.nom);
    ops.push(deja ? modifier(deja, { enveloppe: x.enveloppe }) : creer('poste', { nom: x.nom, categorie: x.categorie, enveloppe: x.enveloppe, ordre: i + 1 }));
  });
  return ops;
}
export const posteDe = (e: Etat, categorie: string | undefined) => { const l = toutes(e, 'poste'); const c = categorie && nomCategorie(categorie); return c ? l.find((p) => p.data.categorie === c) ?? l.find((p) => p.data.categorie === RATTACHEMENTS[c]) : undefined; };

/** Signer un devis : il devient un engagement, compté une seule fois. */
export function signerDevis(e: Etat, d: Fiche<'devis'>, o: { montant?: number; echeanceAcompte?: string; echeanceSolde?: string; posteId?: string } = {}): Operation[] {
  const v = fiche(e, 'prestataire', d.data.prestataire_id);
  const montant = o.montant ?? montantDevis(e, d) ?? 0;
  const depenseId = uid();
  const posteId = o.posteId ?? d.data.poste_id ?? posteDe(e, v?.data.categorie)?.id;
  const ops: Operation[] = [
    modifier(d, { statut: 'signe' }),
    creer('depense', { libelle: [v?.data.nom, d.data.libelle].filter(Boolean).join(' · ') || 'Contrat', montant, nature: 'engagement', statut: 'engagee', poste_id: posteId, prestataire_id: d.data.prestataire_id, devis_id: d.id, date: aujourdhui() }, depenseId),
  ];
  if (v) ops.push(modifier(v, { statut: 'retenu' }));
  const acompte = Math.min(d.data.acompte ?? 0, montant);
  if (acompte) ops.push(creer('paiement', { depense_id: depenseId, libelle: 'Acompte', montant: acompte, sens: 'sortie', prevu_le: o.echeanceAcompte }));
  if (montant - acompte > 0) ops.push(creer('paiement', { depense_id: depenseId, libelle: acompte ? 'Solde' : 'Paiement', montant: montant - acompte, sens: 'sortie', prevu_le: o.echeanceSolde }));
  if (d.data.caution) ops.push(creer('depense', { libelle: `Caution · ${v?.data.nom ?? ''}`, montant: d.data.caution, nature: 'caution', statut: 'engagee', poste_id: posteId, prestataire_id: d.data.prestataire_id }));
  return ops;
}
/** Annuler un engagement en gardant la trace des versements, et des frais s'il y en a. */
export function annulerDepense(e: Etat, d: Fiche<'depense'>, frais: number, rembourseLe?: string): Operation[] {
  const { net } = payeSur(e, d.id);
  const ops: Operation[] = [modifier(d, { statut: 'annulee' })];
  for (const p of paiementsDe(e, d.id)) if (!p.data.paye_le) ops.push(supprimer(p));
  const rendu = Math.max(0, net - frais);
  if (rendu) ops.push(creer('paiement', { depense_id: d.id, libelle: 'Remboursement', montant: rendu, sens: 'remboursement', ...(rembourseLe ? { paye_le: rembourseLe } : {}) }));
  if (frais > net) ops.push(creer('depense', { libelle: `Frais d’annulation · ${d.data.libelle}`, montant: frais - net, nature: 'frais_annulation', statut: 'engagee', poste_id: d.data.poste_id, prestataire_id: d.data.prestataire_id, date: aujourdhui() }));
  const dv = fiche(e, 'devis', d.data.devis_id);
  if (dv?.data.statut === 'signe') ops.push(modifier(dv, { statut: 'refuse' }));
  return ops;
}
export function nouvelleVersion(e: Etat, d: Fiche<'devis'>, champs: Partial<Donnees<'devis'>>): Operation[] {
  const { sources: _s, incertitudes: _i, documents: _d, ...reste } = d.data;
  const versions = toutes(e, 'devis').filter((x) => x.data.prestataire_id === d.data.prestataire_id).map((x) => x.data.version ?? 1);
  return [creer('devis', { ...reste, ...champs, prestataire_id: d.data.prestataire_id, statut: 'candidat', version: Math.max(...versions) + 1, remplace_id: d.id }), modifier(d, { statut: 'remplace' })];
}
export const dupliquerScenario = (s: Fiche<'scenario'> | null, nom: string, id = uid()): Operation => creer('scenario', { ...(s?.data ?? {}), nom, initial: undefined }, id);
export const inspirationVersTache = (i: Fiche<'inspiration'>, o: { titre: string; quantite?: number; cout?: number; assignee?: 'Rebecca' | 'Laurent' | 'Ensemble'; prestataire_id?: string }): Operation =>
  creer('tache', { titre: o.titre, quantite: o.quantite, cout: o.cout, assignee: o.assignee, prestataire_id: o.prestataire_id, inspiration_id: i.id, statut: 'a_faire', phase: 'dessiner' });

/** Fixer ou changer la date : ne déplace que les tâches relatives cochées, et les moments qui suivaient l'ancienne date. */
export function changerDate(e: Etat, date: string, tachesAcceptees: Set<string>): Operation[] {
  const p = projet(e); if (!p) return [];
  const ops: Operation[] = [modifier(p, { date })];
  for (const x of apercuDeplacement(e, date).bougent) if (tachesAcceptees.has(x.tache.id)) ops.push(modifier(x.tache, { echeance: x.apres }));
  for (const m of toutes(e, 'moment')) {
    const cible = m.data.genre === 'brunch' ? ajouterJours(date, 1) : date;
    const suivait = !m.data.date || m.data.date === p.data.date || (m.data.genre === 'brunch' && p.data.date && m.data.date === ajouterJours(p.data.date, 1));
    if (suivait && m.data.date !== cible) ops.push(modifier(m, { date: cible }));
  }
  return ops;
}
/** Supprimer une fiche et ce qui n'a pas de sens sans elle. */
export function supprimerAvecSuite(e: Etat, f: { id: string; type: string; version: number }): Operation[] {
  const enfants: Partial<Record<string, [TypeFiche, string][]>> = { depense: [['paiement', 'depense_id']], prestataire: [['question', 'prestataire_id'], ['echange', 'prestataire_id'], ['devis', 'prestataire_id']], invite: [['sante', 'invite_id']], foyer: [['invite', 'foyer_id']], planche: [['inspiration', 'planche_id']] };
  const suite = (enfants[f.type] ?? []).flatMap(([type, champ]) => toutes(e, type).filter((x) => (x.data as Record<string, unknown>)[champ] === f.id));
  return [...suite.flatMap((x) => supprimerAvecSuite(e, x)), supprimer(f)];
}

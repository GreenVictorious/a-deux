import { calculerBudget, coutDevis, echeances, effectifDans, scenarioActif } from './budget.ts';
import { ajouterJours, aujourdhui, dateRelative, euros, instantCourt, joursEntre, pluriel } from './format.ts';
import { alertesPlacement, compterMoment, momentDuGenre, moments } from './invites.ts';
import { attendentMonAvis, etatChoix, lienFiche, nomFiche, offreCourante } from './decisions.ts';
import { bloquantes, estOuverte } from './taches.ts';
import { fiche, profilDe, projet, toutes, type EntreeJournal, type Etat } from './types.ts';
import { definition } from './schema.ts';

export type Alerte = { id: string; gravite: 2 | 1 | 0; titre: string; detail: string; action: { libelle: string; lien: string }; date?: string };

/** Ce qui risque de coûter cher ou de bloquer. Chaque alerte mène à l'endroit où la régler. */
export function alertes(e: Etat, ref = aujourdhui()): Alerte[] {
  const l: Alerte[] = [];
  const p = projet(e)?.data;
  const b = calculerBudget(e);
  const proche = (d: string | undefined, n: number) => !!d && d <= ajouterJours(ref, n);

  for (const x of echeances(e, ref)) {
    const d = x.paiement.data.prevu_le;
    if (x.retard) l.push({ id: x.paiement.id, gravite: 2, titre: `Paiement en retard : ${x.depense.data.libelle}`, detail: `${euros(x.paiement.data.montant)}, attendu ${dateRelative(d!, ref)}`, action: { libelle: 'Voir le paiement', lien: `#/budget/depense/${x.depense.id}` }, date: d });
    else if (proche(d, 14)) l.push({ id: x.paiement.id, gravite: 1, titre: `À régler bientôt : ${x.depense.data.libelle}`, detail: `${euros(x.paiement.data.montant)} ${dateRelative(d!, ref)}`, action: { libelle: 'Voir le paiement', lien: `#/budget/depense/${x.depense.id}` }, date: d });
  }
  for (const v of toutes(e, 'prestataire')) {
    if (v.data.statut === 'ecarte') continue;
    const lien = `#/prestataires/${v.id}`;
    if (v.data.option_expire_le && v.data.statut !== 'retenu' && proche(v.data.option_expire_le, 14)) {
      const passe = v.data.option_expire_le < ref;
      l.push({ id: `${v.id}-option`, gravite: 2, titre: passe ? `L’option chez ${v.data.nom} a expiré` : `L’option chez ${v.data.nom} expire`, detail: dateRelative(v.data.option_expire_le, ref), action: { libelle: 'Décider', lien }, date: v.data.option_expire_le });
    }
    if (v.data.relance_le && v.data.statut !== 'retenu' && proche(v.data.relance_le, 0)) l.push({ id: `${v.id}-relance`, gravite: 1, titre: `Relancer ${v.data.nom}`, detail: `prévu ${dateRelative(v.data.relance_le, ref)}`, action: { libelle: 'Préparer la relance', lien: `${lien}/courriel` }, date: v.data.relance_le });
    if (v.data.statut === 'retenu') {
      if (v.data.disponibilite !== 'confirmee') l.push({ id: `${v.id}-dispo`, gravite: 2, titre: `Disponibilité à confirmer : ${v.data.nom}`, detail: 'Réservé dans le carnet, sans confirmation datée', action: { libelle: 'Compléter', lien } });
      const cocktail = momentDuGenre(e, 'cocktail'); const diner = momentDuGenre(e, 'diner');
      const assis = diner ? effectifDans(e, scenarioActif(e), diner.id) : null;
      const debout = cocktail ? effectifDans(e, scenarioActif(e), cocktail.id) : null;
      if (v.data.capacite_assise && assis && assis.adultes + assis.enfants > v.data.capacite_assise) l.push({ id: `${v.id}-assis`, gravite: 2, titre: `${v.data.nom} : trop de monde assis`, detail: `${assis.adultes + assis.enfants} personnes prévues au dîner pour ${v.data.capacite_assise} places`, action: { libelle: 'Voir le lieu', lien } });
      if (v.data.capacite_debout && debout && debout.adultes + debout.enfants > v.data.capacite_debout) l.push({ id: `${v.id}-debout`, gravite: 2, titre: `${v.data.nom} : trop de monde debout`, detail: `${debout.adultes + debout.enfants} personnes prévues pour ${v.data.capacite_debout}`, action: { libelle: 'Voir le lieu', lien } });
    }
    const o = offreCourante(e, v.id);
    if (o && o.data.statut !== 'signe' && o.data.valable_jusqu && proche(o.data.valable_jusqu, 10)) l.push({ id: `${o.id}-validite`, gravite: 1, titre: `Le devis de ${v.data.nom} ${o.data.valable_jusqu < ref ? 'n’est plus valable' : 'expire'}`, detail: dateRelative(o.data.valable_jusqu, ref), action: { libelle: 'Voir le devis', lien }, date: o.data.valable_jusqu });
    if (o?.data.statut === 'signe') {
      const c = coutDevis(e, o, (m) => effectifDans(e, scenarioActif(e), m));
      for (const m of c.minimums) if (m.surcout) l.push({ id: `${o.id}-min`, gravite: 1, titre: `Minimum facturé chez ${v.data.nom}`, detail: `${m.reels} convives prévus, ${m.minimum} facturés : ${euros(m.surcout)} payés sans convive`, action: { libelle: 'Tester un scénario', lien: '#/budget/scenarios' } });
    }
  }
  if (b.marge !== null && b.marge < 0) l.push({ id: 'plafond', gravite: 2, titre: 'La prévision dépasse le plafond', detail: `${euros(-b.marge)} de trop, réserve comprise`, action: { libelle: 'Revoir le budget', lien: '#/budget' } });
  for (const x of b.postes) if (x.poste && x.enveloppe !== null && x.prevision !== null && x.prevision > x.enveloppe) l.push({ id: `${x.poste.id}-env`, gravite: b.marge !== null && b.marge < 0 ? 1 : 0, titre: `${x.nom} dépasse son enveloppe`, detail: `${euros(x.prevision - x.enveloppe)} de plus que prévu`, action: { libelle: 'Voir le poste', lien: '#/budget' } });
  for (const x of attendentMonAvis(e)) if (x.choix.statut === 'a_revoir') l.push({ id: `${x.f.id}-revoir`, gravite: 1, titre: `Accord à revoir : ${nomFiche(e, x.f)}`, detail: x.choix.avis.flatMap((a) => a.perime)[0] ?? x.raison, action: { libelle: 'Relire', lien: lienFiche(x.f) } });
  for (const t of toutes(e, 'tache')) {
    if (!estOuverte(t) || !t.data.echeance || t.data.echeance >= ref) continue;
    const bloque = toutes(e, 'tache').filter((x) => estOuverte(x) && x.data.depend_de?.includes(t.id)).length;
    l.push({ id: t.id, gravite: bloque ? 1 : 0, titre: t.data.titre, detail: `à faire depuis ${dateRelative(t.data.echeance, ref).replace('il y a ', '')}${bloque ? `, bloque ${pluriel(bloque, 'autre tâche', 'autres tâches')}` : ''}`, action: { libelle: 'Ouvrir la tâche', lien: `#/taches/${t.id}` }, date: t.data.echeance });
  }
  if (p?.date) {
    const reste = joursEntre(ref, p.date);
    if (reste >= 0 && reste <= 50) for (const m of moments(e)) {
      const c = compterMoment(e, m.id);
      if (c.en_attente + c.a_inviter) { l.push({ id: `${m.id}-reponses`, gravite: reste <= 21 ? 2 : 1, titre: `${pluriel(c.en_attente + c.a_inviter, 'réponse')} à obtenir`, detail: `${m.data.nom}, à ${reste} jours de la fête`, action: { libelle: 'Relancer', lien: '#/invites' } }); break; }
    }
    if (reste >= 0 && reste <= 30) for (const m of moments(e).filter((x) => x.data.repas === 'assis')) for (const a of alertesPlacement(e, m.id).filter((x) => x.genre !== 'homonyme')) l.push({ id: `${m.id}-${a.genre}-${a.tableId ?? ''}`, gravite: 1, titre: a.message, detail: m.data.nom, action: { libelle: 'Voir le plan de table', lien: a.genre === 'sans_menu' ? '#/invites/repas' : '#/invites/tables' } });
  }
  return l.sort((a, b) => b.gravite - a.gravite || (a.date ?? '9').localeCompare(b.date ?? '9'));
}

// ───────────── Ce qui a changé ─────────────

export type Changement = { id: string; lot: string; qui: string; phrase: string; quand: string; lien: string; assistant: boolean; annule: boolean };
const VERBES = { creer: 'a ajouté', modifier: 'a modifié', supprimer: 'a retiré', restaurer: 'a remis' } as const;
/** Le journal, regroupé par geste et raconté en une phrase. */
export function raconter(e: Etat, entrees: EntreeJournal[]): Changement[] {
  const lots = new Map<string, EntreeJournal[]>();
  for (const j of entrees) lots.set(j.lot, [...(lots.get(j.lot) ?? []), j]);
  const annules = new Set(e.journal.map((j) => j.annule_lot).filter(Boolean));
  return [...lots.values()].map((g) => {
    const j = g.find((x) => x.type !== 'document') ?? g[0];
    const f = e.fiches.get(j.fiche_id);
    const nom = f ? nomFiche(e, f) : String(j.changements[definition(j.type)?.titre ?? 'nom']?.apres ?? definition(j.type)?.l ?? '');
    const d = definition(j.type);
    const champs = Object.keys(j.changements).map((k) => k === 'assignee' ? 'responsable' : d?.champs[k.split('.')[0]]?.l.toLowerCase()).filter((x, i, t) => x && t.indexOf(x) === i);
    const profil = profilDe(e, j.auteur) ?? 'Quelqu’un';
    const assistant = j.canal === 'assistant';
    const detail = j.annule_lot ? 'a annulé un changement sur' : j.action === 'modifier' && champs.length ? VERBES.modifier : VERBES[j.action];
    return {
      id: String(j.id), lot: j.lot, qui: assistant ? `${j.client ?? 'L’assistant'}, pour ${profil},` : profil, assistant, annule: annules.has(j.lot),
      phrase: `${detail} « ${nom} »${g.length > 1 ? ` et ${pluriel(g.length - 1, 'autre élément', 'autres éléments')}` : j.action === 'modifier' && !j.annule_lot && champs.length ? ` : ${champs.slice(0, 3).join(', ')}${champs.length > 3 ? '…' : ''}` : ''}`,
      quand: instantCourt(j.le), lien: f && !f.supprime_le ? lienFiche(f) : '#/historique',
    };
  }).reverse();
}
export const nouveautes = (e: Etat): EntreeJournal[] => {
  const vu = e.membres.find((m) => m.user_id === e.moi)?.vu_seq ?? 0;
  return e.journal.filter((j) => j.seq > vu && (j.auteur !== e.moi || j.canal === 'assistant'));
};
/** Ce que l'autre, ou un assistant, vient de faire depuis ce repère, dit en une phrase. Rien si la personne est assise ici : elle l'a vu se faire. */
export function arrivees(e: Etat, depuis: number, duo?: string | null): { texte: string; lien: string } | null {
  const l = raconter(e, e.journal.filter((j) => j.seq > depuis && (j.canal === 'assistant' || (j.auteur !== e.moi && j.auteur !== duo)))).filter((c) => !c.annule); if (!l.length) return null;
  return l.length === 1 ? { texte: `${l[0].qui} ${l[0].phrase}`, lien: l[0].lien } : { texte: `${l[0].qui} ${l[0].phrase}, et ${pluriel(l.length - 1, 'autre changement', 'autres changements')}`, lien: '#/' };
}

// ───────────── Point de la semaine ─────────────

export type Decision = { titre: string; detail: string; lien: string };
export type Point = { changements: { theme: string; nombre: number; phrases: Changement[] }[]; risques: Alerte[]; decisions: Decision[] };
const THEMES: Record<string, string> = {
  prestataire: 'Prestataires', devis: 'Prestataires', question: 'Prestataires', echange: 'Prestataires', depense: 'Budget', paiement: 'Budget', poste: 'Budget', scenario: 'Budget', contribution: 'Budget',
  invite: 'Invités', foyer: 'Invités', sante: 'Invités', table: 'Invités', menu: 'Repas', repas_equipe: 'Repas', tache: 'Tâches', rendezvous: 'Tâches', planche: 'Style', inspiration: 'Style', decision: 'Décisions', deroule: 'Jour J',
};
/** Entièrement calculé à partir du carnet, sans aucun service d'intelligence artificielle. */
export function pointHebdo(e: Etat, ref = aujourdhui()): Point {
  const debut = ajouterJours(ref, -7);
  const parTheme = new Map<string, EntreeJournal[]>();
  for (const j of e.journal) if (j.le.slice(0, 10) >= debut && j.type !== 'document') { const t = THEMES[j.type] ?? 'Le reste'; parTheme.set(t, [...(parTheme.get(t) ?? []), j]); }
  const changements = [...parTheme].map(([theme, g]) => { const phrases = raconter(e, g); return { theme, nombre: phrases.length, phrases: phrases.slice(0, 4) }; }).sort((a, b) => b.nombre - a.nombre);
  const toutesAlertes = alertes(e, ref);
  return { changements, risques: toutesAlertes.filter((a) => a.gravite > 0).slice(0, 6), decisions: decisionsDeLaSemaine(e, toutesAlertes, ref) };
}
function decisionsDeLaSemaine(e: Etat, al: Alerte[], ref: string): Decision[] {
  const r: Decision[] = []; const p = projet(e)?.data;
  const dejaLieu = toutes(e, 'prestataire').some((v) => v.data.categorie === 'Lieu' && v.data.statut === 'retenu');
  for (const a of al) if (a.action.libelle === 'Décider') r.push({ titre: a.titre, detail: a.detail, lien: a.action.lien });
  for (const d of [...toutes(e, 'decision')].filter((x) => !x.data.close && !x.data.reserve).sort((a, b) => (a.data.echeance ?? '9').localeCompare(b.data.echeance ?? '9'))) {
    const c = etatChoix(e, d.id);
    if (c.statut !== 'accord') r.push({ titre: d.data.question, detail: d.data.echeance ? `à trancher ${dateRelative(d.data.echeance, ref)}` : c.statut === 'a_revoir' ? 'l’accord est à revoir' : c.attendMoi ? 'votre avis est attendu' : 'en discussion', lien: `#/decider/${d.id}` });
  }
  if (!p?.plafond) r.push({ titre: 'Quel plafond ne voulons-nous pas dépasser ?', detail: 'Il donne la mesure de tous les autres choix', lien: '#/budget' });
  if (!p?.date && !p?.periode && !p?.periode_debut) r.push({ titre: 'Quelle période viser ?', detail: 'Une saison suffit pour commencer', lien: '#/reglages' });
  if (!p?.effectif_max && !toutes(e, 'invite').length) r.push({ titre: 'Combien serons-nous, à peu près ?', detail: 'Une fourchette suffit pour comparer les lieux', lien: '#/reglages' });
  if (!dejaLieu) {
    const pistes = toutes(e, 'prestataire').filter((v) => v.data.categorie === 'Lieu' && v.data.statut !== 'ecarte');
    r.push(pistes.length >= 2 ? { titre: 'Quel lieu garder parmi nos pistes ?', detail: `${pluriel(pistes.length, 'piste')} à comparer`, lien: '#/prestataires?cat=Lieu' } : { titre: 'Quels lieux aller voir ?', detail: 'Deux ou trois visites aident à trancher', lien: '#/rechercher' });
  }
  if (!toutes(e, 'planche').some((x) => x.data.statut === 'retenue')) r.push({ titre: 'Quel style nous ressemble ?', detail: 'Chacun explore, puis on découvre ensemble', lien: '#/style' });
  if (!p?.date && dejaLieu) r.push({ titre: 'Quelle date exacte ?', detail: 'Elle déclenche le rétroplanning', lien: '#/reglages' });
  const bloque = toutes(e, 'tache').filter((t) => estOuverte(t) && !bloquantes(e, t).length && t.data.assignee === undefined).slice(0, 1);
  for (const t of bloque) r.push({ titre: `Qui s’occupe de « ${t.data.titre} » ?`, detail: 'Personne n’est encore désigné', lien: `#/taches/${t.id}` });
  return r.slice(0, 3);
}
export const prestataireDe = (e: Etat, id: string | undefined) => fiche(e, 'prestataire', id);

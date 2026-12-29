import { ajouterJours, aujourdhui, dateRelative, joursEntre } from './format.ts';
import { MODELES, type Modele } from './modeles-taches.ts';
import { fiche, monProfil, projet, toutes, type Etat, type Fiche, type Operation } from './types.ts';

export type Tache = Fiche<'tache'>;
export const PHASES = ['fondations', 'reserver', 'dessiner', 'inviter', 'affiner', 'derniere_ligne', 'apres'] as const;
export const estOuverte = (t: Tache) => t.data.statut !== 'faite' && t.data.statut !== 'sans_objet';
/** Les tâches dont celle-ci dépend et qui ne sont pas encore réglées. */
export const bloquantes = (e: Etat, t: Tache): Tache[] =>
  (t.data.depend_de ?? []).map((id) => fiche(e, 'tache', id)).filter((x): x is Tache => !!x && estOuverte(x));

const convient = (m: Modele, ceremonies: string[], prestations: string[] | undefined) =>
  (!m.ceremonie || ceremonies.includes(m.ceremonie)) && (!m.prestation || !prestations?.length || prestations.includes(m.prestation));

/** Inutile de proposer ce qui est déjà fait dans le carnet. */
const acquis = (e: Etat, m: Modele): boolean => {
  const p = projet(e)?.data; const retenu = (c?: string) => !!c && toutes(e, 'prestataire').some((v) => v.data.categorie === c && v.data.statut === 'retenu');
  if (m.cle === 'periode') return !!p?.date; if (m.cle === 'budget') return !!p?.plafond; if (m.cle === 'priorites') return Object.values(p?.priorites ?? {}).filter((x) => x?.length).length > 1;
  if (m.cle === 'effectif') return toutes(e, 'invite').length > 10; if (m.cle === 'style') return toutes(e, 'planche').some((x) => x.data.statut === 'retenue');
  return ['lieux', 'lieu', 'traiteur', 'photo', 'video', 'musique', 'musiciens'].includes(m.cle) && retenu(m.prestation);
};
/** Les tâches du modèle qui nous concernent et qui n'existent pas encore. */
export function proposerTaches(e: Etat, ref = aujourdhui()): { modele: Modele; echeance?: string; serre: boolean }[] {
  const p = projet(e)?.data;
  const deja = new Set([...e.fiches.values()].filter((f) => f.type === 'tache').map((f) => f.data.modele));
  return MODELES.filter((m) => convient(m, p?.ceremonies ?? ['civile'], p?.prestations) && !deja.has(m.cle) && !acquis(e, m)).map((m) => {
    if (!p?.date) return { modele: m, serre: false };
    const visee = ajouterJours(p.date, m.j);
    // Un repère déjà passé est ramené à la semaine prochaine plutôt qu'affiché en retard.
    const serre = m.j < 0 && visee < ajouterJours(ref, 7) && p.date > ref;
    return { modele: m, serre, echeance: serre ? minDate(ajouterJours(ref, 7), p.date) : visee };
  });
}
const minDate = (a: string, b: string) => (a < b ? a : b);

export function operationsTaches(e: Etat, choisies: ReturnType<typeof proposerTaches>, uid: () => string): Operation[] {
  const ids = new Map<string, string>();
  for (const f of e.fiches.values()) if (f.type === 'tache' && f.data.modele && !f.supprime_le) ids.set(f.data.modele as string, f.id);
  for (const { modele } of choisies) ids.set(modele.cle, uid());
  // Les dépendances doivent exister avant d'être citées.
  const ordre = [...choisies]; const poses = new Set([...ids.keys()].filter((k) => !choisies.some((c) => c.modele.cle === k)));
  const tri: typeof choisies = [];
  while (ordre.length) {
    const i = ordre.findIndex((c) => (c.modele.apres ?? []).every((a) => poses.has(a) || !ids.has(a)));
    const [c] = ordre.splice(Math.max(0, i), 1);
    poses.add(c.modele.cle); tri.push(c);
  }
  return tri.map(({ modele: m, echeance }) => {
    const deps = (m.apres ?? []).map((a) => ids.get(a)).filter((x): x is string => !!x);
    return {
      action: 'creer', type: 'tache', id: ids.get(m.cle)!,
      champs: { titre: m.titre, phase: m.phase, decalage: m.j, modele: m.cle, statut: 'a_faire', ...(echeance ? { echeance } : {}), ...(m.notes ? { notes: m.notes } : {}), ...(m.lien ? { source_url: m.lien } : {}), ...(deps.length ? { depend_de: deps } : {}) },
    };
  });
}

export type Deplacement = { tache: Tache; avant?: string; apres: string };
/** Aperçu d'un changement de date : seules les tâches relatives, ouvertes et non fixes bougent. */
export function apercuDeplacement(e: Etat, nouvelle: string): { bougent: Deplacement[]; fixes: { libelle: string; date: string; raison: string }[] } {
  const bougent: Deplacement[] = []; const fixes: { libelle: string; date: string; raison: string }[] = [];
  for (const t of toutes(e, 'tache')) {
    if (!estOuverte(t)) continue;
    if (t.data.decalage !== undefined && !t.data.fixe) {
      const apres = ajouterJours(nouvelle, t.data.decalage);
      if (apres !== t.data.echeance) bougent.push({ tache: t, avant: t.data.echeance, apres });
    } else if (t.data.echeance) fixes.push({ libelle: t.data.titre, date: t.data.echeance, raison: t.data.fixe ? 'Date fixe' : 'Date choisie à la main' });
  }
  for (const r of toutes(e, 'rendezvous')) fixes.push({ libelle: r.data.titre, date: r.data.le, raison: 'Rendez-vous' });
  for (const p of toutes(e, 'paiement')) if (p.data.prevu_le && !p.data.paye_le) fixes.push({ libelle: `${fiche(e, 'depense', p.data.depense_id)?.data.libelle ?? 'Paiement'}`, date: p.data.prevu_le, raison: 'Échéance contractuelle' });
  return { bougent: bougent.sort((a, b) => a.apres.localeCompare(b.apres)), fixes: fixes.sort((a, b) => a.date.localeCompare(b.date)) };
}

export type Action = { id: string; titre: string; detail: string; lien: string; date?: string; retard: boolean; tache?: Tache };
/** Les prochaines choses réellement faisables, les miennes et les nôtres d'abord. */
export function prochainesActions(e: Etat, n = 3, ref = aujourdhui()): Action[] {
  const moi = monProfil(e);
  const l = toutes(e, 'tache').filter((t) => estOuverte(t) && !bloquantes(e, t).length);
  const score = (t: Tache) => {
    const d = t.data.echeance ?? t.data.rappel_le;
    const j = d ? joursEntre(ref, d) : 400 + PHASES.indexOf(t.data.phase ?? 'apres') * 10;
    const aMoi = !t.data.assignee || t.data.assignee === 'Ensemble' || t.data.assignee === moi ? 0 : 60;
    return j + aMoi + (t.data.statut === 'en_cours' ? -5 : 0);
  };
  return l.sort((a, b) => score(a) - score(b) || a.data.titre.localeCompare(b.data.titre, 'fr')).slice(0, n).sort((a, b) => (a.data.echeance ?? '9').localeCompare(b.data.echeance ?? '9')).map((t) => {
    const d = t.data.echeance;
    return {
      id: t.id, titre: t.data.titre, lien: `#/taches/${t.id}`, date: d, retard: !!d && d < ref, tache: t,
      detail: [t.data.assignee, d ? (d < ref ? `à faire depuis ${dateRelative(d, ref).replace('il y a ', '')}` : dateRelative(d, ref)) : null, fiche(e, 'prestataire', t.data.prestataire_id)?.data.nom].filter(Boolean).join(' · '),
    };
  });
}

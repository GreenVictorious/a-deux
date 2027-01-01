/**
 * Démonstration isolée : un petit serveur dans la page, avec les mêmes règles que la base.
 * Rien ne sort de l'appareil et rien ne touche au vrai carnet. Tous les noms sont inventés.
 */
import { appliquerLot, ErreurLot, egal, lire, stable } from '../domaine/fusion.ts';
import { ajouterJours, aujourdhui } from '../domaine/format.ts';
import { creer, PLANCHES_DEPART, uid } from '../domaine/metier.ts';
import { proposerEnveloppes } from '../domaine/budget.ts';
import { proposerTaches, operationsTaches } from '../domaine/taches.ts';
import { etatVide, type Avis, type Devoilement, type EntreeJournal, type FicheBrute, type Lot, type Membre, type Operation, type Recu } from '../domaine/types.ts';
import type { Presence, Profil } from '../domaine/schema.ts';
import { ErreurServeur, type Sync, type Transport } from './transport.ts';

const CLE = 'a-deux-demonstration-v1';
const ID: Record<Profil, string> = { Rebecca: '00000000-0000-4000-8000-000000000001', Laurent: '00000000-0000-4000-8000-000000000002' };
const ESPACE = '00000000-0000-4000-8000-0000000000ee';
type Serveur = { seq: number; membres: Membre[]; fiches: Map<string, FicheBrute>; avis: Avis[]; devoilements: Devoilement[]; journal: EntreeJournal[]; operations: Record<string, { empreinte: string | null; recu: Recu }>; n: number; sauvegarde_le?: string };
let s: Serveur | null = null;
const fichiers = new Map<string, Blob>();
const ecoutes = new Set<() => void>();
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify({ ...s!, fiches: [...s!.fiches.values()] })); } catch { /* plein : la démonstration reste en mémoire */ } };
function serveur(): Serveur {
  if (s) return s;
  try { const x = JSON.parse(localStorage.getItem(CLE) ?? 'null'); if (x) { s = { ...x, fiches: new Map(x.fiches.map((f: FicheBrute) => [f.id, f])) }; return s!; } } catch { /* on repart de zéro */ }
  s = { seq: 1, membres: [{ user_id: ID.Rebecca, profil: 'Rebecca', encre: '#B3243F', vu_seq: 0 }, { user_id: ID.Laurent, profil: 'Laurent', encre: '#2B4A9B', vu_seq: 0 }], fiches: new Map(), avis: [], devoilements: [], journal: [], operations: {}, n: 0 };
  semer(s); garder(); return s;
}
export const recommencerDemo = () => { try { localStorage.removeItem(CLE); } catch { /* rien */ } s = null; fichiers.clear(); };

function journaliser(b: Serveur, avant: Map<string, FicheBrute>, ops: Operation[], lot: string, auteur: string, le: string, canal: string, client: string | null, annule: string | null) {
  for (const o of ops) {
    const f = b.fiches.get(o.id); if (!f) continue; const a = avant.get(o.id); f.seq = b.seq;
    const changements = o.action === 'creer' ? Object.fromEntries(Object.entries(f.data).map(([k, v]) => [k, { apres: v }])) : o.action === 'modifier' ? Object.fromEntries(Object.keys(o.champs).filter((k) => !egal(a ? lire(a.data, k) : undefined, lire(f.data, k))).map((k) => [k, { avant: a ? lire(a.data, k) : undefined, apres: lire(f.data, k) }])) : {};
    b.journal.push({ id: ++b.n, seq: b.seq, lot, fiche_id: f.id, type: f.type, action: o.action, changements, auteur, canal, client, le, annule_lot: annule, version_apres: f.version });
  }
}
function appliquer(b: Serveur, l: Lot, auteur: string, canal: string, o: { le?: string; client?: string | null; annule?: string | null } = {}): Recu {
  const empreinte = l.contrat ? stable(l.contrat) : null; const deja = b.operations[l.cle];
  if (deja) return deja.empreinte === empreinte ? { ...deja.recu, statut: 'deja_applique' } : { cle: l.cle, statut: 'cle_reutilisee', message: 'Cet identifiant a déjà servi pour une demande différente' };
  const le = o.le ?? new Date().toISOString();
  try {
    const avant = b.fiches; const r = appliquerLot(avant, l, { auteur, le });
    b.fiches = new Map([...r.fiches].map(([k, f]) => [k, avant.get(k) === f ? f : { ...f }])); b.seq++;
    const lot = uid(); journaliser(b, avant, l.operations, lot, auteur, le, canal, o.client ?? null, o.annule ?? null);
    const recu: Recu = { cle: l.cle, statut: 'applique', lot, seq: b.seq, fiches: r.changees.map((f) => b.fiches.get(f.id)!) };
    b.operations[l.cle] = { empreinte, recu: { ...recu, fiches: [] } }; return recu;
  } catch (x) {
    if (!(x instanceof ErreurLot)) throw x;
    return { cle: l.cle, statut: x.conflits.length ? 'conflit' : 'refuse', message: x.message, conflits: x.conflits };
  }
}
function annulerDemo(b: Serveur, lot: string, auteur: string): Recu {
  if (b.journal.some((j) => j.annule_lot === lot)) return { cle: lot, statut: 'deja_applique', message: 'Ce changement est déjà annulé' };
  const ops: Operation[] = [];
  for (const j of b.journal.filter((x) => x.lot === lot).reverse()) {
    const f = b.fiches.get(j.fiche_id)!;
    if (j.action === 'creer') { if (Object.entries(f.data).some(([k, v]) => !egal(v, j.changements[k]?.apres))) return { cle: lot, statut: 'conflit', message: 'Un changement plus récent serait écrasé' }; ops.push({ action: 'supprimer', id: f.id }); }
    else if (j.action === 'supprimer') ops.push({ action: 'restaurer', id: f.id });
    else if (j.action === 'restaurer') ops.push({ action: 'supprimer', id: f.id });
    else {
      if (Object.entries(j.changements).some(([k, c]) => !egal(lire(f.data, k), c.apres))) return { cle: lot, statut: 'conflit', message: 'Un changement plus récent serait écrasé' };
      ops.push({ action: 'modifier', id: f.id, base: f.version, champs: Object.fromEntries(Object.entries(j.changements).map(([k, c]) => [k, c.avant ?? null])) });
    }
  }
  return ops.length ? appliquer(b, { cle: uid(), operations: ops }, auteur, 'app', { annule: lot }) : { cle: lot, statut: 'refuse', message: 'Rien à annuler' };
}

export function transportDemo(profil: Profil): Transport {
  const moi = ID[profil]; const b = serveur();
  const devoile = (g: string | null) => !g || b.devoilements.filter((d) => d.groupe === g).length >= 2;
  const change = () => { garder(); setTimeout(() => ecoutes.forEach((f) => f()), 0); };
  const rpc = async (nom: string, a: Record<string, any>): Promise<unknown> => {
    await new Promise((r) => setTimeout(r, 60));
    if (nom === 'appliquer_lots') { const r = (a.p_lots as Lot[]).map((l) => appliquer(b, l, moi, a.p_canal ?? 'app')); change(); return r; }
    if (nom === 'annuler_lot') { const r = annulerDemo(b, a.p_lot, moi); change(); return r; }
    if (nom === 'verifier_operations') return (a.p_operations as { id: string }[]).map((o) => { const x = b.operations[`contrat:${o.id}`]; return { id: o.id, etat: !x ? 'nouvelle' : x.empreinte === stable(o) ? 'deja_executee' : 'modifiee' }; });
    if (nom === 'donner_avis' || nom === 'retirer_avis') {
      b.seq++; b.avis = b.avis.filter((x) => !(x.sujet_id === a.p_sujet && x.option === (a.p_option ?? '') && x.nature === a.p_nature && x.auteur === moi));
      if (nom === 'donner_avis') b.avis.push({ id: uid(), sujet_id: a.p_sujet, option: a.p_option ?? '', auteur: moi, nature: a.p_nature, valeur: a.p_valeur, commentaire: a.p_commentaire ?? null, groupe: a.p_groupe ?? null, fige: a.p_fige ?? null, modifie_le: new Date().toISOString(), supprime_le: null });
      change(); return null;
    }
    if (nom === 'devoiler') { b.seq++; if (!b.devoilements.some((d) => d.groupe === a.p_groupe && d.auteur === moi)) b.devoilements.push({ groupe: a.p_groupe, auteur: moi, le: new Date().toISOString() }); change(); return devoile(a.p_groupe); }
    if (nom === 'marquer_vu') { b.membres = b.membres.map((m) => (m.user_id === moi ? { ...m, vu_seq: Math.max(m.vu_seq, a.p_seq) } : m)); garder(); return null; }
    if (nom === 'choisir_encre') { b.seq++; b.membres = b.membres.map((m) => (m.user_id === moi ? { ...m, encre: a.p_encre } : m)); change(); return null; }
    if (nom === 'marquer_sauvegarde') { b.seq++; b.sauvegarde_le = new Date().toISOString(); change(); return null; }
    throw new ErreurServeur('Indisponible dans la démonstration');
  };
  return {
    genre: 'demo', moi, email: '',
    async synchroniser(): Promise<Sync> {
      return structuredClone({
        espace: { id: ESPACE, nom: 'Démonstration', seq: b.seq, sauvegarde_le: b.sauvegarde_le ?? null }, membres: b.membres, fiches: [...b.fiches.values()],
        avis: b.avis.filter((x) => x.auteur === moi || devoile(x.groupe)), votes_caches: b.avis.filter((x) => x.auteur !== moi && !devoile(x.groupe)).map((x) => ({ sujet_id: x.sujet_id, option: x.option, auteur: x.auteur, groupe: x.groupe! })),
        devoilements: b.devoilements, journal: b.journal.slice(-400), propositions: [], acces: [],
      });
    },
    rpc: rpc as Transport['rpc'],
    async api<T>(chemin: string) { if (chemin === 'recherche') return { mode: 'manuel', message: 'La démonstration n’appelle aucun service.' } as T; throw new ErreurServeur('Indisponible dans la démonstration'); },
    async deposer(c, f) { fichiers.set(c, f); }, async telecharger(c) { const f = fichiers.get(c); if (!f) throw new ErreurServeur('Fichier de démonstration absent'); return f; }, async retirer(l) { for (const c of l) fichiers.delete(c); },
    ecouter(_e, f) { ecoutes.add(f); return () => ecoutes.delete(f); },
    async deconnecter() { /* rien à fermer */ },
  };
}

// ───────────── Un carnet fictif, daté par rapport à aujourd'hui ─────────────
function semer(b: Serveur) {
  const j0 = aujourdhui(); const il = (n: number) => `${ajouterJours(j0, n)}T09:${String(10 + (Math.abs(n) % 40)).padStart(2, '0')}:00.000Z`;
  let date = ajouterJours(j0, 285); while (new Date(`${date}T12:00:00Z`).getUTCDay() !== 6) date = ajouterJours(date, 1);
  const R = ID.Rebecca; const L = ID.Laurent;
  const pose = (auteur: string, jours: number, ...operations: Operation[]) => { const r = appliquer(b, { cle: uid(), operations }, auteur, 'app', { le: il(jours) }); if (r.statut !== 'applique') throw new Error(r.message); };
  const [mairie, cocktail, diner, brunch, lieu1, lieu2, lieu3, traiteur, photo, dj, dv1, dv2, dvT, dvP, sc] = Array.from({ length: 15 }, uid);
  pose(L, -40, creer('projet', { date, secteur: 'Yvelines', effectif_min: 70, effectif_max: 95, plafond: 2600000, reserve: 150000, ceremonies: ['civile', 'laique'], priorites: { Rebecca: ['Le repas', 'La lumière', 'Danser tard'], Laurent: ['Le repas', 'Les photos', 'Danser tard'] }, accueil_fait: true }),
    creer('moment', { nom: 'Mairie', genre: 'mairie', repas: 'aucun', ordre: 1, date, debut: '14:30' }, mairie), creer('moment', { nom: 'Vin d’honneur', genre: 'cocktail', repas: 'cocktail', ordre: 2, date, debut: '17:00' }, cocktail),
    creer('moment', { nom: 'Dîner', genre: 'diner', repas: 'assis', ordre: 3, date, debut: '20:00' }, diner), creer('moment', { nom: 'Brunch', genre: 'brunch', repas: 'buffet', ordre: 4, date: ajouterJours(date, 1), debut: '11:30' }, brunch));
  const postes = proposerEnveloppes(2600000, 150000, ['Le repas', 'Les photos']).map((x, i) => ({ id: uid(), ...x, ordre: i + 1 }));
  pose(L, -39, ...postes.map((x) => creer('poste', { nom: x.nom, categorie: x.categorie, enveloppe: x.enveloppe, ordre: x.ordre }, x.id)));
  const poste = (c: string) => postes.find((x) => x.categorie === c)?.id;

  pose(R, -30, creer('prestataire', { nom: 'La Grange aux Tilleuls', categorie: 'Lieu', ville: 'Rambouillet', statut: 'devis_recu', capacite_assise: 110, capacite_debout: 180, plan_pluie: 'oui', traiteur_libre: 'oui', exclusivite: 'oui', stationnement: 'oui', accessibilite: 'oui', hebergement: 'oui', couchages: 24, heure_fin: '04:00', disponibilite: 'confirmee', disponibilite_le: ajouterJours(j0, -12), disponibilite_source: 'Courriel de la gérante', distance_km: 52, duree_min: 55, visite_le: ajouterJours(j0, -14), notes: 'Belle lumière à 18 h dans la cour. Demander à revoir la salle de nuit.' }, lieu1),
    creer('prestataire', { nom: 'L’Orangerie de Bréval', categorie: 'Lieu', ville: 'Bréval', statut: 'devis_recu', capacite_assise: 90, capacite_debout: 140, plan_pluie: 'oui', traiteur_libre: 'non', exclusivite: 'oui', heure_fin: '02:00', disponibilite: 'a_verifier', distance_km: 64 }, lieu2),
    creer('prestataire', { nom: 'Le Moulin d’Orgelune', categorie: 'Lieu', ville: 'Clairefontaine', statut: 'visite', capacite_assise: 80, disponibilite: 'a_verifier', visite_le: ajouterJours(j0, 5), visite_heure: '10:30' }, lieu3));
  pose(L, -12, creer('devis', { prestataire_id: lieu1, libelle: 'Week-end complet', statut: 'candidat', montant: 620000, base: 'forfait', ttc: 'ttc', acompte: 186000, caution: 150000, prestations: { mobilier: 'inclus', menage: 'inclus', couchages: 'inclus', vaisselle: 'absent', heures_sup: 'inclus' }, recu_le: ajouterJours(j0, -12), valable_jusqu: ajouterJours(j0, 9), date_prestation: date, poste_id: poste('Lieu') }, dv1),
    creer('devis', { prestataire_id: lieu2, libelle: 'Samedi', statut: 'candidat', montant: 540000, base: 'forfait', ttc: 'inconnu', prestations: { mobilier: 'inclus' }, recu_le: ajouterJours(j0, -8), date_prestation: date, poste_id: poste('Lieu'), incertitudes: ['Le ménage n’est pas mentionné'] }, dv2),
    creer('question', { prestataire_id: lieu1, texte: 'À quelle heure la musique doit-elle s’arrêter dehors ?', statut: 'ouverte' }), creer('question', { prestataire_id: lieu1, texte: 'Peut-on installer le vendredi soir ?', statut: 'repondue', reponse: 'Oui, dès 17 h.' }), creer('echange', { prestataire_id: lieu1, le: ajouterJours(j0, -12), canal: 'courriel', resume: 'Devis reçu, date libre confirmée.' }));
  pose(R, -9, creer('prestataire', { nom: 'Maison Coriandre', categorie: 'Traiteur', ville: 'Versailles', statut: 'devis_recu', disponibilite: 'confirmee', disponibilite_le: ajouterJours(j0, -9) }, traiteur),
    creer('devis', { prestataire_id: traiteur, libelle: 'Cocktail et dîner', statut: 'candidat', base: 'par_personne', ttc: 'ttc', fixe: 45000, tarifs: [{ moment_id: cocktail, adulte: 1900, enfant: 900 }, { moment_id: diner, adulte: 7500, enfant: 2800, prestataire: 2500, minimum: 70, minimum_base: 'adultes' }], prestations: { personnel: 'inclus', service: 'inclus', vaisselle: 'inclus', boissons: 'en_sus' }, acompte: 200000, poste_id: poste('Traiteur') }, dvT),
    creer('prestataire', { nom: 'Atelier Ondine', categorie: 'Photographe', ville: 'Paris', statut: 'retenu', disponibilite: 'confirmee' }, photo), creer('devis', { prestataire_id: photo, libelle: 'Journée entière', statut: 'signe', montant: 240000, base: 'forfait', ttc: 'ttc', acompte: 60000, poste_id: poste('Photographe') }, dvP));
  const depPhoto = uid();
  pose(L, -7, creer('depense', { libelle: 'Atelier Ondine · Journée entière', montant: 240000, nature: 'engagement', statut: 'engagee', prestataire_id: photo, devis_id: dvP, poste_id: poste('Photographe'), date: ajouterJours(j0, -7) }, depPhoto),
    creer('paiement', { depense_id: depPhoto, libelle: 'Acompte', montant: 60000, sens: 'sortie', prevu_le: ajouterJours(j0, -6), paye_le: ajouterJours(j0, -6), payeur: 'Laurent' }), creer('paiement', { depense_id: depPhoto, libelle: 'Deuxième versement', montant: 90000, sens: 'sortie', prevu_le: ajouterJours(j0, 18) }), creer('paiement', { depense_id: depPhoto, libelle: 'Solde', montant: 90000, sens: 'sortie', prevu_le: ajouterJours(date, -7) }),
    creer('prestataire', { nom: 'Nuit Claire', categorie: 'DJ', ville: 'Chartres', statut: 'contacte', relance_le: ajouterJours(j0, 2), email: 'contact@nuit-claire.example' }, dj));
  pose(L, -6, creer('scenario', { nom: 'La Grange', initial: true, effectifs: { [cocktail]: { adultes: 95, enfants: 8 }, [diner]: { adultes: 82, enfants: 6 } }, notes: 'Effectif visé quand la liste sera complète.', devis_retenus: { ...(poste('Lieu') ? { [poste('Lieu')!]: dv1 } : {}), ...(poste('Traiteur') ? { [poste('Traiteur')!]: dvT } : {}) } }, sc));
  const projetId = [...b.fiches.values()].find((f) => f.type === 'projet')!.id;
  pose(L, -6, { action: 'modifier', id: projetId, champs: { scenario_actif: sc }, avant: { scenario_actif: null } });

  const [mAdulte, mEnfant, mVege] = [uid(), uid(), uid()];
  pose(R, -5, creer('menu', { nom: 'Menu de saison', moment_id: diner, public: 'adulte', prestataire_id: traiteur, services: [{ cle: 'entree', nom: 'Entrée', options: [{ cle: 'a', nom: 'Œuf mollet, petits pois, menthe' }] }, { cle: 'plat', nom: 'Plat', options: [{ cle: 'a', nom: 'Épaule d’agneau confite' }, { cle: 'b', nom: 'Bar, fenouil rôti' }] }, { cle: 'dessert', nom: 'Dessert', options: [{ cle: 'a', nom: 'Fraises, crème crue' }] }] }, mAdulte),
    creer('menu', { nom: 'Menu enfant', moment_id: diner, public: 'enfant' }, mEnfant), creer('menu', { nom: 'Menu végétarien', moment_id: diner, public: 'alternative' }, mVege), creer('repas_equipe', { libelle: 'Photographe et DJ', moment_id: diner, nombre: 2 }));
  const tables = [['Les Tilleuls', 8], ['La Fontaine', 8], ['Le Verger', 6]].map(([nom, capacite], i) => ({ id: uid(), nom: nom as string, capacite: capacite as number, ordre: i + 1 }));
  pose(R, -5, ...tables.map((t) => creer('table', { nom: t.nom, capacite: t.capacite, forme: 'ronde', moment_id: diner, ordre: t.ordre }, t.id)));
  const gens: [string, 'Rebecca' | 'Laurent' | 'Ensemble', [string, 'adulte' | 'enfant' | 'bebe', Presence, Presence, number?, string?][]][] = [
    ['Famille Aubertin', 'Rebecca', [['Hélène', 'adulte', 'present', 'present', 0], ['Marc', 'adulte', 'present', 'present', 0], ['Lou', 'enfant', 'present', 'present', 0, 'e']]],
    ['Famille Vasseur', 'Laurent', [['Annick', 'adulte', 'present', 'present', 0], ['Bernard', 'adulte', 'present', 'present', 0], ['Camille', 'adulte', 'en_attente', 'en_attente']]],
    ['Camille et Nils', 'Rebecca', [['Camille', 'adulte', 'present', 'present', 1, 'v'], ['Nils', 'adulte', 'present', 'present', 1]]],
    ['Les Kowalski', 'Ensemble', [['Ewa', 'adulte', 'present', 'present', 1], ['Tomasz', 'adulte', 'present', 'absent'], ['Iris', 'enfant', 'present', 'present', 1, 'e'], ['Solal', 'bebe', 'present', 'present', 1]]],
    ['Famille Okafor', 'Laurent', [['Ada', 'adulte', 'en_attente', 'en_attente'], ['Emeka', 'adulte', 'en_attente', 'en_attente']]],
    ['Collègues de l’atelier', 'Rebecca', [['Joséphine', 'adulte', 'a_inviter', 'non_invite'], ['Bastien', 'adulte', 'a_inviter', 'non_invite'], ['Farah', 'adulte', 'a_inviter', 'non_invite']]],
    ['Paul Lindqvist', 'Laurent', [['Paul', 'adulte', 'present', 'present', 2], ['Accompagnant de Paul', 'adulte', 'present', 'present', 2]]],
  ];
  for (const [nom, cote, membres] of gens) {
    const foyer = uid(); const f = nom.startsWith('Famille') ? nom.slice(8) : nom === 'Les Kowalski' ? 'Kowalski' : nom === 'Paul Lindqvist' ? 'Lindqvist' : '';
    pose(cote === 'Laurent' ? L : R, -4, creer('foyer', { nom, cote }, foyer), ...membres.map(([prenom, categorie, c, d, t, m]) => creer('invite', { prenom, nom: prenom.startsWith('Accompagnant') ? undefined : f || undefined, accompagnant: prenom.startsWith('Accompagnant') || undefined, foyer_id: foyer, categorie, cote, temoin: prenom === 'Nils' || prenom === 'Ewa' || undefined, chaise_haute: categorie === 'bebe' || undefined, presences: { [mairie]: c === 'a_inviter' ? 'non_invite' : c, [cocktail]: c, [diner]: d }, ...(d === 'present' && categorie !== 'bebe' ? { menus: { [diner]: m === 'e' ? mEnfant : m === 'v' ? mVege : mAdulte } } : {}), ...(t !== undefined ? { tables: { [diner]: tables[t].id } } : {}) })));
  }
  const camille = [...b.fiches.values()].find((f) => f.type === 'invite' && f.data.prenom === 'Camille')!;
  pose(R, -4, creer('sante', { invite_id: camille.id, nature: 'allergie', libelle: 'Fruits à coque' }));

  const e = { ...etatVide(L), fiches: b.fiches, membres: b.membres };
  pose(R, -3, ...operationsTaches(e, proposerTaches(e, j0), uid).slice(0, 34));
  const tache = (r: RegExp) => [...b.fiches.values()].find((f) => f.type === 'tache' && r.test(String(f.data.titre)));
  const lieuTache = tache(/lieu/i); if (lieuTache) pose(L, -2, { action: 'modifier', id: lieuTache.id, champs: { assignee: 'Ensemble', statut: 'en_cours', echeance: ajouterJours(j0, 9) }, avant: { assignee: lieuTache.data.assignee ?? null, statut: lieuTache.data.statut ?? null, echeance: lieuTache.data.echeance ?? null } });
  pose(L, -2, creer('tache', { titre: 'Relancer Nuit Claire pour le devis', assignee: 'Laurent', echeance: ajouterJours(j0, 2), prestataire_id: dj, statut: 'a_faire', phase: 'reserver' }), creer('rendezvous', { titre: 'Dégustation chez Maison Coriandre', le: ajouterJours(j0, 11), heure: '12:30', lieu: 'Versailles', prestataire_id: traiteur }));

  const planches = PLANCHES_DEPART.map((p, i) => ({ id: uid(), p, i }));
  pose(R, -20, ...planches.map(({ id, p, i }) => creer('planche', { ...p, ordre: i + 1, statut: i < 2 ? 'finaliste' : 'exploration' }, id)),
    creer('inspiration', { planche_id: planches[0].id, titre: 'Bougies à toutes les hauteurs', note: 'La table disparaît presque, on ne voit que les visages.', genre: 'lumiere' }), creer('inspiration', { planche_id: planches[0].id, titre: 'Dahlias très sombres', genre: 'fleurs', couleurs: ['#3B1220', '#6E1F2A', '#8E3B46'] }), creer('inspiration', { planche_id: planches[1].id, titre: 'Nappes rayées dépareillées', genre: 'table', couleurs: ['#E2502E', '#FFF6E4', '#2F7A5B'] }));
  const decision = uid();
  pose(R, -2, creer('decision', { question: 'Orchestre pendant le vin d’honneur ?', options: [{ cle: 'trio', libelle: 'Un trio de jazz', detail: 'Environ 900 €, prix à confirmer' }, { cle: 'playlist', libelle: 'Notre playlist' }], echeance: ajouterJours(j0, 12) }, decision), creer('idee', { titre: 'Photomaton dans la remise ?', statut: 'a_classer' }), creer('idee', { titre: 'Demander à mamie sa recette de gougères', statut: 'a_classer' }));
  const etapes: [string, string, number, string, string][] = [['Installation des tables', '09:00', 150, 'installation', 'Équipe du lieu'], ['Livraison des fleurs', '11:00', 30, 'livraison', 'Nils'], ['Mairie', '14:30', 45, 'ceremonie', 'Laurent'], ['Trajet vers le lieu', '15:30', 55, 'deplacement', 'Ewa'], ['Vin d’honneur', '17:00', 150, 'repas', 'Maison Coriandre'], ['Dîner', '20:00', 150, 'repas', 'Maison Coriandre'], ['Ouverture du bal', '22:45', 15, 'fete', 'Nuit Claire']];
  pose(L, -1, ...etapes.map(([titre, debut, duree, genre, responsable]) => creer('deroule', { titre, debut, duree, genre: genre as 'repas', responsable, jour: date, public: 'temoins', ...(titre === 'Dîner' ? { notes: 'Solde du traiteur à remettre avant le dessert, 900 €.' } : {}) })), creer('deroule', { titre: 'Respirer dix minutes, rien que nous deux', debut: '19:35', duree: 10, genre: 'fete', jour: date, public: 'nous' }));

  const avis = (auteur: string, sujet: string, valeur: Avis['valeur'], commentaire: string | null = null, option = '', nature: 'avis' | 'accord' = 'avis') => b.avis.push({ id: uid(), sujet_id: sujet, option, auteur, nature, valeur, commentaire, groupe: null, fige: null, modifie_le: il(-2), supprime_le: null });
  avis(R, lieu1, 'adore', 'La cour le soir, c’est exactement ça.'); avis(L, lieu1, 'adore', 'Et tout le monde peut dormir sur place.'); avis(R, lieu2, 'pourquoi_pas'); avis(R, traiteur, 'adore', 'Le bar au fenouil !');
  avis(R, planches[0].id, 'adore'); avis(L, planches[0].id, 'adore'); avis(R, planches[1].id, 'adore'); avis(L, planches[1].id, 'pourquoi_pas', 'Si on garde les bougies.'); avis(R, planches[2].id, 'sans_moi');
  avis(R, decision, 'adore', null, 'trio'); avis(L, decision, 'adore', null, 'playlist'); avis(L, decision, 'pourquoi_pas', null, 'trio');
  avis(R, photo, 'oui', null, '', 'accord'); avis(L, photo, 'oui', null, '', 'accord');
  b.seq++; const vu = (qui: string, jours: number) => Math.max(0, ...b.journal.filter((x) => x.le < il(jours)).map((x) => x.seq));
  b.membres = b.membres.map((m) => ({ ...m, vu_seq: vu(m.user_id, -3) }));
}

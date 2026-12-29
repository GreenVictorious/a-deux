/** Exports texte : calendrier ICS et tableaux CSV. */
import { calculerBudget, LIBELLE_SOURCE, paiementsDe } from './budget.ts';
import { nomFiche } from './decisions.ts';
import { moments, nomInvite, occupants, presence, repasACommander, tablesDuMoment } from './invites.ts';
import { PRESENCES } from './schema.ts';
import { estOuverte } from './taches.ts';
import { fiche, toutes, type Etat } from './types.ts';

// ───────────── ICS ─────────────
const echapper = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Lignes de 75 octets au plus, sans couper un caractère. */
function plier(ligne: string): string {
  const enc = new TextEncoder(); const morceaux: string[] = []; let cours = ''; let n = 0;
  for (const c of ligne) {
    const t = enc.encode(c).length;
    if (n + t > (morceaux.length ? 74 : 75)) { morceaux.push(cours); cours = ''; n = 0; }
    cours += c; n += t;
  }
  return [...morceaux, cours].join('\r\n ');
}
const compact = (d: string) => d.replaceAll('-', '');
const lendemain = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
const VTIMEZONE = ['BEGIN:VTIMEZONE', 'TZID:Europe/Paris', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'];
export type EvenementIcs = { id: string; titre: string; jour: string; heure?: string; fin?: string; duree?: number; lieu?: string; note?: string; rappelJours?: number };

export function ics(evenements: EvenementIcs[], maintenant = new Date()): string {
  const tampon = maintenant.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//A deux//Carnet de mariage//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:À deux', 'X-WR-TIMEZONE:Europe/Paris', ...VTIMEZONE];
  for (const x of evenements) {
    l.push('BEGIN:VEVENT', `UID:${x.id}@a-deux`, `DTSTAMP:${tampon}`, `SUMMARY:${echapper(x.titre)}`);
    if (x.heure) {
      const debut = Number(x.heure.slice(0, 2)) * 60 + Number(x.heure.slice(3));
      let duree = x.duree ?? 60;
      if (x.fin) { const f = Number(x.fin.slice(0, 2)) * 60 + Number(x.fin.slice(3)); duree = (f - debut + 1440) % 1440 || 60; }
      l.push(`DTSTART;TZID=Europe/Paris:${compact(x.jour)}T${x.heure.replace(':', '')}00`, `DURATION:PT${duree}M`);
    } else l.push(`DTSTART;VALUE=DATE:${compact(x.jour)}`, `DTEND;VALUE=DATE:${compact(lendemain(x.jour))}`, 'TRANSP:TRANSPARENT');
    if (x.lieu) l.push(`LOCATION:${echapper(x.lieu)}`);
    if (x.note) l.push(`DESCRIPTION:${echapper(x.note)}`);
    if (x.rappelJours !== undefined) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${echapper(x.titre)}`, x.heure ? `TRIGGER:-P${x.rappelJours}D` : `TRIGGER:${x.rappelJours ? `-P${x.rappelJours - 1}DT15H` : 'PT9H'}`, 'END:VALARM');
    l.push('END:VEVENT');
  }
  return [...l, 'END:VCALENDAR'].map(plier).join('\r\n') + '\r\n';
}
/** Tâches, rendez-vous, visites, échéances et moments. Aucun montant n'est écrit dans le calendrier. */
export function evenementsCalendrier(e: Etat): EvenementIcs[] {
  const r: EvenementIcs[] = [];
  const ecartJours = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86400000));
  for (const t of toutes(e, 'tache')) if (t.data.echeance && estOuverte(t)) r.push({ id: t.id, titre: t.data.titre, jour: t.data.echeance, heure: t.data.heure, note: [t.data.assignee && `Pour ${t.data.assignee}`, t.data.notes].filter(Boolean).join('\n') || undefined, rappelJours: t.data.rappel_le ? ecartJours(t.data.rappel_le, t.data.echeance) : 1 });
  for (const x of toutes(e, 'rendezvous')) r.push({ id: x.id, titre: x.data.titre, jour: x.data.le, heure: x.data.heure, duree: x.data.duree, lieu: x.data.lieu ?? fiche(e, 'prestataire', x.data.prestataire_id)?.data.nom, note: x.data.notes, rappelJours: 1 });
  for (const v of toutes(e, 'prestataire')) {
    if (v.data.statut === 'ecarte') continue;
    if (v.data.visite_le) r.push({ id: `${v.id}-visite`, titre: `Visite : ${v.data.nom}`, jour: v.data.visite_le, heure: v.data.visite_heure, duree: 90, lieu: v.data.adresse ?? v.data.ville, rappelJours: 1 });
    if (v.data.option_expire_le && v.data.statut !== 'retenu') r.push({ id: `${v.id}-option`, titre: `L’option expire : ${v.data.nom}`, jour: v.data.option_expire_le, rappelJours: 5 });
  }
  for (const p of toutes(e, 'paiement')) { const d = fiche(e, 'depense', p.data.depense_id); if (p.data.prevu_le && !p.data.paye_le && d && d.data.statut !== 'annulee' && p.data.sens !== 'remboursement') r.push({ id: p.id, titre: `À régler : ${d.data.libelle}`, jour: p.data.prevu_le, rappelJours: 3 }); }
  for (const m of moments(e)) if (m.data.date) r.push({ id: m.id, titre: m.data.nom, jour: m.data.date, heure: m.data.debut, fin: m.data.fin, lieu: m.data.lieu ?? fiche(e, 'prestataire', m.data.lieu_id)?.data.nom });
  return r.sort((a, b) => a.jour.localeCompare(b.jour));
}

// ───────────── CSV ─────────────
const cellule = (v: unknown): string => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-?\d/.test(s))) s = `'${s}`; // pas de formule injectée dans un tableur
  return /[;"\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
/** Séparateur « ; » et marque UTF-8 : s'ouvre tel quel dans un tableur français. */
export const csv = (lignes: unknown[][]) => '\ufeff' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n') + '\r\n';
const montant = (c: number | null | undefined) => (c === null || c === undefined ? '' : (c / 100).toFixed(2).replace('.', ','));

export const csvInvites = (e: Etat) => {
  const ms = moments(e);
  return csv([['Foyer', 'Prénom', 'Nom', 'Âge', 'Côté', ...ms.map((m) => m.data.nom), 'Hébergement', 'Transport'],
    ...toutes(e, 'invite').map((i) => [fiche(e, 'foyer', i.data.foyer_id)?.data.nom, i.data.prenom, i.data.nom, i.data.categorie, i.data.cote, ...ms.map((m) => PRESENCES[presence(i, m.id)]), i.data.hebergement, i.data.transport])]);
};
export const csvBudget = (e: Etat) => {
  const b = calculerBudget(e);
  return csv([['Poste', 'Enveloppe', 'Prévision', 'Source', 'Engagé', 'Payé', 'À régler'], ...b.postes.map((p) => [p.nom, montant(p.enveloppe), montant(p.prevision), LIBELLE_SOURCE[p.source], montant(p.engage), montant(p.paye), montant(p.solde)]),
    ['Total', montant(b.enveloppes), montant(b.prevision), '', montant(b.engage), montant(b.paye), montant(b.solde)]]);
};
export const csvPaiements = (e: Etat) => csv([['Dépense', 'Paiement', 'Sens', 'Montant', 'Échéance', 'Réglé le', 'Payé par'],
  ...toutes(e, 'depense').flatMap((d) => paiementsDe(e, d.id).map((p) => [d.data.libelle, p.data.libelle, p.data.sens === 'remboursement' ? 'Remboursement' : 'Sortie', montant(p.data.montant), p.data.prevu_le, p.data.paye_le, p.data.payeur]))]);
export const csvTaches = (e: Etat) => csv([['Tâche', 'Pour', 'État', 'Échéance', 'Prestataire', 'Notes'], ...toutes(e, 'tache').map((t) => [t.data.titre, t.data.assignee, t.data.statut, t.data.echeance, fiche(e, 'prestataire', t.data.prestataire_id)?.data.nom, t.data.notes])]);
export const csvPrestataires = (e: Etat) => csv([['Nom', 'Catégorie', 'Ville', 'État', 'Disponibilité', 'Assis', 'Debout', 'Site', 'Téléphone'], ...toutes(e, 'prestataire').map((v) => [v.data.nom, v.data.categorie, v.data.ville, v.data.statut, v.data.disponibilite, v.data.capacite_assise, v.data.capacite_debout, v.data.site, v.data.telephone])]);

// ───────────── Feuilles à partager ─────────────
export type FeuilleTraiteur = { titre: string; date?: string; lieu?: string; lignes: { libelle: string; valeur: string }[]; menus: { nom: string; nombre: number }[]; choix: { service: string; options: { nom: string; nombre: number }[] }[]; besoins: { qui: string; quoi: string }[]; aConfirmer: number };
/** Quantités seules. Les besoins alimentaires n'y figurent que si on l'a choisi, un par un, avec ou sans nom. */
export function feuilleTraiteur(e: Etat, momentId: string, o: { besoins: string[]; noms: boolean }): FeuilleTraiteur {
  const m = fiche(e, 'moment', momentId)!; const r = repasACommander(e, momentId);
  const presents = toutes(e, 'invite').filter((i) => presence(i, momentId) === 'present');
  const chaises = presents.filter((i) => i.data.chaise_haute).length;
  const choix: FeuilleTraiteur['choix'] = [];
  for (const menu of toutes(e, 'menu').filter((x) => !x.data.moment_id || x.data.moment_id === momentId)) for (const s of menu.data.services ?? []) {
    if (s.options.length < 2) continue;
    choix.push({ service: `${menu.data.nom} · ${s.nom}`, options: [...s.options.map((op) => ({ nom: op.nom, nombre: presents.filter((i) => i.data.menus?.[momentId] === menu.id && i.data.choix?.[s.cle] === op.cle).length })), { nom: 'À préciser', nombre: presents.filter((i) => i.data.menus?.[momentId] === menu.id && !i.data.choix?.[s.cle]).length }].filter((x) => x.nombre) });
  }
  return {
    titre: m.data.nom, date: m.data.date, lieu: m.data.lieu ?? fiche(e, 'prestataire', m.data.lieu_id)?.data.nom,
    lignes: [{ libelle: 'Repas à commander', valeur: String(r.total) }, { libelle: 'dont adultes', valeur: String(r.adultes) }, { libelle: 'dont enfants', valeur: String(r.enfants) }, { libelle: 'dont prestataires', valeur: String(r.prestataires) }, ...(r.bebes ? [{ libelle: 'Bébés sans repas', valeur: String(r.bebes) }] : []), ...(chaises ? [{ libelle: 'Chaises hautes', valeur: String(chaises) }] : [])],
    menus: r.parMenu.map((x) => ({ nom: x.nom, nombre: x.nombre })), choix: choix.filter((c) => c.options.length), aConfirmer: r.aConfirmer,
    besoins: toutes(e, 'sante').filter((s) => o.besoins.includes(s.id) && presents.some((i) => i.id === s.data.invite_id)).map((s) => ({ qui: o.noms ? nomFiche(e, e.fiches.get(s.data.invite_id)) : 'Un convive', quoi: `${s.data.libelle}${s.data.nature === 'allergie' ? ' (allergie déclarée)' : s.data.nature === 'a_confirmer' ? ' (à confirmer)' : ''}` })),
  };
}
export const feuillePlacement = (e: Etat, momentId: string) => tablesDuMoment(e, momentId).map((t) => ({ table: t.data.nom, capacite: t.data.capacite, personnes: occupants(e, t.id, momentId).map(nomInvite).sort((a, b) => a.localeCompare(b, 'fr')) }));
export const csvPlacement = (e: Etat, momentId: string) => csv([['Table', 'Personne'], ...feuillePlacement(e, momentId).flatMap((t) => t.personnes.map((p) => [t.table, p]))]);

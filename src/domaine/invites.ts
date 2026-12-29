import type { Presence } from './schema.ts';
import { cleTexte } from './format.ts';
import { fiche, projet, toutes, type Etat, type Fiche } from './types.ts';

export type Invite = Fiche<'invite'>;
export const nomInvite = (i: Invite) => (i.data.accompagnant && !i.data.nom ? i.data.prenom : `${i.data.prenom} ${i.data.nom ?? ''}`.trim());
export const presence = (i: Invite, momentId: string): Presence => i.data.presences?.[momentId] ?? 'non_invite';

export const moments = (e: Etat) =>
  [...toutes(e, 'moment')].sort((a, b) => (a.data.ordre ?? 99) - (b.data.ordre ?? 99) || (a.data.date ?? '').localeCompare(b.data.date ?? '') || (a.data.debut ?? '').localeCompare(b.data.debut ?? ''));
export const momentDuGenre = (e: Etat, genre: string) => moments(e).find((m) => m.data.genre === genre);

export type Compte = {
  invitations: number; a_inviter: number; en_attente: number; presents: number; absents: number;
  previsionnel: number;
  confirmes: { adultes: number; enfants: number; bebes: number };
  attendus: { adultes: number; enfants: number; bebes: number };
  chaisesHautes: number; assis: number;
};
export function compterMoment(e: Etat, momentId: string): Compte {
  const c: Compte = {
    invitations: 0, a_inviter: 0, en_attente: 0, presents: 0, absents: 0, previsionnel: 0,
    confirmes: { adultes: 0, enfants: 0, bebes: 0 }, attendus: { adultes: 0, enfants: 0, bebes: 0 }, chaisesHautes: 0, assis: 0,
  };
  for (const i of toutes(e, 'invite')) {
    const p = presence(i, momentId);
    if (p === 'non_invite') continue;
    const age = i.data.categorie === 'adulte' ? 'adultes' : i.data.categorie === 'enfant' ? 'enfants' : 'bebes';
    if (p === 'a_inviter') c.a_inviter++; else c.invitations++;
    if (p === 'en_attente') c.en_attente++;
    if (p === 'absent') { c.absents++; continue; }
    c.attendus[age]++;
    c.previsionnel++;
    if (p === 'present') { c.presents++; c.confirmes[age]++; if (i.data.chaise_haute) c.chaisesHautes++; if (i.data.place_assise) c.assis++; }
  }
  return c;
}

export type Repas = {
  total: number; invites: number; adultes: number; enfants: number; bebes: number; prestataires: number;
  parMenu: { menuId: string | null; nom: string; nombre: number }[];
  sansMenu: Invite[]; aConfirmer: number;
};
/** Repas à commander : présences confirmées + équipes. Les équipes ne sont jamais comptées comme invités. */
export function repasACommander(e: Etat, momentId: string): Repas {
  const menusDuMoment = toutes(e, 'menu').filter((m) => !m.data.moment_id || m.data.moment_id === momentId);
  const parMenu = new Map<string | null, number>();
  const ajouter = (id: string | null, n: number) => parMenu.set(id, (parMenu.get(id) ?? 0) + n);
  const r: Repas = { total: 0, invites: 0, adultes: 0, enfants: 0, bebes: 0, prestataires: 0, parMenu: [], sansMenu: [], aConfirmer: 0 };
  for (const i of toutes(e, 'invite')) {
    const p = presence(i, momentId);
    if (p === 'en_attente' || p === 'a_inviter') r.aConfirmer++;
    if (p !== 'present') continue;
    const menu = i.data.menus?.[momentId] ?? null;
    // Un bébé n'a de repas que si un menu lui est choisi.
    if (i.data.categorie === 'bebe' && !menu) { r.bebes++; continue; }
    r.invites++;
    if (i.data.categorie === 'adulte') r.adultes++; else r.enfants++;
    ajouter(menu, 1);
    if (!menu && menusDuMoment.length) r.sansMenu.push(i);
  }
  for (const q of toutes(e, 'repas_equipe')) {
    if (q.data.moment_id !== momentId) continue;
    r.prestataires += q.data.nombre;
    ajouter(q.data.menu_id ?? null, q.data.nombre);
  }
  r.total = r.invites + r.prestataires;
  r.parMenu = [...parMenu].map(([menuId, n]) => ({ menuId, nombre: n, nom: menuId ? (fiche(e, 'menu', menuId)?.data.nom ?? 'Menu supprimé') : 'Menu à préciser' }))
    .sort((a, b) => b.nombre - a.nombre);
  return r;
}

export type EffectifPrevu = { adultes: number; enfants: number; source: 'invites' | 'fourchette' | 'inconnu' };
/** L'effectif à utiliser pour chiffrer un moment, et d'où il vient. */
export function effectifPrevu(e: Etat, momentId: string): EffectifPrevu {
  const c = compterMoment(e, momentId);
  if (c.previsionnel > 0) return { adultes: c.attendus.adultes, enfants: c.attendus.enfants, source: 'invites' };
  const p = projet(e)?.data;
  const n = p?.effectif_max ?? p?.effectif_min;
  return n ? { adultes: n, enfants: 0, source: 'fourchette' } : { adultes: 0, enfants: 0, source: 'inconnu' };
}

export const tablesDuMoment = (e: Etat, momentId: string) =>
  toutes(e, 'table').filter((t) => !t.data.moment_id || t.data.moment_id === momentId).sort((a, b) => (a.data.ordre ?? 99) - (b.data.ordre ?? 99) || a.data.nom.localeCompare(b.data.nom, 'fr', { numeric: true }));
export const occupants = (e: Etat, tableId: string, momentId: string) =>
  toutes(e, 'invite').filter((i) => i.data.tables?.[momentId] === tableId && presence(i, momentId) !== 'absent' && presence(i, momentId) !== 'non_invite');

export type AlertePlacement = { genre: 'sans_place' | 'trop_pleine' | 'sans_menu' | 'homonyme' | 'absent_place'; message: string; invites: Invite[]; tableId?: string };
export function alertesPlacement(e: Etat, momentId: string): AlertePlacement[] {
  const l: AlertePlacement[] = [];
  const tables = tablesDuMoment(e, momentId);
  const ids = new Set(tables.map((t) => t.id));
  const attendus = toutes(e, 'invite').filter((i) => presence(i, momentId) === 'present');
  if (tables.length) {
    const sans = attendus.filter((i) => i.data.categorie !== 'bebe' && !ids.has(i.data.tables?.[momentId] ?? ''));
    if (sans.length) l.push({ genre: 'sans_place', message: `${sans.length} ${sans.length > 1 ? 'personnes présentes n’ont' : 'personne présente n’a'} pas de place`, invites: sans });
  }
  for (const t of tables) {
    const o = occupants(e, t.id, momentId);
    if (o.length > t.data.capacite) l.push({ genre: 'trop_pleine', message: `${t.data.nom} : ${o.length} personnes pour ${t.data.capacite} places`, invites: o, tableId: t.id });
  }
  const sansMenu = repasACommander(e, momentId).sansMenu;
  if (sansMenu.length) l.push({ genre: 'sans_menu', message: `${sansMenu.length} ${sansMenu.length > 1 ? 'personnes présentes' : 'personne présente'} sans menu`, invites: sansMenu });
  const places = toutes(e, 'invite').filter((i) => presence(i, momentId) === 'absent' && ids.has(i.data.tables?.[momentId] ?? ''));
  if (places.length) l.push({ genre: 'absent_place', message: `${places.length} ${places.length > 1 ? 'absents gardent' : 'absent garde'} une place`, invites: places });
  for (const g of homonymes(e)) l.push({ genre: 'homonyme', message: `${nomInvite(g[0])} apparaît ${g.length} fois : doublon ou homonyme ?`, invites: g });
  return l;
}
export function homonymes(e: Etat): Invite[][] {
  const parNom = new Map<string, Invite[]>();
  for (const i of toutes(e, 'invite')) {
    if (i.data.accompagnant) continue;
    const k = cleTexte(nomInvite(i));
    parNom.set(k, [...(parNom.get(k) ?? []), i]);
  }
  return [...parNom.values()].filter((g) => g.length > 1);
}
/** Recherche par nom qui signale l'ambiguïté au lieu de choisir. */
export function trouverInvites(e: Etat, nom: string): Invite[] {
  const q = cleTexte(nom);
  if (!q) return [];
  const tous = toutes(e, 'invite');
  const exacts = tous.filter((i) => cleTexte(nomInvite(i)) === q);
  return exacts.length ? exacts : tous.filter((i) => cleTexte(nomInvite(i)).split(' ').some((m) => m === q) || cleTexte(nomInvite(i)).includes(q));
}

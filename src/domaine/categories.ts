/** « lieu », « la salle » ou « Photographes » désignent la même chose : on range tout sous un seul nom. */
import { cleTexte } from './format.ts';
import { CATEGORIES } from './schema.ts';

const AUTRES_NOMS: Record<string, (typeof CATEGORIES)[number]> = {
  salle: 'Lieu', 'salle de reception': 'Lieu', 'lieu de reception': 'Lieu', domaine: 'Lieu', chateau: 'Lieu', grange: 'Lieu', repas: 'Traiteur', restauration: 'Traiteur', photo: 'Photographe', photographie: 'Photographe',
  video: 'Vidéaste', 'disc jockey': 'DJ', musique: 'Musiciens', musicien: 'Musiciens', groupe: 'Musiciens', orchestre: 'Musiciens', fleur: 'Fleuriste', hotel: 'Hébergement', logement: 'Hébergement', navette: 'Transport', voiture: 'Transport',
  patisserie: 'Pâtissier', gateau: 'Pâtissier', 'piece montee': 'Pâtissier', robe: 'Tenue', costume: 'Tenue', coiffure: 'Coiffure et maquillage', maquillage: 'Coiffure et maquillage', coiffeur: 'Coiffure et maquillage', coiffeuse: 'Coiffure et maquillage', maquilleuse: 'Coiffure et maquillage',
  'location de materiel': 'Location', 'faire part': 'Papeterie', imprimeur: 'Papeterie', 'officiant laique': 'Officiant', 'officiante': 'Officiant', bijoutier: 'Alliances', alliance: 'Alliances',
};
const singulier = (s: string) => s.split(' ').map((m) => (m.length > 3 ? m.replace(/[sx]$/, '') : m)).join(' ');
const CONNUES = new Map<string, string>([...CATEGORIES.map((c) => [singulier(cleTexte(c)), c] as const), ...Object.entries(AUTRES_NOMS)]);
export function nomCategorie(brut: string): string {
  const x = brut.trim(); const c = CONNUES.get(singulier(cleTexte(x).replace(/^(le|la|les|un|une) /, '')));
  return c ?? x.charAt(0).toUpperCase() + x.slice(1);
}
/** Le poste de budget où se range une catégorie qui n'a pas le sien. */
export const RATTACHEMENTS: Record<string, string> = { 'Vidéaste': 'Photographe', Musiciens: 'DJ', DJ: 'Musiciens', Alliances: 'Tenue', 'Coiffure et maquillage': 'Tenue', Transport: 'Hébergement', 'Pâtissier': 'Traiteur', Location: 'Fleuriste' };

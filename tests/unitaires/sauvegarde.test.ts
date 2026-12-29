import { describe, expect, it } from 'vitest';
import { creer, demarrage, modifier, posteDe, supprimer } from '../../src/domaine/metier.ts';
import { nomCategorie } from '../../src/domaine/categories.ts';
import { lireSauvegarde, planifierRestauration, sauvegarder } from '../../src/domaine/sauvegarde.ts';
import { calculerBudget } from '../../src/domaine/budget.ts';
import { toutes } from '../../src/domaine/types.ts';
import { Carnet } from './aide.ts';

const plein = () => {
  const c = new Carnet().lot(demarrage()); const v = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu', statut: 'devis_recu', disponibilite: 'a_verifier' }); const d = c.ajoute('devis', { prestataire_id: v.id, montant: 480000, base: 'forfait', ttc: 'ttc', statut: 'candidat' });
  const f = c.ajoute('foyer', { nom: 'Famille Test' }); const i = c.ajoute('invite', { prenom: 'Zoé', categorie: 'adulte', foyer_id: f.id }); const x = c.ajoute('depense', { libelle: 'Acompte', montant: 120000, nature: 'achat', statut: 'engagee' }); c.ajoute('paiement', { depense_id: x.id, libelle: 'Paiement', montant: 120000, sens: 'sortie', paye_le: '2027-01-02' });
  return { c, v, d, f, i };
};
const contenu = (c: Carnet) => [...c.e.fiches.values()].filter((f) => !f.supprime_le).map((f) => [f.id, f.type, f.data]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));

describe('Sauvegarde', () => {
  it('se restaure dans un carnet neuf, à l’identique, liens et montants compris', () => {
    const { c } = plein(); const s = lireSauvegarde(JSON.parse(JSON.stringify(sauvegarder(c.e))))!; const neuf = new Carnet(); const plan = planifierRestauration(neuf.e, s, 'manquantes'); for (const l of plan.lots) neuf.lot(l);
    expect(plan.recreees).toBe(contenu(c).length); expect(contenu(neuf)).toEqual(contenu(c)); expect(calculerBudget(neuf.e, null)).toMatchObject({ engage: calculerBudget(c.e, null).engage, paye: 120000 });
  });
  it('ramène ce qui a été supprimé sans toucher à ce qui a changé ou s’est ajouté depuis', () => {
    const { c, v, i } = plein(); const s = sauvegarder(c.e); c.lot([supprimer(i)]).lot([modifier(v, { nom: 'La Grande Grange' })]); const neuve = c.ajoute('tache', { titre: 'Depuis', statut: 'a_faire' });
    for (const l of planifierRestauration(c.e, s, 'manquantes').lots) c.lot(l); expect(c.lis(i).supprime_le).toBeFalsy(); expect(c.lis(v).data.nom).toBe('La Grande Grange'); expect(c.lis(neuve).data.titre).toBe('Depuis');
    for (const l of planifierRestauration(c.e, s, 'retour').lots) c.lot(l); expect(c.lis(v).data.nom).toBe('La Grange'); expect(c.lis(neuve).supprime_le).toBeFalsy();
    expect(planifierRestauration(c.e, s, 'retour').lots).toEqual([]);
  });
  it('refuse un fichier étranger', () => { expect(lireSauvegarde({ fiches: [] })).toBeNull(); expect(lireSauvegarde(null)).toBeNull(); });
});
describe('Catégories', () => {
  it('range les façons d’écrire sous un seul nom, et garde les autres telles quelles', () => {
    expect(['lieu', ' La salle ', 'TRAITEURS', 'dj', 'photo', 'vidéo', 'faire-part', 'Coiffure'].map(nomCategorie)).toEqual(['Lieu', 'Lieu', 'Traiteur', 'DJ', 'Photographe', 'Vidéaste', 'Papeterie', 'Coiffure et maquillage']); expect(nomCategorie('feu d’artifice')).toBe('Feu d’artifice');
  });
  it('trouve le poste de budget d’une catégorie saisie à la main ou sans poste propre', () => {
    const c = new Carnet().lot([creer('poste', { nom: 'Lieu', categorie: 'Lieu' }), creer('poste', { nom: 'Photo et vidéo', categorie: 'Photographe' })]); expect(posteDe(c.e, 'lieu')?.data.nom).toBe('Lieu'); expect(posteDe(c.e, 'Vidéaste')?.data.nom).toBe('Photo et vidéo'); expect(posteDe(c.e, 'Alliances')).toBeUndefined();
    expect(c.ajoute('prestataire', { nom: 'X', categorie: 'salle' }).data.categorie).toBe('Lieu'); expect(toutes(c.e, 'invite')).toEqual([]);
  });
});

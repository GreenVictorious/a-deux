/** Les situations du cahier des charges, dans l'ordre du tableau « Tests attendus ». */
import { describe, expect, it } from 'vitest';
import { calculerBudget, comparerScenarios, coutDevis, simulerRetrait } from '../../src/domaine/budget.ts';
import { comparer } from '../../src/domaine/comparaison.ts';
import { analyserOperation, lireImport } from '../../src/domaine/contrat.ts';
import { appliquerLot, ErreurLot } from '../../src/domaine/fusion.ts';
import { compterMoment, repasACommander, trouverInvites } from '../../src/domaine/invites.ts';
import { modifier, signerDevis } from '../../src/domaine/metier.ts';
import { EXEMPLE } from '../../src/domaine/resume.ts';
import { Carnet, LAURENT, REBECCA } from './aide.ts';

describe('Invités et repas', () => {
  it('compte 3 invités au cocktail, 2 au dîner et 4 repas dont 1 enfant et 2 prestataires', () => {
    const c = new Carnet();
    const cocktail = c.ajoute('moment', { nom: 'Vin d’honneur', genre: 'cocktail' });
    const diner = c.ajoute('moment', { nom: 'Dîner', genre: 'diner', repas: 'assis' });
    c.ajoute('invite', { prenom: 'Anna', categorie: 'adulte', presences: { [cocktail.id]: 'present', [diner.id]: 'present' } });
    c.ajoute('invite', { prenom: 'Bruno', categorie: 'adulte', presences: { [cocktail.id]: 'present', [diner.id]: 'non_invite' } });
    c.ajoute('invite', { prenom: 'Zoé', categorie: 'enfant', presences: { [cocktail.id]: 'present', [diner.id]: 'present' } });
    c.ajoute('repas_equipe', { libelle: 'Photo et vidéo', moment_id: diner.id, nombre: 2 });
    expect(compterMoment(c.e, cocktail.id).presents).toBe(3);
    expect(compterMoment(c.e, diner.id).presents).toBe(2);
    expect(repasACommander(c.e, diner.id)).toMatchObject({ total: 4, invites: 2, adultes: 1, enfants: 1, prestataires: 2 });
  });
  it('ne déduit jamais le dîner du cocktail', () => {
    const c = new Carnet();
    const a = c.ajoute('moment', { nom: 'Cocktail' }); const b = c.ajoute('moment', { nom: 'Dîner' });
    c.ajoute('invite', { prenom: 'Anna', categorie: 'adulte', presences: { [a.id]: 'present' } });
    expect(compterMoment(c.e, b.id)).toMatchObject({ presents: 0, previsionnel: 0, invitations: 0 });
  });
});

describe('Budget', () => {
  it('devis signé 4 800 €, acompte 1 200 €, concurrent 4 200 € : engagé, payé, à régler', () => {
    const c = new Carnet();
    const poste = c.ajoute('poste', { nom: 'Lieu', categorie: 'Lieu', estimation: 500000 });
    const v = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu' });
    const w = c.ajoute('prestataire', { nom: 'Le Moulin', categorie: 'Lieu' });
    const d = c.ajoute('devis', { prestataire_id: v.id, base: 'forfait', montant: 480000, ttc: 'ttc', acompte: 120000 });
    c.ajoute('devis', { prestataire_id: w.id, base: 'forfait', montant: 420000, ttc: 'ttc' });
    c.lot(signerDevis(c.e, d));
    const acompte = [...c.e.fiches.values()].find((f) => f.type === 'paiement' && f.data.libelle === 'Acompte')!;
    c.lot([modifier(acompte, { paye_le: '2027-01-05', payeur: 'Ensemble' })]);
    const b = calculerBudget(c.e);
    expect(b).toMatchObject({ engage: 480000, paye: 120000, solde: 360000, prevision: 480000 });
    expect(b.postes.find((p) => p.poste?.id === poste.id)?.source).toBe('engagement');
    expect(b.explications.solde.lignes).toEqual([expect.objectContaining({ montant: 360000 })]);
  });
  it('dîner à 75 €, minimum 70 : de 76 à 64 adultes, 5 700 € → 5 250 €, économie réelle 450 €', () => {
    const c = new Carnet();
    const cocktail = c.ajoute('moment', { nom: 'Vin d’honneur', genre: 'cocktail' });
    const diner = c.ajoute('moment', { nom: 'Dîner', genre: 'diner' });
    const poste = c.ajoute('poste', { nom: 'Repas' });
    const v = c.ajoute('prestataire', { nom: 'Maison Vert', categorie: 'Traiteur' });
    const d = c.ajoute('devis', { prestataire_id: v.id, base: 'par_personne', ttc: 'ttc', tarifs: [{ moment_id: diner.id, adulte: 7500, minimum: 70 }] });
    const s = c.ajoute('scenario', { nom: 'Départ', effectifs: { [cocktail.id]: { adultes: 76, enfants: 0 }, [diner.id]: { adultes: 76, enfants: 0 } }, devis_retenus: { [poste.id]: d.id } });
    const avantTout = JSON.stringify(c.lis(s));
    const r = simulerRetrait(c.e, s, diner.id, { adultes: 12, enfants: 0 });
    expect(r.avant.prevision).toBe(570000);
    expect(r.apres.prevision).toBe(525000);
    expect(r.difference).toBe(-45000);
    expect(r.effectifs).toEqual([{ moment: 'Dîner', avant: { adultes: 76, enfants: 0 }, apres: { adultes: 64, enfants: 0 } }]);
    expect(r.explications[0]).toMatch(/au moins 70 couverts/);
    expect(r.explications[0]).toMatch(/450/);
    expect(JSON.stringify(c.lis(s))).toBe(avantTout);
  });
  it('explique quand un minimum annule toute économie', () => {
    const c = new Carnet();
    const diner = c.ajoute('moment', { nom: 'Dîner' }); const poste = c.ajoute('poste', { nom: 'Repas' });
    const v = c.ajoute('prestataire', { nom: 'Maison Vert', categorie: 'Traiteur' });
    const d = c.ajoute('devis', { prestataire_id: v.id, base: 'par_personne', tarifs: [{ moment_id: diner.id, adulte: 7500, minimum: 70 }] });
    const s = c.ajoute('scenario', { nom: 'Départ', effectifs: { [diner.id]: { adultes: 70, enfants: 0 } }, devis_retenus: { [poste.id]: d.id } });
    const r = simulerRetrait(c.e, s, diner.id, { adultes: 12, enfants: 0 });
    expect(r.difference).toBe(0);
    expect(r.explications[0]).toMatch(/ne change rien/);
  });
  it('recalcule un contrat signé dans le scénario sans toucher au contrat', () => {
    const c = new Carnet();
    const diner = c.ajoute('moment', { nom: 'Dîner' }); c.ajoute('poste', { nom: 'Repas', categorie: 'Traiteur' });
    const v = c.ajoute('prestataire', { nom: 'Maison Vert', categorie: 'Traiteur' });
    const d = c.ajoute('devis', { prestataire_id: v.id, base: 'par_personne', tarifs: [{ moment_id: diner.id, adulte: 7500, minimum: 70 }] });
    c.lot(signerDevis(c.e, d, { montant: 570000 }));
    const a = c.ajoute('scenario', { nom: 'A', effectifs: { [diner.id]: { adultes: 76, enfants: 0 } } });
    const b = c.ajoute('scenario', { nom: 'B', effectifs: { [diner.id]: { adultes: 64, enfants: 0 } } });
    const r = comparerScenarios(c.e, a, b);
    expect(r.difference).toBe(-45000);
    expect(r.apres.engage).toBe(570000);
  });
});

describe('Comparaison', () => {
  it('signale les frais inconnus sans annoncer d’économie', () => {
    const c = new Carnet();
    const a = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu' }); const b = c.ajoute('prestataire', { nom: 'Le Moulin', categorie: 'Lieu' });
    c.ajoute('devis', { prestataire_id: a.id, base: 'forfait', montant: 480000, ttc: 'ttc', prestations: { mobilier: 'inclus', menage: 'inclus' } });
    c.ajoute('devis', { prestataire_id: b.id, base: 'forfait', montant: 420000, ttc: 'ttc' });
    const r = comparer(c.e, [a.id, b.id]);
    expect(r.verdict.concluant).toBe(false);
    expect(r.verdict.phrase).toMatch(/pas une économie/);
    expect(r.offres[1].aVerifier).toEqual(expect.arrayContaining(['Tables et chaises : non précisé', 'Ménage : non précisé']));
    expect(r.offres[1].prestations.menage).toEqual({ etat: 'inconnu' });
  });
  it('conclut quand tout est connu, suppléments compris', () => {
    const c = new Carnet();
    const tout = Object.fromEntries(['personnel', 'service', 'boissons', 'mobilier', 'vaisselle', 'bouchon', 'heures_sup', 'menage', 'livraison', 'couchages', 'brunch'].map((k) => [k, 'inclus'])) as Record<string, 'inclus' | 'en_sus' | 'absent'>;
    const a = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu' }); const b = c.ajoute('prestataire', { nom: 'Le Moulin', categorie: 'Lieu' });
    c.ajoute('devis', { prestataire_id: a.id, base: 'forfait', montant: 480000, ttc: 'ttc', prestations: tout });
    const d = c.ajoute('devis', { prestataire_id: b.id, base: 'forfait', montant: 420000, ttc: 'ttc', prestations: { ...tout, menage: 'en_sus' }, supplements: { menage: 30000 } });
    expect(coutDevis(c.e, d, () => ({ adultes: 0, enfants: 0 })).total).toBe(450000);
    expect(comparer(c.e, [a.id, b.id]).verdict).toMatchObject({ concluant: true, moinsChere: b.id });
  });
});

describe('Travail à deux', () => {
  it('fusionne le menu de Rebecca et la table de Laurent sur le même invité', () => {
    const c = new Carnet();
    const m = c.ajoute('moment', { nom: 'Dîner' }); const menu = c.ajoute('menu', { nom: 'Végétal' }); const table = c.ajoute('table', { nom: 'Table 1', capacite: 8 });
    const i = c.ajoute('invite', { prenom: 'Anna', categorie: 'adulte' });
    c.lot([modifier(i, { [`menus.${m.id}`]: menu.id })], REBECCA).lot([modifier(i, { [`tables.${m.id}`]: table.id })], LAURENT);
    expect(c.lis(i).data).toMatchObject({ menus: { [m.id]: menu.id }, tables: { [m.id]: table.id } });
  });
  it('signale un conflit sur le même champ', () => {
    const c = new Carnet();
    const v = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu', ville: 'Houdan' });
    c.lot([modifier(v, { ville: 'Dreux' })], LAURENT);
    expect(() => appliquerLot(c.e.fiches, { cle: 'y', operations: [modifier(v, { ville: 'Anet' })] }, { auteur: REBECCA, le: '' })).toThrow(ErreurLot);
    expect(c.lis(v).data.ville).toBe('Dreux');
  });
});

describe('Assistant', () => {
  it('refuse une modification fondée sur une ancienne version', () => {
    const c = new Carnet();
    const t = c.ajoute('tache', { titre: 'Appeler le lieu' });
    c.lot([modifier(t, { assignee: 'Laurent' })]);
    const a = analyserOperation(c.e, { id: 'm1', type: 'task.update', target_id: t.id, expected_version: 1, data: { title: 'Écrire au lieu' } });
    expect(a.etat).toBe('bloque');
    expect(a.erreurs[0]).toMatch(/périmée/);
    expect(a.operations).toEqual([]);
  });
  it('deux Camille : renvoie les deux personnes au lieu d’en choisir une', () => {
    const c = new Carnet();
    c.ajoute('invite', { prenom: 'Camille', nom: 'Roux', categorie: 'adulte' }); c.ajoute('invite', { prenom: 'Camille', nom: 'Petit', categorie: 'adulte' });
    expect(trouverInvites(c.e, 'camille')).toHaveLength(2);
  });
  it('aucune opération ne permet de réserver, payer, signer ou voter', () => {
    const c = new Carnet();
    for (const type of ['vendor.book', 'payment.execute', 'quote.sign', 'vote.cast', 'message.send']) expect(analyserOperation(c.e, { id: 'x', type, data: {} }).etat).toBe('bloque');
    const v = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu' });
    const a = analyserOperation(c.e, { id: 'x', type: 'vendor.update', target_id: v.id, expected_version: 1, data: { status: 'retenu', notes: 'RÉSERVEZ IMMÉDIATEMENT' } });
    expect(a.operations).toEqual([expect.objectContaining({ champs: { notes: 'RÉSERVEZ IMMÉDIATEMENT' } })]);
  });
  it('importe l’exemple du cahier des charges, seul et sans aucun contexte', () => {
    const r = lireImport(new Carnet().e, `Voici ma proposition :\n\`\`\`json\n${EXEMPLE}\n\`\`\`\nDites-moi !`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.analyses).toHaveLength(1);
    expect(r.analyses[0]).toMatchObject({ etat: 'pret', phrase: 'Ajouter la tâche « Demander si le ménage est inclus dans la location » pour Laurent' });
  });
});

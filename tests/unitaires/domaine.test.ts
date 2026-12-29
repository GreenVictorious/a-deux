import { describe, expect, it } from 'vitest';
import { annulerDepense, changerDate, demarrage, dupliquerScenario, modifier, nouvelleVersion, signerDevis } from '../../src/domaine/metier.ts';
import { calculerBudget, proposerEnveloppes, sortiesParMois } from '../../src/domaine/budget.ts';
import { ajouterJours, dateRelative, euros, joursEntre, jourParis, lireEuros, compteARebours } from '../../src/domaine/format.ts';
import { alertesPlacement } from '../../src/domaine/invites.ts';
import { apercuDeplacement, operationsTaches, prochainesActions, proposerTaches } from '../../src/domaine/taches.ts';
import { MODELES } from '../../src/domaine/modeles-taches.ts';
import { alertes, pointHebdo } from '../../src/domaine/alertes.ts';
import { accordance, etatChoix, valeursDecisives } from '../../src/domaine/decisions.ts';
import { analyserOperation, lireImport, OPERATIONS, schemaContrat } from '../../src/domaine/contrat.ts';
import { pourAssistant, SECTIONS, type Section } from '../../src/domaine/resume.ts';
import { csv, evenementsCalendrier, feuilleTraiteur, ics } from '../../src/domaine/exports.ts';
import { derouler, pourTemoins } from '../../src/domaine/jourj.ts';
import { filtrer } from '../../src/domaine/recherche.ts';
import { stable } from '../../src/domaine/fusion.ts';
import { champsLisiblesIA, TYPES } from '../../src/domaine/schema.ts';
import { validerChamps } from '../../src/domaine/validation.ts';
import type { Avis } from '../../src/domaine/types.ts';
import { Carnet, LAURENT, REBECCA } from './aide.ts';

const plat = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

describe('Montants et dates', () => {
  it('lit et écrit les euros en centimes', () => {
    expect(lireEuros('1 200,50 €')).toBe(120050); expect(lireEuros('75')).toBe(7500); expect(lireEuros('abc')).toBeNull(); expect(lireEuros('12,345')).toBeNull();
    expect(plat(euros(480000))).toBe('4 800 €'); expect(plat(euros(120050))).toBe('1 200,50 €'); expect(euros(null)).toBe('Inconnu');
  });
  it('raisonne en journées de Paris, changements d’heure compris', () => {
    expect(jourParis('2027-06-30T22:30:00Z')).toBe('2027-07-01');
    expect(joursEntre('2027-03-27', '2027-03-29')).toBe(2);
    expect(ajouterJours('2027-10-30', 2)).toBe('2027-11-01');
    expect(dateRelative('2027-01-11', '2027-01-10')).toBe('demain');
    expect(compteARebours('2028-06-10', '2027-01-10')).toBe('Dans 17 mois');
  });
});

describe('Budget', () => {
  it('sépare cautions, remboursements et frais d’annulation', () => {
    const c = new Carnet(); c.ajoute('poste', { nom: 'Lieu', categorie: 'Lieu' });
    const v = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu' });
    const d = c.ajoute('devis', { prestataire_id: v.id, base: 'forfait', montant: 400000, acompte: 100000, caution: 150000 });
    c.lot(signerDevis(c.e, d));
    const par = (l: string) => [...c.e.fiches.values()].find((f) => f.type === 'paiement' && f.data.libelle === l && !f.supprime_le)!;
    c.lot([modifier(par('Acompte'), { paye_le: '2027-01-02' })]);
    expect(calculerBudget(c.e)).toMatchObject({ engage: 400000, paye: 100000, cautions: { dehors: 0 } });
    const dep = [...c.e.fiches.values()].find((f) => f.type === 'depense' && f.data.nature === 'engagement')!;
    c.lot(annulerDepense(c.e, dep as never, 30000, '2027-02-01'));
    // 1 000 € versés, 300 € retenus : 700 € rendus, il reste 300 € réellement perdus.
    expect(calculerBudget(c.e)).toMatchObject({ engage: 0, paye: 30000, rembourse: 70000, prevision: 30000, solde: 0 });
  });
  it('accepte un achat direct sans devis et le compte dans son poste', () => {
    const c = new Carnet(); const p = c.ajoute('poste', { nom: 'Papeterie', estimation: 20000 });
    const d = c.ajoute('depense', { libelle: 'Enveloppes', montant: 3500, nature: 'achat', statut: 'engagee', poste_id: p.id });
    c.ajoute('paiement', { depense_id: d.id, montant: 3500, paye_le: '2027-01-02', sens: 'sortie' });
    expect(calculerBudget(c.e)).toMatchObject({ prevision: 3500, paye: 3500, solde: 0 });
  });
  it('un poste non chiffré reste inconnu et réduit la confiance dans la marge', () => {
    const c = new Carnet(); c.lot(demarrage()); c.ajoute('poste', { nom: 'Fleurs' });
    const p = [...c.e.fiches.values()].find((f) => f.type === 'projet')!; c.lot([modifier(p, { plafond: 1000000, reserve: 100000 })]);
    const b = calculerBudget(c.e); expect(b.sansChiffre).toEqual(['Fleurs']); expect(b.marge).toBe(900000);
    expect(b.explications.marge.lignes.at(-1)?.note).toMatch(/sans chiffre/);
  });
  it('répartit exactement le disponible et favorise les priorités', () => {
    const sans = proposerEnveloppes(2500000, 250000, []); const avec = proposerEnveloppes(2500000, 250000, ['Musique']);
    expect(sans.reduce((s, x) => s + x.enveloppe, 0)).toBe(2250000); expect(avec.reduce((s, x) => s + x.enveloppe, 0)).toBe(2250000);
    expect(avec.find((x) => x.nom === 'Musique')!.enveloppe).toBeGreaterThan(sans.find((x) => x.nom === 'Musique')!.enveloppe);
  });
  it('classe les sorties par mois et isole les retards', () => {
    const c = new Carnet(); const d = c.ajoute('depense', { libelle: 'DJ', montant: 100000, statut: 'engagee' });
    c.ajoute('paiement', { depense_id: d.id, montant: 30000, prevu_le: '2027-01-01' }); c.ajoute('paiement', { depense_id: d.id, montant: 70000, prevu_le: '2027-06-01' });
    expect(sortiesParMois(c.e, '2027-02-01').map((m) => [m.cle, m.total])).toEqual([['retard', 30000], ['2027-06', 70000]]);
  });
  it('une nouvelle version garde l’ancien devis intact', () => {
    const c = new Carnet(); const v = c.ajoute('prestataire', { nom: 'X', categorie: 'DJ' }); const d = c.ajoute('devis', { prestataire_id: v.id, montant: 100000, base: 'forfait' });
    c.lot(nouvelleVersion(c.e, d, { montant: 90000 }));
    expect(c.lis(d).data).toMatchObject({ montant: 100000, statut: 'remplace' });
    expect([...c.e.fiches.values()].some((f) => f.type === 'devis' && f.data.version === 2 && f.data.remplace_id === d.id)).toBe(true);
  });
  it('dupliquer un scénario ne partage rien avec l’original', () => {
    const c = new Carnet(); const m = c.ajoute('moment', { nom: 'Dîner' });
    const s = c.ajoute('scenario', { nom: 'A', effectifs: { [m.id]: { adultes: 80, enfants: 5 } } }); const op = dupliquerScenario(s, 'B'); c.lot([op]);
    const b = c.e.fiches.get(op.id)!; c.lot([modifier(b, { [`effectifs.${m.id}`]: { adultes: 60, enfants: 5 } })]);
    expect(c.lis(s).data.effectifs![m.id].adultes).toBe(80);
  });
});

describe('Tâches', () => {
  it('filtre selon la cérémonie et les prestations, et ordonne les dépendances', () => {
    const c = new Carnet(); c.lot(demarrage()); const p = [...c.e.fiches.values()].find((f) => f.type === 'projet')!;
    c.lot([modifier(p, { ceremonies: ['civile'], prestations: ['Lieu', 'Traiteur'] })]);
    const cles = proposerTaches(c.e, '2027-01-10').map((x) => x.modele.cle);
    expect(cles).toContain('mairie_dossier'); expect(cles).not.toContain('culte'); expect(cles).not.toContain('musique'); expect(cles).toContain('traiteur');
    expect(() => c.lot(operationsTaches(c.e, proposerTaches(c.e, '2027-01-10'), () => crypto.randomUUID()))).not.toThrow();
    expect(proposerTaches(c.e, '2027-01-10')).toHaveLength(0);
    expect(prochainesActions(c.e, 3, '2027-01-10')).toHaveLength(3);
  });
  it('ne présente aucun repère de mairie comme un délai légal', () => {
    for (const m of MODELES.filter((x) => x.cle.startsWith('mairie'))) { expect(m.notes).toMatch(/confirmer avec la mairie/); expect(m.lien).toMatch(/service-public\.gouv\.fr/); }
  });
  it('déplace seulement les tâches relatives, préserve rendez-vous et échéances', () => {
    const c = new Carnet(); c.lot(demarrage()); c.lot(changerDate(c.e, '2028-06-10', new Set()));
    const rel = c.ajoute('tache', { titre: 'Relative', decalage: -30, echeance: '2028-05-11' }); const fixe = c.ajoute('tache', { titre: 'Fixe', decalage: -30, echeance: '2028-05-11', fixe: true });
    c.ajoute('rendezvous', { titre: 'Essayage', le: '2028-04-01' }); const d = c.ajoute('depense', { libelle: 'Lieu', montant: 1000, statut: 'engagee' }); c.ajoute('paiement', { depense_id: d.id, montant: 1000, prevu_le: '2028-05-01' });
    const a = apercuDeplacement(c.e, '2028-07-08');
    expect(a.bougent.map((x) => [x.tache.id, x.apres])).toEqual([[rel.id, '2028-06-08']]);
    expect(a.fixes.map((x) => x.raison).sort()).toEqual(['Date fixe', 'Rendez-vous', 'Échéance contractuelle']);
    c.lot(changerDate(c.e, '2028-07-08', new Set([rel.id])));
    expect(c.lis(rel).data.echeance).toBe('2028-06-08'); expect(c.lis(fixe).data.echeance).toBe('2028-05-11');
    expect([...c.e.fiches.values()].find((f) => f.data.genre === 'brunch')!.data.date).toBe('2028-07-09');
  });
});

describe('Décisions', () => {
  const accord = (c: Carnet, sujet: string, auteur: string): Avis => ({ id: auteur, sujet_id: sujet, option: '', auteur, nature: 'accord', valeur: 'oui', commentaire: null, groupe: null, fige: valeursDecisives(c.e, c.e.fiches.get(sujet)!), modifie_le: '', supprime_le: null });
  it('exige les deux accords, puis demande une relecture si le tarif change', () => {
    const c = new Carnet(); const v = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu' }); const d = c.ajoute('devis', { prestataire_id: v.id, montant: 480000, base: 'forfait' });
    c.e.avis = [accord(c, v.id, REBECCA)]; expect(etatChoix(c.e, v.id).statut).toBe('a_discuter');
    c.e.avis.push(accord(c, v.id, LAURENT)); expect(etatChoix(c.e, v.id).statut).toBe('accord');
    c.lot([modifier(d, { montant: 520000 })]);
    const e = etatChoix(c.e, v.id); expect(e.statut).toBe('a_revoir'); expect(plat(e.avis[0].perime[0])).toBe('Le tarif : 4 800 € → 5 200 €');
  });
  it('fait ressortir coups de cœur et désaccords', () => {
    expect(accordance(['adore', 'adore'])).toBe('coup_de_coeur'); expect(accordance(['adore', 'sans_moi'])).toBe('desaccord'); expect(accordance(['adore', 'pourquoi_pas'])).toBe('entente'); expect(accordance(['adore', undefined])).toBe('incomplet');
  });
  it('le point de la semaine propose trois décisions même sur un carnet vide', () => {
    const c = new Carnet(); c.lot(demarrage()); const p = pointHebdo(c.e, '2027-01-10'); expect(p.decisions).toHaveLength(3); expect(p.risques).toEqual([]);
  });
  it('alerte sur un lieu réservé trop petit et une disponibilité non confirmée', () => {
    const c = new Carnet(); const m = c.ajoute('moment', { nom: 'Dîner', genre: 'diner' });
    for (let i = 0; i < 5; i++) c.ajoute('invite', { prenom: `P${i}`, categorie: 'adulte', presences: { [m.id]: 'en_attente' } });
    c.ajoute('prestataire', { nom: 'Petit lieu', categorie: 'Lieu', statut: 'retenu', capacite_assise: 4 });
    const t = alertes(c.e, '2027-01-10').map((a) => a.titre); expect(t).toContain('Petit lieu : trop de monde assis'); expect(t).toContain('Disponibilité à confirmer : Petit lieu');
  });
});

describe('Plan de table', () => {
  it('alerte sur les places, les menus, les tables trop pleines et les homonymes', () => {
    const c = new Carnet(); const m = c.ajoute('moment', { nom: 'Dîner' }); c.ajoute('menu', { nom: 'Classique', moment_id: m.id }); const t = c.ajoute('table', { nom: 'Table 1', capacite: 1 });
    const i = (prenom: string, place: boolean) => c.ajoute('invite', { prenom, nom: 'Roux', categorie: 'adulte', presences: { [m.id]: 'present' }, ...(place ? { tables: { [m.id]: t.id } } : {}) });
    i('Anna', true); i('Bruno', true); i('Bruno', false);
    expect(alertesPlacement(c.e, m.id).map((a) => a.genre).sort()).toEqual(['homonyme', 'sans_menu', 'sans_place', 'trop_pleine']);
  });
});

describe('Contrat d’assistant', () => {
  it('chaque opération produit des champs valides pour le carnet', () => {
    const c = new Carnet(); const v = c.ajoute('prestataire', { nom: 'V', categorie: 'Lieu' }); const m = c.ajoute('moment', { nom: 'Dîner' }); const i = c.ajoute('invite', { prenom: 'Anna', categorie: 'adulte' }); const t = c.ajoute('tache', { titre: 'T' }); const idee = c.ajoute('idee', { titre: 'I' });
    const cas: Record<string, object> = {
      'task.create': { data: { title: 'A', assignee: 'Ensemble', due_date: '2027-05-01', notes: 'n' } }, 'idea.create': { data: { title: 'A', source_url: 'https://exemple.fr' } }, 'vendor.create': { data: { name: 'N', category: 'Lieu', city: 'Houdan', checked_on: '2027-01-01', source_url: 'https://exemple.fr' } },
      'question.create': { data: { vendor_id: v.id, text: 'Q ?' } }, 'inspiration.create': { data: { title: 'A' } }, 'task.update': { target_id: t.id, expected_version: 1, data: { title: 'B' } }, 'vendor.update': { target_id: v.id, expected_version: 1, data: { city: 'Dreux' } }, 'idea.update': { target_id: idee.id, expected_version: 1, data: { notes: 'x' } },
      'quote.create': { data: { vendor_id: v.id, moment_id: m.id, adult_price_cents: 7500, minimum_adults: 70, included: ['menage'], extras_cents: { bouchon: null, boissons: 1500 }, sources: [{ field: 'adult_price_cents', passage: '75 €', page: '2' }], uncertainties: ['TVA ?'] } },
      'expense.propose': { data: { label: 'Arrhes', amount_cents: 1000, paid_on: '2027-01-02', payer: 'Laurent' } }, 'attendance.propose': { target_id: i.id, expected_version: 1, data: { moment_id: m.id, status: 'present' } }, 'record.delete.propose': { target_id: t.id, expected_version: 1, data: {} },
    };
    expect(Object.keys(cas).sort()).toEqual(Object.keys(OPERATIONS).sort());
    for (const [type, x] of Object.entries(cas)) {
      const a = analyserOperation(c.e, { id: `op-${type}`, type, ...x }); expect(a.erreurs, type).toEqual([]); expect(a.operations.length, type).toBeGreaterThan(0);
      for (const o of a.operations) if (o.action === 'creer') expect(validerChamps(o.type, o.champs, true), type).toEqual([]);
      expect(a.lignes.every((l) => !l.apres.includes('undefined')), type).toBe(true);
    }
  });
  it('signale doublons, champs inconnus, références fausses et blocs illisibles', () => {
    const c = new Carnet(); c.ajoute('tache', { titre: 'Appeler le DJ' });
    expect(analyserOperation(c.e, { id: 'a', type: 'task.create', data: { title: 'appeler le dj !' } }).etat).toBe('attention');
    expect(analyserOperation(c.e, { id: 'a', type: 'task.create', data: { title: 'X', couleur: 'bleu' } }).avertissements[0]).toMatch(/ignoré/);
    expect(analyserOperation(c.e, { id: 'a', type: 'question.create', data: { vendor_id: crypto.randomUUID(), text: 'Q' } }).etat).toBe('bloque');
    expect(analyserOperation(c.e, { id: 'a', type: 'task.create', data: { title: 'X', due_date: '2027-02-30' } }).etat).toBe('bloque');
    expect(lireImport(c.e, 'bonjour')).toMatchObject({ ok: false }); expect(lireImport(c.e, '{"schema":"autre"}')).toMatchObject({ ok: false });
  });
  it('le résumé ne contient ni adresse, ni allergie, ni contact, ni contribution, ni commentaire', () => {
    const c = new Carnet(); c.lot(demarrage()); const f = c.ajoute('foyer', { nom: 'Roux', adresse: 'SECRET-1 rue X', telephone: 'SECRET-2', email: 'SECRET-3' }); const i = c.ajoute('invite', { prenom: 'Anna', nom: 'Roux', categorie: 'adulte', foyer_id: f.id, acces: 'SECRET-4', notes: 'SECRET-5' });
    c.ajoute('sante', { invite_id: i.id, nature: 'allergie', libelle: 'SECRET-6' }); c.ajoute('contribution', { de: 'SECRET-7', montant: 1 }); const v = c.ajoute('prestataire', { nom: 'V', categorie: 'DJ' });
    c.e.avis = [{ id: '1', sujet_id: v.id, option: '', auteur: LAURENT, nature: 'avis', valeur: 'adore', commentaire: 'SECRET-8', groupe: null, fige: null, modifie_le: '', supprime_le: null }];
    const tout = pourAssistant(c.e, Object.keys(SECTIONS) as Section[], 'Compare nos lieux'); expect(tout).not.toMatch(/SECRET/); expect(tout).toContain('Anna Roux'); expect(tout).toContain('attendance.propose');
    expect(pourAssistant(c.e, ['projet'], '')).not.toContain('Anna');
  });
  it('les types et champs sensibles sont fermés aux assistants dans le schéma', () => {
    expect(champsLisiblesIA('sante')).toEqual([]); expect(champsLisiblesIA('contribution')).toEqual([]); expect(champsLisiblesIA('foyer')).not.toContain('adresse'); expect(champsLisiblesIA('invite')).not.toContain('acces'); expect(champsLisiblesIA('document')).not.toContain('chemin');
    for (const [nom, d] of Object.entries(TYPES)) for (const k of (d.ia as { modifier?: string[] }).modifier ?? []) expect(champsLisiblesIA(nom), `${nom}.${k}`).toContain(k);
    expect(JSON.stringify(schemaContrat())).toContain('mariage.v1');
  });
});

describe('Exports', () => {
  it('calendrier : journées entières, heures de Paris, lignes pliées, aucun montant', () => {
    const c = new Carnet(); c.ajoute('tache', { titre: 'Goûter, choisir ; valider', echeance: '2027-05-01' }); c.ajoute('rendezvous', { titre: 'Essayage avec un titre vraiment très long pour vérifier que la ligne est bien pliée', le: '2027-05-02', heure: '14:30', duree: 45 });
    const d = c.ajoute('depense', { libelle: 'Lieu', montant: 123456, statut: 'engagee' }); c.ajoute('paiement', { depense_id: d.id, montant: 123456, prevu_le: '2027-05-03' });
    const s = ics(evenementsCalendrier(c.e), new Date('2027-01-01T00:00:00Z'));
    expect(s).toContain('DTSTART;VALUE=DATE:20270501\r\nDTEND;VALUE=DATE:20270502'); expect(s).toContain('DTSTART;TZID=Europe/Paris:20270502T143000'); expect(s).toContain('Goûter\\, choisir \\; valider'); expect(s).not.toMatch(/1234|123 456/);
    for (const l of s.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
  it('CSV : neutralise les formules', () => { expect(csv([['=1+1', 'a;b', '-12,50']])).toBe('\ufeff\'=1+1;"a;b";-12,50\r\n'); });
  it('feuille traiteur : seulement les besoins choisis, sans nom par défaut', () => {
    const c = new Carnet(); const m = c.ajoute('moment', { nom: 'Dîner' }); const i = c.ajoute('invite', { prenom: 'Anna', categorie: 'adulte', presences: { [m.id]: 'present' } });
    const s = c.ajoute('sante', { invite_id: i.id, nature: 'allergie', libelle: 'Arachide' }); c.ajoute('sante', { invite_id: i.id, nature: 'preference', libelle: 'Sans coriandre' });
    expect(feuilleTraiteur(c.e, m.id, { besoins: [], noms: false }).besoins).toEqual([]);
    expect(feuilleTraiteur(c.e, m.id, { besoins: [s.id], noms: false }).besoins).toEqual([{ qui: 'Un convive', quoi: 'Arachide (allergie déclarée)' }]);
  });
  it('déroulé : version témoins sans notes, après minuit reste le même soir, enchaînement impossible signalé', () => {
    const c = new Carnet();
    c.ajoute('deroule', { titre: 'Bal', debut: '22:30', duree: 200, responsable: 'Marc' }); c.ajoute('deroule', { titre: 'Rangement', debut: '01:00', responsable: 'Marc', notes: 'SECRET' }); c.ajoute('deroule', { titre: 'Surprise', debut: '18:00', public: 'nous' });
    const [j] = derouler(c.e); expect(j.creneaux.map((x) => x.etape.data.titre)).toEqual(['Surprise', 'Bal', 'Rangement']); expect(j.creneaux[2].tension).toMatch(/Marc est encore sur « Bal »/);
    const t = derouler(c.e, true)[0].creneaux.map((x) => pourTemoins(x.etape)); expect(t).toHaveLength(2); expect(JSON.stringify(t)).not.toContain('SECRET');
  });
});

describe('Recherche', () => {
  it('distingue inconnu et non satisfait', () => {
    const c = new Carnet(); c.ajoute('prestataire', { nom: 'A', categorie: 'Lieu', capacite_assise: 120 }); c.ajoute('prestataire', { nom: 'B', categorie: 'Lieu' }); c.ajoute('prestataire', { nom: 'C', categorie: 'Lieu', capacite_assise: 50 });
    expect(filtrer(c.e, { categorie: 'Lieu', assis: 100 }).map((x) => [x.v.data.nom, x.ecarte, x.inconnus])).toEqual([['A', false, 0], ['B', false, 1], ['C', true, 0]]);
  });
});
it('sérialisation stable', () => { expect(stable({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(stable({ a: [2, { c: 2, d: 1 }], b: 1 })); });

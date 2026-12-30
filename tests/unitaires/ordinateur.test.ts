/** À deux devant le même écran : chacun répond avec son propre compte, et l'on retrouve tout en quelques lettres. */
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { arrivees } from '../../src/domaine/alertes.ts';
import { attendentMonAvis, attendentUnAvis } from '../../src/domaine/decisions.ts';
import { trouver } from '../../src/domaine/trouver.ts';
import type { Avis, EntreeJournal } from '../../src/domaine/types.ts';
import { accueillir, agir, donnerAccord, donnerAvis, etatCourant, fermer, laisser, ouvrir, synchroniser, toutEstParti } from '../../src/donnees/carnet.ts';
import { ErreurServeur, type Transport } from '../../src/donnees/transport.ts';
import { creer } from '../../src/domaine/metier.ts';
import { Carnet, LAURENT, REBECCA } from './aide.ts';

const avis = (sujet_id: string, auteur: string, valeur: Avis['valeur']): Avis => ({ id: `${sujet_id}-${auteur}`, sujet_id, option: '', auteur, nature: 'avis', valeur, commentaire: null, groupe: null, fige: null, modifie_le: '2027-01-10T10:00:00Z', supprime_le: null, seq: 1 } as Avis);
/** Un serveur minuscule : il note seulement quel compte a demandé quoi. */
const essai = () => {
  const recus: { qui: string; nom: string; args: Record<string, unknown> }[] = []; const coupes = new Set<string>(); let seq = 1;
  const t = (moi: string): Transport => ({
    genre: 'supabase', moi, email: '', synchroniser: async () => ({ espace: { id: 'e', nom: 'Essai', seq }, membres: [{ user_id: REBECCA, profil: 'Rebecca', encre: '#C2452D', vu_seq: 0 }, { user_id: LAURENT, profil: 'Laurent', encre: '#2B4A9B', vu_seq: 0 }], fiches: [], avis: [], devoilements: [], journal: [], propositions: [], seq } as never),
    rpc: async (nom, args) => { if (coupes.has(moi)) throw new ErreurServeur('Pas de réseau', true); recus.push({ qui: moi, nom, args }); seq++; return (nom === 'appliquer_lots' ? (args.p_lots as { cle: string }[]).map((l) => ({ cle: l.cle, statut: 'applique' })) : null) as never; },
    api: async () => null as never, deposer: async () => undefined, telecharger: async () => new Blob(), retirer: async () => undefined, ecouter: () => () => undefined, deconnecter: async () => undefined,
  });
  return { recus, coupes, t };
};
const attendre = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); expect(f()).toBe(true); };
// Le peu de navigateur dont le carnet a besoin.
const ecouteurs = new EventTarget(); vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' })); vi.stubGlobal('navigator', { onLine: true });
vi.stubGlobal('addEventListener', ecouteurs.addEventListener.bind(ecouteurs)); vi.stubGlobal('removeEventListener', ecouteurs.removeEventListener.bind(ecouteurs));
afterEach(() => fermer());

describe('Chacun son compte', () => {
  it('l’avis de Rebecca part par le compte de Rebecca, celui de Laurent par le sien', async () => {
    const s = essai(); await ouvrir(s.t(LAURENT)); await synchroniser(); await accueillir(s.t(REBECCA));
    donnerAvis('lieu', 'adore', { qui: REBECCA }); donnerAvis('lieu', 'sans_moi'); donnerAccord('lieu', '', REBECCA); await attendre(toutEstParti);
    expect(s.recus.filter((x) => x.nom === 'donner_avis').map((x) => [x.qui, x.args.p_nature, x.args.p_valeur])).toEqual([[REBECCA, 'avis', 'adore'], [LAURENT, 'avis', 'sans_moi'], [REBECCA, 'accord', 'oui']]);
  });
  it('si la connexion de Rebecca manque, son avis attend : jamais il ne part au nom de Laurent', async () => {
    const s = essai(); await ouvrir(s.t(LAURENT)); await synchroniser(); await accueillir(s.t(REBECCA)); s.coupes.add(REBECCA);
    donnerAvis('moulin', 'adore', { qui: REBECCA }); expect(etatCourant().avis.filter((x) => x.sujet_id === 'moulin').map((a) => [a.auteur, a.valeur])).toEqual([[REBECCA, 'adore']]); await new Promise((r) => setTimeout(r, 120));
    expect(s.recus.filter((x) => x.nom === 'donner_avis')).toEqual([]); expect(toutEstParti()).toBe(false);
    await laisser(); agir([creer('tache', { titre: 'Écrire au traiteur' })]); await attendre(() => s.recus.some((x) => x.nom === 'appliquer_lots'));
    expect(s.recus.filter((x) => x.nom === 'donner_avis')).toEqual([]);
  });
});

describe('Ce qui attend un avis', () => {
  it('seul, on voit ce qui attend le sien ; à deux, ce qui attend l’un ou l’autre, une seule fois', () => {
    const c = new Carnet(); const a = c.ajoute('prestataire', { nom: 'La Grange', categorie: 'Lieu' }); const b = c.ajoute('prestataire', { nom: 'Le Moulin', categorie: 'Lieu' }); const d = c.ajoute('prestataire', { nom: 'Le Clos', categorie: 'Lieu' });
    c.e = { ...c.e, avis: [avis(a.id, LAURENT, 'adore'), avis(b.id, REBECCA, 'adore'), avis(d.id, REBECCA, 'adore'), avis(d.id, LAURENT, 'adore')] };
    expect(attendentMonAvis(c.e).map((x) => x.f.id)).toEqual([a.id]); expect(attendentUnAvis(c.e, null).map((x) => x.f.id)).toEqual([a.id]);
    expect(attendentUnAvis(c.e, LAURENT).map((x) => x.f.id).sort()).toEqual([a.id, b.id].sort());
  });
});

describe('Trouver', () => {
  const c = new Carnet(); const f = c.ajoute('foyer', { nom: 'Famille Éloy' }); c.ajoute('invite', { prenom: 'Hélène', nom: 'Éloy', categorie: 'adulte', foyer_id: f.id }); c.ajoute('prestataire', { nom: 'L’Orangerie', categorie: 'Lieu', ville: 'Bréval' }); c.ajoute('tache', { titre: 'Appeler l’orangerie', statut: 'a_faire' });
  const pages = [{ cle: 'page-budget', titre: 'Budget', detail: 'Page', lien: '#/budget' }]; const noms = (q: string) => trouver(c.e, q, pages).map((x) => x.titre);
  it('sans accents ni majuscules, par nom, foyer ou ville', () => {
    expect(noms('helene')).toEqual(['Hélène Éloy']); expect(noms('ELOY')).toContain('Famille Éloy'); expect(noms('breval')).toEqual(['L’Orangerie']); expect(noms('budg')).toEqual(['Budget']);
  });
  it('tous les mots doivent y être, et rien ne sort tant qu’on n’a rien tapé', () => { expect(noms('helene breval')).toEqual([]); expect(noms('  ')).toEqual([]); expect(noms('orangerie').length).toBe(2); });
  it('une fiche supprimée ne se retrouve plus', () => { const x = new Carnet(); const t = x.ajoute('tache', { titre: 'Provisoire' }); x.lot([{ action: 'supprimer', id: t.id } as never]); expect(trouver(x.e, 'provisoire')).toEqual([]); });
});

describe('Ce que l’autre vient de faire', () => {
  const c = new Carnet(); const t = c.ajoute('tache', { titre: 'Appeler le traiteur' }); const v = c.ajoute('prestataire', { nom: 'Le Moulin', categorie: 'Lieu' });
  const j = (seq: number, auteur: string, f: { id: string; type: string }, o: Partial<EntreeJournal> = {}) => ({ id: seq, seq, lot: `l${seq}`, fiche_id: f.id, type: f.type, action: 'creer', changements: {}, auteur, canal: 'app', le: '2027-01-10T10:00:00Z', ...o }) as EntreeJournal;
  it('se dit en une phrase, avec le bon lien, et jamais pour ses propres gestes', () => {
    const e = { ...c.e, journal: [j(5, LAURENT, t), j(6, REBECCA, v)] };
    expect(arrivees(e, 4)).toEqual({ texte: 'Laurent a ajouté « Appeler le traiteur »', lien: `#/taches/${t.id}` }); expect(arrivees(e, 5)).toBeNull();
  });
  it('plusieurs gestes tiennent en un seul mot, qui mène à Aujourd’hui', () => {
    expect(arrivees({ ...c.e, journal: [j(5, LAURENT, t), j(6, LAURENT, v)] }, 4)).toEqual({ texte: 'Laurent a ajouté « Le Moulin », et 1 autre changement', lien: '#/' });
  });
  it('rien si l’autre est assis ici, sauf ce que fait un assistant', () => {
    const e = { ...c.e, journal: [j(5, LAURENT, t)] }; expect(arrivees(e, 4, LAURENT)).toBeNull();
    expect(arrivees({ ...e, journal: [j(5, REBECCA, t, { canal: 'assistant', client: 'Claude' } as never)] }, 4)?.texte).toBe('Claude, pour Rebecca, a ajouté « Appeler le traiteur »');
  });
});

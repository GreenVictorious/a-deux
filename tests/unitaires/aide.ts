import { appliquerLot } from '../../src/domaine/fusion.ts';
import { etatVide, type Etat, type Fiche, type Operation } from '../../src/domaine/types.ts';
import type { TypeFiche } from '../../src/domaine/schema.ts';
import { creer } from '../../src/domaine/metier.ts';
import type { Donnees } from '../../src/domaine/schema.ts';

export const REBECCA = '00000000-0000-4000-8000-00000000000a';
export const LAURENT = '00000000-0000-4000-8000-00000000000b';

/** Un carnet en mémoire, qui suit les mêmes règles que le serveur. */
export class Carnet {
  e: Etat;
  constructor() {
    this.e = etatVide(REBECCA);
    this.e.espace = { id: 'e', nom: 'Test', seq: 1 };
    this.e.membres = [{ user_id: REBECCA, profil: 'Rebecca', encre: '#C2452D', vu_seq: 0 }, { user_id: LAURENT, profil: 'Laurent', encre: '#2B4A9B', vu_seq: 0 }];
  }
  lot(ops: Operation[], auteur = REBECCA) {
    const r = appliquerLot(this.e.fiches, { cle: 'x', operations: ops }, { auteur, le: '2027-01-10T10:00:00Z' });
    this.e = { ...this.e, fiches: r.fiches };
    return this;
  }
  ajoute<T extends TypeFiche>(type: T, champs: Donnees<T>): Fiche<T> {
    const op = creer(type, champs);
    this.lot([op]);
    return this.e.fiches.get(op.id) as unknown as Fiche<T>;
  }
  lis<T extends TypeFiche>(f: Fiche<T>): Fiche<T> { return this.e.fiches.get(f.id) as unknown as Fiche<T>; }
}

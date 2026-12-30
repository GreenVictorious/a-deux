/** Retrouver n'importe quoi dans le carnet en quelques lettres. Tout se passe sur l'appareil. */
import { lienFiche, nomFiche } from './decisions.ts';
import { cleTexte, dateMoyenne, euros } from './format.ts';
import { definition } from './schema.ts';
import { fiche, type Etat, type FicheBrute } from './types.ts';

export type Trouvaille = { cle: string; titre: string; detail: string; lien: string };
const CHERCHABLES = ['prestataire', 'invite', 'foyer', 'tache', 'decision', 'depense', 'devis', 'rendezvous', 'planche', 'inspiration', 'menu', 'table', 'document', 'idee', 'deroule', 'moment'];
const detailDe = (e: Etat, f: FicheBrute): string => {
  const d = f.data as Record<string, any>; const genre = f.type === 'prestataire' ? d.categorie : definition(f.type)?.l;
  const plus = f.type === 'invite' ? fiche(e, 'foyer', d.foyer_id)?.data.nom : f.type === 'prestataire' ? d.ville : f.type === 'depense' ? euros(d.montant) : f.type === 'tache' ? (d.echeance ? dateMoyenne(d.echeance) : null) : f.type === 'rendezvous' ? dateMoyenne(d.le) : null;
  return [genre, plus].filter(Boolean).join(' · ');
};
/** Chaque mot tapé doit se retrouver dans le nom ou son détail. Un début de nom passe devant, un début de mot ensuite. */
export function trouver(e: Etat, q: string, pages: Trouvaille[] = [], max = 12): Trouvaille[] {
  const mots = cleTexte(q).split(/\s+/).filter(Boolean); if (!mots.length) return [];
  const noter = (t: Trouvaille, rang: number) => {
    const nom = cleTexte(t.titre); const tout = `${nom} ${cleTexte(t.detail)}`; if (!mots.every((m) => tout.includes(m))) return null;
    const m = mots[0]; const place = nom.startsWith(m) ? 0 : ` ${nom}`.includes(` ${m}`) ? 1 : nom.includes(m) ? 2 : 3; return { t, n: place * 100 + rang };
  };
  const fiches = [...e.fiches.values()].filter((f) => !f.supprime_le && CHERCHABLES.includes(f.type));
  return [...pages.map((p) => noter(p, 50)), ...fiches.map((f) => noter({ cle: f.id, titre: nomFiche(e, f), detail: detailDe(e, f), lien: lienFiche(f) }, CHERCHABLES.indexOf(f.type) + (f.data.statut === 'faite' || f.data.statut === 'ecarte' || f.data.close ? 60 : 0)))]
    .filter((x) => x !== null).sort((a, b) => a.n - b.n || a.t.titre.localeCompare(b.t.titre, 'fr')).slice(0, max).map((x) => x.t);
}

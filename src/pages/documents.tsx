import { useState } from 'react';
import { FileText, Search, Trash2 } from 'lucide-react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { lienFiche, nomFiche } from '../domaine/decisions.ts';
import { cleTexte, dateCourte } from '../domaine/format.ts';
import { supprimer } from '../domaine/metier.ts';
import { TYPES } from '../domaine/schema.ts';
import { fiche, toutes } from '../domaine/types.ts';
import { Bouton, Choisir, Feuille, Ligne, Liste, Page, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { ajouterFichier, BoutonFichier, estImage, ouvrirDocument, Photo } from '../ui/pieces.tsx';

const NOMS = TYPES.document.champs.categorie.valeurs;
export function Documents() {
  const e = useEtat(); const [c, choisir] = useState<string>('tous'); const [q, chercher] = useState(''); const [ouvert, ouvrir] = useState<string | null>(null);
  const l = toutes(e, 'document').slice().sort((a, b) => b.cree_le.localeCompare(a.cree_le)); const cats = Object.entries(NOMS).filter(([k]) => l.some((d) => (d.data.categorie ?? 'autre') === k));
  const lie = (id?: string) => { const f = id ? e.fiches.get(id) : undefined; return f && !f.supprime_le ? f : undefined; };
  const vus = l.filter((d) => (c === 'tous' ? true : (d.data.categorie ?? 'autre') === c) && (!q || cleTexte(`${d.data.nom} ${lie(d.data.lie_id) ? nomFiche(e, lie(d.data.lie_id)) : ''}`).includes(cleTexte(q)))); const d = fiche(e, 'document', ouvert); const origine = d && lie(d.data.lie_id);
  return (
    <Page titre="Documents" retour="#/plus" actions={l.length > 0 && <BoutonFichier petit libelle="Ajouter" onFichiers={(f) => f.forEach((x) => void ajouterFichier(x, { categorie: x.type.startsWith('image/') ? 'photo' : 'autre' }))} />}>
      {!l.length ? <Vide titre="Devis, contrats, plans, photos" action={<BoutonFichier genre="plein" libelle="Ajouter un document" onFichiers={(f) => f.forEach((x) => void ajouterFichier(x))} />}>Tout reste privé, accessible à vous deux seulement. Les derniers documents ouverts restent lisibles sans réseau.</Vide> : <>
        <div className="corps defile espace"><Choisir libelle="Classement" options={[['tous', 'Tous'], ...cats]} valeur={c} onChange={choisir} /></div><div className="corps recherche"><Search aria-hidden /><input type="search" placeholder="Nom ou prestataire" aria-label="Chercher un document" value={q} onChange={(x) => chercher(x.target.value)} /></div>
        <Liste>{vus.map((x) => { const f = lie(x.data.lie_id); return <Ligne key={x.id} marge={estImage(x) ? <Photo id={x.id} className="mini" /> : <FileText className="icone-marge" aria-hidden />} titre={x.data.nom} detail={[NOMS[x.data.categorie ?? 'autre'], f && nomFiche(e, f), dateCourte(x.cree_le.slice(0, 10))].filter(Boolean).join(' · ')} onClick={() => ouvrir(x.id)} />; })}</Liste>{!vus.length && <p className="corps discret espace">Aucun document ne correspond.</p>}
      </>}
      {d && <Feuille titre={d.data.nom} onFermer={() => ouvrir(null)} pied={<><Bouton genre="texte" icone={<Trash2 />} onClick={() => { direAvecRetour('Document retiré', agir([supprimer(d)])); ouvrir(null); }}>Retirer</Bouton><Bouton genre="plein" onClick={() => void ouvrirDocument(d)}>Ouvrir</Bouton></>}>{estImage(d) && <Photo id={d.id} className="grande" />}<div className="champs"><Champ f={d} cle="nom" /><Champ f={d} cle="categorie" />{origine ? <p>Rattaché à <a href={lienFiche(origine)}>{nomFiche(e, origine)}</a></p> : <Rattacher id={d.id} />}</div></Feuille>}
    </Page>
  );
}
export function Rattacher({ id }: { id: string }) {
  const e = useEtat(); const groupes = [['prestataire', 'Prestataires'], ['depense', 'Dépenses'], ['tache', 'Tâches']] as const;
  return <div className="champ"><label htmlFor="rattacher">Rattacher à</label><select id="rattacher" value="" onChange={(x) => { if (x.target.value) agir([{ action: 'modifier', id, champs: { lie_id: x.target.value }, avant: { lie_id: null } }]); }}><option value="">Rien pour l’instant</option>{groupes.map(([t, l]) => <optgroup key={t} label={l}>{toutes(e, t).map((f) => <option key={f.id} value={f.id}>{nomFiche(e, f as never)}</option>)}</optgroup>)}</select></div>;
}

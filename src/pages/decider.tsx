import { useState } from 'react';
import { Archive, EyeOff, Plus, Trash2 } from 'lucide-react';
import { agir, devoiler, useEtat } from '../donnees/carnet.ts';
import { accordanceDe, attendentMonAvis, etatChoix, LIBELLE_STATUT, lienFiche, nomFiche, type StatutChoix } from '../domaine/decisions.ts';
import { dateRelative } from '../domaine/format.ts';
import { modifier, supprimerAvecSuite } from '../domaine/metier.ts';
import { definition } from '../domaine/schema.ts';
import { autreMembre, fiche, toutes, type Fiche, type FicheBrute } from '../domaine/types.ts';
import { Ajouter } from '../ui/ajouter.tsx';
import { BlocChoix, SigneChoix } from '../ui/avis.tsx';
import { Bouton, BoutonIcone, Confirmer, cx, Depliant, DoublePage, Ligne, Liste, Note, Page, Section, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { aller, useRoute } from '../ui/route.ts';

export const groupeDe = (d: Fiche<'decision'>) => (d.data.independant ? `decision-${d.id}` : null);
export function Decider() {
  const r = useRoute(); const e = useEtat(); const id = r.chemin[1]; const d = fiche(e, 'decision', id);
  return <DoublePage liste={<ListeChoix ici={id} />} detail={d ? <Decision key={d.id} d={d} /> : id ? <Page titre="Décision introuvable" retour="#/decider"><Vide titre="Cette décision n’existe plus." /></Page> : null} vide={<Vide titre="Ouvrez un sujet">Lieu, menu, dépense : tout ce qui se choisit à deux se retrouve ici, avec l’avis de chacun.</Vide>} />;
}
function ListeChoix({ ici }: { ici?: string }) {
  const e = useEtat(); const [ajout, ajouter] = useState(false); const autre = autreMembre(e)?.profil;
  const moi = attendentMonAvis(e); const vus = new Set(moi.map((x) => x.f.id));
  const sujets = [...new Set([...toutes(e, 'decision').map((d) => d.id), ...e.avis.filter((a) => !a.supprime_le && !a.option).map((a) => a.sujet_id)])].map((id) => e.fiches.get(id)).filter((f): f is FicheBrute => !!f && !f.supprime_le && !vus.has(f.id) && f.type !== 'inspiration' && !(f.type === 'prestataire' && f.data.statut === 'ecarte') && !(f.type === 'planche' && f.data.statut === 'ecartee'));
  const statutDe = (f: FicheBrute): StatutChoix | 'classe' => (f.data.close ? 'classe' : etatChoix(e, f.id).statut); const par = (s: string) => sujets.filter((f) => statutDe(f) === s);
  const ligne = (f: FicheBrute) => {
    const c = etatChoix(e, f.id); const options = f.type === 'decision' && Array.isArray(f.data.options); const a = options ? null : accordanceDe(e, f.id); const retenue = options ? (f.data.options as { cle: string; libelle: string }[]).find((o) => o.cle === f.data.retenue)?.libelle : null;
    const mot = retenue ? retenue : a === 'coup_de_coeur' ? 'Coup de cœur commun' : a === 'desaccord' ? 'Vos avis divergent' : c.attendAutre && autre ? `En attente de ${autre}` : options ? `${(f.data.options as unknown[]).length} options` : null;
    return <Ligne key={f.id} faible={false} marge={<SigneChoix sujet={f.id} taille={18} />} titre={<span className={cx(ici === f.id && 'ici')}>{nomFiche(e, f)}</span>} detail={[f.type === 'decision' ? null : definition(f.type)?.l, mot, f.data.echeance && c.statut === 'a_discuter' ? `à trancher ${dateRelative(f.data.echeance as string)}` : null].filter(Boolean).join(' · ')} lien={lienFiche(f)} chevron />;
  };
  const discute = par('a_discuter'); const accord = par('accord'); const reserve = [...par('reserve')]; const classe = par('classe'); const rien = !moi.length && !sujets.length;
  return (
    <Page titre="À décider" actions={<Bouton petit icone={<Plus />} onClick={() => ajouter(true)}>Sujet</Bouton>}>
      {rien && <Vide titre="Aucun choix en cours" action={<><Bouton genre="plein" onClick={() => aller('#/style')}>Trouver notre style</Bouton><Bouton onClick={() => ajouter(true)}>Poser une question</Bouton></>}>Donnez un avis sur un lieu, une planche ou un menu, ou posez une question avec quelques options. Chacun répond pour soi.</Vide>}
      {moi.length > 0 && <Section titre="Votre avis est attendu"><Liste>{moi.map(({ f, raison, choix }) => <Ligne key={f.id} marge={<SigneChoix sujet={f.id} taille={18} />} titre={nomFiche(e, f)} detail={<span className={cx(choix.statut === 'a_revoir' && 'retard')}>{raison}</span>} lien={lienFiche(f)} chevron />)}</Liste></Section>}
      {discute.length > 0 && <Section titre="On en parle"><Liste>{discute.map(ligne)}</Liste></Section>}
      {accord.length > 0 && <Section titre="D’accord tous les deux"><Liste>{accord.map(ligne)}</Liste></Section>}
      {reserve.length > 0 && <Section titre="Réservé"><Liste>{reserve.map(ligne)}</Liste></Section>}
      {classe.length > 0 && <div className="corps"><Depliant titre={`Sujets classés (${classe.length})`}><div className="hors-marge"><Liste>{classe.map(ligne)}</Liste></div></Depliant></div>}
      {ajout && <Ajouter type="decision" onFermer={() => ajouter(false)} />}
    </Page>
  );
}
function Decision({ d }: { d: Fiche<'decision'> }) {
  const e = useEtat(); const [sur, demander] = useState(false); const [edite, editer] = useState(false); const c = etatChoix(e, d.id); const options = d.data.options ?? []; const autre = autreMembre(e); const groupe = groupeDe(d);
  const leves = e.devoilements.filter((x) => x.groupe === groupe); const ouvert = !groupe || leves.length >= 2; const jaiFini = leves.some((x) => x.auteur === e.moi); const jaiVote = e.avis.some((a) => a.sujet_id === d.id && a.auteur === e.moi && a.valeur);
  const sujet = d.data.sujet_id ? e.fiches.get(d.data.sujet_id) : undefined; const retenue = options.find((o) => o.cle === d.data.retenue);
  const retenir = (cle: string) => direAvecRetour('Proposé comme choix commun', agir([modifier(d, { retenue: d.data.retenue === cle ? null : cle })]));
  return (
    <Page titre={d.data.question} retour="#/decider" surtitre={<>{d.data.close ? 'Classée' : LIBELLE_STATUT[c.statut]}{d.data.echeance && !d.data.close && `, à trancher ${dateRelative(d.data.echeance)}`}{sujet && <> · <a href={lienFiche(sujet)}>{nomFiche(e, sujet)}</a></>}</>} actions={<BoutonIcone libelle="Supprimer cette décision" onClick={() => demander(true)}><Trash2 /></BoutonIcone>}>
      {groupe && !ouvert && <div className="corps espace"><Note><strong>Chacun de son côté.</strong> Les avis restent cachés jusqu’à ce que vous ayez tous les deux terminé. {jaiFini ? `Vous avez terminé.${autre ? ` Il manque ${autre.profil}.` : ''}` : leves.length ? `${autre?.profil} a terminé.` : ''}{!jaiFini && <div className="actions"><Bouton petit genre="plein" icone={<EyeOff />} disabled={!jaiVote} onClick={() => devoiler(groupe)}>J’ai terminé</Bouton></div>}</Note></div>}
      {options.length > 0 ? <Section titre="Les options"><ul className="options corps">{options.map((o) => <li key={o.cle} className={cx('option', d.data.retenue === o.cle && 'retenue')}><div className="option-tete"><h3>{o.libelle}</h3>{ouvert && accordanceDe(e, d.id, o.cle) === 'coup_de_coeur' && <span className="coup main">coup de cœur</span>}</div>{o.detail && <p className="discret">{o.detail}</p>}<BlocChoix sujet={d.id} option={o.cle} groupe={groupe} accord={false} />{ouvert && <Bouton petit genre={d.data.retenue === o.cle ? 'texte' : 'contour'} onClick={() => retenir(o.cle)}>{d.data.retenue === o.cle ? 'Ne plus la retenir' : 'Retenir celle-ci'}</Bouton>}</li>)}</ul></Section>
        : <Section titre="Votre avis"><div className="corps"><BlocChoix sujet={d.id} groupe={groupe} accord={false} /></div></Section>}
      {ouvert && (options.length === 0 || retenue) && <Section titre="Notre accord"><div className="corps">{retenue && <p className="retenue-titre">{retenue.libelle}</p>}<AccordSeul id={d.id} /></div></Section>}
      <Section titre="Précisions"><div className="corps champs"><Champ f={d} cle="notes" sansLibelle placeholder="Contexte, contraintes, liens…" /><Champ f={d} cle="reserve" libelle="C’est réservé" aide="À cocher quand la réservation est réellement faite." />
        <Depliant titre="Modifier la question"><div className="champs"><Champ f={d} cle="question" /><Champ f={d} cle="echeance" />{!e.avis.some((a) => a.sujet_id === d.id) && <Champ f={d} cle="independant" />}{edite ? <Options d={d} onFini={() => editer(false)} /> : <Bouton petit onClick={() => editer(true)}>Modifier les options</Bouton>}</div></Depliant>
        <Bouton petit icone={<Archive />} onClick={() => direAvecRetour(d.data.close ? 'Sujet rouvert' : 'Sujet classé', agir([modifier(d, { close: d.data.close ? null : true })]))}>{d.data.close ? 'Rouvrir' : 'Classer ce sujet'}</Bouton></div></Section>
      {sur && <Confirmer titre="Supprimer cette décision ?" texte="Les avis donnés disparaîtront avec elle." oui="Supprimer" danger onOui={() => { direAvecRetour('Décision supprimée', agir(supprimerAvecSuite(e, d))); aller('#/decider', { remplacer: true }); }} onNon={() => demander(false)} />}
    </Page>
  );
}
/** L'accord porte sur la décision elle-même, telle qu'elle est écrite au moment où on le donne. */
const AccordSeul = ({ id }: { id: string }) => <div className="accord-seul"><BlocChoix sujet={id} commentaire={false} /></div>;
function Options({ d, onFini }: { d: Fiche<'decision'>; onFini: () => void }) {
  const [t, poser] = useState((d.data.options ?? []).map((o) => o.libelle).join('\n'));
  const garder = () => {
    const avant = d.data.options ?? []; const libres = new Set(avant.map((o) => o.cle)); let n = avant.length;
    const options = t.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12).map((libelle, i) => { const o = avant.find((x) => x.libelle === libelle) ?? avant[i]; if (o && libres.delete(o.cle)) return { ...o, libelle }; let cle = `o${++n}`; while (avant.some((x) => x.cle === cle)) cle = `o${++n}`; return { cle, libelle }; });
    agir([modifier(d, { options: options.length ? options : null })]); onFini();
  };
  return <div className="champs"><textarea rows={4} value={t} onChange={(x) => poser(x.target.value)} aria-label="Options, une par ligne" /><div className="actions"><Bouton petit onClick={onFini}>Annuler</Bouton><Bouton petit genre="plein" onClick={garder}>Garder ces options</Bouton></div></div>;
}

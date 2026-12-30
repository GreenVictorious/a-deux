import { useEffect, useState, type ReactNode } from 'react';
import { Archive, ArrowRight, EyeOff, Plus, Scale, Trash2 } from 'lucide-react';
import { agir, devoiler, useEtat, useStatut } from '../donnees/carnet.ts';
import { accordanceDe, attendentUnAvis, etatChoix, LIBELLE_STATUT, lienFiche, nomFiche, offreCourante, type StatutChoix } from '../domaine/decisions.ts';
import { dateRelative, heureFr, pluriel } from '../domaine/format.ts';
import { modifier, supprimerAvecSuite } from '../domaine/metier.ts';
import { definition, TYPES } from '../domaine/schema.ts';
import { autreMembre, fiche, toutes, type Etat, type Fiche, type FicheBrute } from '../domaine/types.ts';
import { Ajouter } from '../ui/ajouter.tsx';
import { BlocChoix, SigneChoix } from '../ui/avis.tsx';
import { Bouton, BoutonIcone, Confirmer, cx, Depliant, DoublePage, Ligne, Liste, Note, Page, Section, useLarge, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { changerDeMain, useDuo } from '../ui/duo.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { Photo } from '../ui/pieces.tsx';
import { aller, useRoute } from '../ui/route.ts';
import { photoDe, prixAffiche } from './prestataires.tsx';

export const groupeDe = (d: Fiche<'decision'>) => (d.data.independant ? `decision-${d.id}` : null);
type Sujets = { attendus: { f: FicheBrute; raison: string; aRevoir: boolean }[]; discute: FicheBrute[]; accord: FicheBrute[]; reserve: FicheBrute[]; classe: FicheBrute[] };
function sujetsDe(e: Etat, duo: string | null): Sujets {
  const attendus = attendentUnAvis(e, duo).map(({ f, raison, choix }) => ({ f, raison, aRevoir: choix.statut === 'a_revoir' })); const vus = new Set(attendus.map((x) => x.f.id));
  const autres = [...new Set([...toutes(e, 'decision').map((d) => d.id), ...e.avis.filter((a) => !a.supprime_le && !a.option).map((a) => a.sujet_id)])].map((id) => e.fiches.get(id)).filter((f): f is FicheBrute => !!f && !f.supprime_le && !vus.has(f.id) && f.type !== 'inspiration' && !(f.type === 'prestataire' && f.data.statut === 'ecarte') && !(f.type === 'planche' && f.data.statut === 'ecartee'));
  const statutDe = (f: FicheBrute): StatutChoix | 'classe' => (f.data.close ? 'classe' : etatChoix(e, f.id).statut); const par = (s: string) => autres.filter((f) => statutDe(f) === s);
  return { attendus, discute: par('a_discuter'), accord: par('accord'), reserve: par('reserve'), classe: par('classe') };
}
/** À l'ordinateur, tout se décide sur place, un sujet après l'autre ; au téléphone, chaque ligne ouvre sa fiche. */
export function Decider() {
  const r = useRoute(); const e = useEtat(); const { duo } = useStatut(); const large = useLarge(); const id = r.chemin[1]; const d = fiche(e, 'decision', id); const f = id ? e.fiches.get(id) : undefined; const sujets = sujetsDe(e, duo);
  const premier = (sujets.attendus[0]?.f ?? sujets.discute[0] ?? sujets.accord[0])?.id;
  useEffect(() => { if (large && !id && premier) aller(`#/decider/${premier}`, { remplacer: true }); }, [large, id, premier]);
  const rang = sujets.attendus.findIndex((x) => x.f.id === id); const suite = [...sujets.attendus.slice(rang + 1), ...sujets.attendus.slice(0, Math.max(0, rang))].map((x) => x.f); const suivant = large && suite.length > 0 ? <Suivant l={suite} /> : null;
  return <DoublePage liste={<ListeChoix ici={id} sujets={sujets} large={large} />} detail={d ? <Decision key={d.id} d={d} suivant={suivant} /> : f && !f.supprime_le ? <Sujet key={f.id} f={f} suivant={suivant} /> : id ? <Page titre="Décision introuvable" retour="#/decider"><Vide titre="Cette décision n’existe plus." /></Page> : null} vide={<Vide titre="Rien à trancher">Lieu, menu, dépense : tout ce qui se choisit à deux se retrouve ici, avec l’avis de chacun.</Vide>} />;
}
const Suivant = ({ l }: { l: FicheBrute[] }) => { const e = useEtat(); return <div className="corps suivant"><Bouton genre="plein" onClick={() => aller(`#/decider/${l[0].id}`)}>Suivant : {nomFiche(e, l[0])}<ArrowRight aria-hidden /></Bouton>{l.length > 1 && <span className="discret">{pluriel(l.length - 1, 'autre attend', 'autres attendent')} ensuite</span>}</div>; };
function ListeChoix({ ici, sujets, large }: { ici?: string; sujets: Sujets; large: boolean }) {
  const e = useEtat(); const duo = useDuo(); const [ajout, ajouter] = useState(false); const autre = autreMembre(e)?.profil; const { attendus, discute, accord, reserve, classe } = sujets; const vers = (f: FicheBrute) => (large ? `#/decider/${f.id}` : lienFiche(f));
  const ligne = (f: FicheBrute) => {
    const c = etatChoix(e, f.id); const options = f.type === 'decision' && Array.isArray(f.data.options); const a = options ? null : accordanceDe(e, f.id); const retenue = options ? (f.data.options as { cle: string; libelle: string }[]).find((o) => o.cle === f.data.retenue)?.libelle : null;
    const mot = retenue ? retenue : a === 'coup_de_coeur' ? 'Coup de cœur commun' : a === 'desaccord' ? 'Vos avis divergent' : c.attendAutre && autre ? `En attente de ${autre}` : options ? `${(f.data.options as unknown[]).length} options` : null;
    return <Ligne key={f.id} ici={ici === f.id} marge={<SigneChoix sujet={f.id} taille={18} />} titre={nomFiche(e, f)} detail={[f.type === 'decision' ? null : definition(f.type)?.l, mot, f.data.echeance && c.statut === 'a_discuter' ? `à trancher ${dateRelative(f.data.echeance as string)}` : null].filter(Boolean).join(' · ')} lien={vers(f)} chevron />;
  };
  const rien = !attendus.length && !discute.length && !accord.length && !reserve.length && !classe.length;
  return (
    <Page titre="À décider" actions={<Bouton petit icone={<Plus />} onClick={() => ajouter(true)}>Sujet</Bouton>}>
      {rien && <Vide titre="Aucun choix en cours" action={<><Bouton genre="plein" onClick={() => aller('#/style')}>Trouver notre style</Bouton><Bouton onClick={() => ajouter(true)}>Poser une question</Bouton></>}>Donnez un avis sur un lieu, une planche ou un menu, ou posez une question avec quelques options. Chacun répond pour soi.</Vide>}
      {attendus.length > 0 && <Section titre={duo ? 'Il manque un avis' : 'Votre avis est attendu'}><Liste>{attendus.map(({ f, raison, aRevoir }) => <Ligne key={f.id} ici={ici === f.id} marge={<SigneChoix sujet={f.id} taille={18} />} titre={nomFiche(e, f)} detail={<span className={cx(aRevoir && 'retard')}>{raison}</span>} lien={vers(f)} chevron />)}</Liste></Section>}
      {discute.length > 0 && <Section titre="On en parle"><Liste>{discute.map(ligne)}</Liste></Section>}
      {accord.length > 0 && <Section titre="D’accord tous les deux"><Liste>{accord.map(ligne)}</Liste></Section>}
      {reserve.length > 0 && <Section titre="Réservé"><Liste>{reserve.map(ligne)}</Liste></Section>}
      {classe.length > 0 && <div className="corps"><Depliant titre={`Sujets classés (${classe.length})`}><div className="hors-marge"><Liste>{classe.map(ligne)}</Liste></div></Depliant></div>}
      {ajout && <Ajouter type="decision" onFermer={() => ajouter(false)} />}
    </Page>
  );
}
/** Un lieu, un menu, une planche : l'essentiel pour en parler, et la place de répondre. */
function Sujet({ f, suivant }: { f: FicheBrute; suivant: ReactNode }) {
  const e = useEtat(); const d = f.data as Record<string, any>; const v = fiche(e, 'prestataire', f.type === 'prestataire' ? f.id : d.prestataire_id); const photo = f.type === 'planche' ? d.couverture_id : v && photoDe(e, v); const prix = v && prixAffiche(e, v); const offre = v && offreCourante(e, v.id);
  const memes = v && f.type === 'prestataire' ? toutes(e, 'prestataire').filter((x) => x.id !== v.id && x.data.categorie === v.data.categorie && x.data.statut !== 'ecarte').slice(0, 3) : [];
  const faits: [string, ReactNode][] = f.type === 'prestataire' && v ? ([
    [offre?.data.libelle ?? 'Offre', prix], ['Capacité', [d.capacite_assise && `${d.capacite_assise} assis`, d.capacite_debout && `${d.capacite_debout} debout`, d.couchages && `${d.couchages} couchages`].filter(Boolean).join(', ')], ['Disponibilité', TYPES.prestataire.champs.disponibilite.valeurs[(d.disponibilite ?? 'a_verifier') as 'a_verifier']], ['Fin de soirée', heureFr(d.heure_fin)], ['Trajet', d.duree_min ? `${d.duree_min} min` : d.distance_km ? `${d.distance_km} km` : null],
  ] as [string, ReactNode][]).filter(([, x]) => !!x) : [];
  return (
    <Page titre={nomFiche(e, f)} retour="#/decider" surtitre={[f.type === 'prestataire' ? d.categorie : definition(f.type)?.l, d.ville].filter(Boolean).join(', ')}>
      {photo && <div className="couverture plate"><Photo id={photo} alt={nomFiche(e, f)} /></div>}
      {faits.length > 0 && <dl className="corps faits">{faits.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>}
      {f.type === 'planche' && <div className="corps espace">{d.ambiance && <p>{d.ambiance}</p>}<span className="nuancier grand">{(d.palette ?? []).map((c: string) => <i key={c} style={{ background: c }} />)}</span></div>}
      <div className="corps actions espace"><Bouton petit onClick={() => aller(lienFiche(f))}>Ouvrir la fiche</Bouton>{memes.length > 0 && <Bouton petit icone={<Scale />} onClick={() => aller(`#/comparer?ids=${[f.id, ...memes.map((x) => x.id)].join(',')}`)}>Comparer avec {memes.length === 1 ? memes[0].data.nom : `les ${memes.length} autres`}</Bouton>}</div>
      <Section titre="Notre avis"><div className="corps"><BlocChoix sujet={f.id} /></div></Section>{suivant}
    </Page>
  );
}
function Decision({ d, suivant }: { d: Fiche<'decision'>; suivant: ReactNode }) {
  const e = useEtat(); const duo = useDuo(); const [sur, demander] = useState(false); const [edite, editer] = useState(false); const c = etatChoix(e, d.id); const options = d.data.options ?? []; const autre = autreMembre(e); const groupe = groupeDe(d);
  const leves = e.devoilements.filter((x) => x.groupe === groupe); const ouvert = !groupe || leves.length >= 2; const jaiFini = leves.some((x) => x.auteur === e.moi); const jaiVote = e.avis.some((a) => a.sujet_id === d.id && a.auteur === e.moi && a.valeur);
  const sujet = d.data.sujet_id ? e.fiches.get(d.data.sujet_id) : undefined; const retenue = options.find((o) => o.cle === d.data.retenue);
  const retenir = (cle: string) => direAvecRetour('Proposé comme choix commun', agir([modifier(d, { retenue: d.data.retenue === cle ? null : cle })]));
  return (
    <Page titre={d.data.question} retour="#/decider" surtitre={<>{d.data.close ? 'Classée' : LIBELLE_STATUT[c.statut]}{d.data.echeance && !d.data.close && `, à trancher ${dateRelative(d.data.echeance)}`}{sujet && <> · <a href={lienFiche(sujet)}>{nomFiche(e, sujet)}</a></>}</>} actions={<BoutonIcone libelle="Supprimer cette décision" onClick={() => demander(true)}><Trash2 /></BoutonIcone>}>
      {groupe && !ouvert && <div className="corps espace"><Note><strong>Chacun de son côté.</strong> Les avis restent cachés jusqu’à ce que vous ayez tous les deux terminé. {jaiFini ? `Vous avez terminé.${autre ? ` Il manque ${autre.profil}.` : ''}` : leves.length ? `${autre?.profil} a terminé.` : ''}{!jaiFini && <div className="actions"><Bouton petit genre="plein" icone={<EyeOff />} disabled={!jaiVote} onClick={() => devoiler(groupe)}>J’ai terminé</Bouton></div>}{jaiFini && duo && <div className="actions"><Bouton petit genre="plein" onClick={() => changerDeMain(duo.profil)}>Au tour de {duo.profil}</Bouton></div>}</Note></div>}
      {options.length > 0 ? <Section titre="Les options"><ul className="options corps">{options.map((o) => <li key={o.cle} className={cx('option', d.data.retenue === o.cle && 'retenue')}><div className="option-tete"><h3>{o.libelle}</h3>{ouvert && accordanceDe(e, d.id, o.cle) === 'coup_de_coeur' && <span className="coup main">coup de cœur</span>}</div>{o.detail && <p className="discret">{o.detail}</p>}<BlocChoix sujet={d.id} option={o.cle} groupe={groupe} accord={false} />{ouvert && <Bouton petit genre={d.data.retenue === o.cle ? 'texte' : 'contour'} onClick={() => retenir(o.cle)}>{d.data.retenue === o.cle ? 'Ne plus la retenir' : 'Retenir celle-ci'}</Bouton>}</li>)}</ul></Section>
        : <Section titre="Votre avis"><div className="corps"><BlocChoix sujet={d.id} groupe={groupe} accord={false} /></div></Section>}
      {ouvert && (options.length === 0 || retenue) && <Section titre="Notre accord"><div className="corps">{retenue && <p className="retenue-titre">{retenue.libelle}</p>}<AccordSeul id={d.id} /></div></Section>}{suivant}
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

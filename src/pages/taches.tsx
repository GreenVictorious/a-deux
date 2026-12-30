import { useState } from 'react';
import { CalendarPlus, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { agir, etatCourant, useEtat } from '../donnees/carnet.ts';
import { aujourdhui, dateMoyenne, dateRelative, euros, heureFr, joursEntre, mois, pluriel } from '../domaine/format.ts';
import { evenementsCalendrier, ics } from '../domaine/exports.ts';
import { nomFiche } from '../domaine/decisions.ts';
import { modifier, supprimer, uid } from '../domaine/metier.ts';
import { TYPES } from '../domaine/schema.ts';
import { bloquantes, estOuverte, operationsTaches, PHASES, proposerTaches, type Tache } from '../domaine/taches.ts';
import { autreMembre, fiche, monProfil, projet, toutes, type Fiche } from '../domaine/types.ts';
import { Ajouter } from '../ui/ajouter.tsx';
import { Bouton, BoutonIcone, Choisir, cx, Depliant, DoublePage, encreDe, Feuille, Initiale, Ligne, Liste, Note, Page, Section, useLarge, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { nomFichier, telecharger } from '../ui/fichiers.ts';
import { direAvecRetour } from '../ui/messages.ts';
import { Pieces } from '../ui/pieces.tsx';
import { aller, useRoute } from '../ui/route.ts';
import { Coche, DateMarge } from './accueil.tsx';

const LIBELLE_PHASE = TYPES.tache.champs.phase.valeurs;
type Pour = 'tous' | 'moi' | 'autre' | 'ensemble';
export function Taches() {
  const r = useRoute(); const e = useEtat(); const large = useLarge(); const id = r.chemin[1]; const t = fiche(e, 'tache', id);
  return <><DoublePage ensemble liste={<ListeTaches ici={id} ensemble={large && !t} />} detail={t ? <FicheTache key={t.id} t={t} /> : null} />{id === 'proposer' && <Proposer onFermer={() => aller('#/taches', { remplacer: true })} />}</>;
}
function ListeTaches({ ici, ensemble }: { ici?: string; ensemble: boolean }) {
  const e = useEtat(); const jour = aujourdhui(); const [pour, filtrer] = useState<Pour>('tous'); const [par, ranger] = useState<'date' | 'phase'>('date'); const [ajout, ajouter] = useState<'tache' | 'rendezvous' | null>(null); const [rdv, ouvrir] = useState<string | null>(null);
  const moi = monProfil(e); const autre = autreMembre(e)?.profil ?? (moi === 'Laurent' ? 'Rebecca' : 'Laurent'); const garde = (t: Tache) => ensemble || pour === 'tous' || (pour === 'moi' ? t.data.assignee === moi : pour === 'autre' ? t.data.assignee === autre : t.data.assignee === 'Ensemble' || !t.data.assignee);
  const toutesT = toutes(e, 'tache'); const ouvertes = toutesT.filter((t) => estOuverte(t) && garde(t)); const faites = toutesT.filter((t) => !estOuverte(t) && garde(t)).sort((a, b) => (b.data.faite_le ?? '').localeCompare(a.data.faite_le ?? ''));
  const cleDate = (t: Tache) => { const d = t.data.echeance; if (!d) return '9999'; if (d < jour) return '0'; if (joursEntre(jour, d) <= 7) return '1'; return d.slice(0, 7); };
  const cles = [...new Set(ouvertes.map((t) => (par === 'date' ? cleDate(t) : t.data.phase ?? 'autre')))].sort((a, b) => (par === 'date' ? a.localeCompare(b) : [...PHASES, 'autre'].indexOf(a as never) - [...PHASES, 'autre'].indexOf(b as never)));
  const nomGroupe = (k: string) => (par === 'phase' ? LIBELLE_PHASE[k as keyof typeof LIBELLE_PHASE] ?? 'Le reste' : k === '0' ? 'En retard' : k === '1' ? 'Cette semaine' : k === '9999' ? 'Sans date' : mois(`${k}-01`));
  const prop = proposerTaches(e); const rdvs = toutes(e, 'rendezvous').filter((x) => x.data.le >= jour).sort((a, b) => (a.data.le + (a.data.heure ?? '')).localeCompare(b.data.le + (b.data.heure ?? '')));
  const ligne = (t: Tache) => { const bl = bloquantes(e, t); const d = t.data.echeance; return <Ligne key={t.id} marge={<Coche id={t.id} faite={!estOuverte(t)} titre={t.data.titre} />} faible={!estOuverte(t)} ici={ici === t.id} titre={t.data.titre} detail={[d ? <span key="d" className={cx(estOuverte(t) && d < jour && 'retard')}>{par === 'date' && d >= jour ? dateMoyenne(d) : dateRelative(d, jour)}</span> : null, t.data.statut === 'en_cours' && 'en cours', bl.length > 0 && `après « ${bl[0].data.titre} »`].filter(Boolean).flatMap((x, i) => (i ? [', ', x] : [x]))} droite={<Initiale p={t.data.assignee} />} lien={`#/taches/${t.id}`} />; };
  return (
    <Page titre="Tâches" retour="#/plus" actions={<Bouton petit icone={<Plus />} onClick={() => ajouter('tache')}>Tâche</Bouton>}>
      {toutesT.length === 0 ? <Vide titre="Une liste à votre mesure" action={<><Bouton genre="plein" onClick={() => aller('#/taches/proposer')}>Voir les étapes proposées</Bouton><Bouton onClick={() => ajouter('tache')}>Écrire une tâche</Bouton></>}>Selon vos cérémonies et les prestataires envisagés, le carnet propose les étapes utiles. Vous gardez ce que vous voulez.</Vide> : <>
        {!ensemble && <div className="corps defile espace"><Choisir libelle="Pour qui" options={[['tous', 'Tout'], ['moi', 'Moi'], ['autre', autre], ['ensemble', 'À deux']] as const} valeur={pour} onChange={filtrer} /></div>}
        <div className="corps barre"><Choisir libelle="Ranger" options={[['date', 'Par date'], ['phase', 'Par étape']] as const} valeur={par} onChange={ranger} />{prop.length > 0 && <Bouton petit genre="texte" onClick={() => aller('#/taches/proposer')}>{pluriel(prop.length, 'étape proposée', 'étapes proposées')}</Bouton>}</div>
        {rdvs.length > 0 && <Section titre="Rendez-vous" action={<Bouton petit genre="texte" onClick={() => ajouter('rendezvous')}>Ajouter</Bouton>}><Liste>{rdvs.map((x) => <Ligne key={x.id} marge={<DateMarge d={x.data.le} />} titre={x.data.titre} detail={[dateRelative(x.data.le, jour), heureFr(x.data.heure), x.data.lieu].filter(Boolean).join(', ')} onClick={() => ouvrir(x.id)} />)}</Liste></Section>}
        {ensemble ? <QuiFaitQuoi l={ouvertes} cles={cles} cleDe={(t) => (par === 'date' ? cleDate(t) : t.data.phase ?? 'autre')} nomDe={nomGroupe} retardDe={(k) => par === 'date' && k === '0'} /> : cles.map((k) => <Section key={k} titre={<span className={cx(k === '0' && 'retard', 'majuscule')}>{nomGroupe(k)}</span>}><Liste>{ouvertes.filter((t) => (par === 'date' ? cleDate(t) : t.data.phase ?? 'autre') === k).sort((a, b) => (a.data.echeance ?? '9').localeCompare(b.data.echeance ?? '9')).map(ligne)}</Liste></Section>)}
        {!ouvertes.length && <p className="corps main espace">Rien à faire de ce côté.</p>}
        {faites.length > 0 && <div className="corps espace"><Depliant titre={`Terminées ou sans objet (${faites.length})`}><div className="hors-marge"><Liste>{faites.map(ligne)}</Liste></div></Depliant></div>}
        <div className="corps espace"><Bouton petit icone={<CalendarPlus />} onClick={() => telecharger(ics(evenementsCalendrier(etatCourant())), nomFichier('a deux', 'ics'), 'text/calendar;charset=utf-8')}>Mettre dans mon agenda</Bouton><p className="discret note-bouton">Un fichier à ouvrir avec Google Agenda ou Calendrier : une photo à cet instant, à refaire après de gros changements.</p></div>
      </>}
      {ajout && <Ajouter type={ajout} onFermer={() => ajouter(null)} />}{rdv && <FicheRendezVous id={rdv} onFermer={() => ouvrir(null)} />}
    </Page>
  );
}
/** À l'ordinateur : une colonne par personne. On se répartit la suite en glissant une tâche, ou d'un clic sur un prénom. */
const COLONNES = [null, 'Rebecca', 'Ensemble', 'Laurent'] as const; type Qui = (typeof COLONNES)[number];
function QuiFaitQuoi({ l, cles, cleDe, nomDe, retardDe }: { l: Tache[]; cles: string[]; cleDe: (t: Tache) => string; nomDe: (k: string) => string; retardDe: (k: string) => boolean }) {
  const e = useEtat(); const jour = aujourdhui(); const [survol, survoler] = useState<string | null>(null); const [tiree, tirer] = useState(false); const [ajout, ajouter] = useState<Qui | undefined>(undefined);
  const nom = (q: Qui) => (q === null ? 'À répartir' : q === 'Ensemble' ? 'À deux' : q); const confier = (id: string, q: Qui) => { const t = fiche(e, 'tache', id); if (t && (t.data.assignee ?? null) !== q) direAvecRetour(q === null ? 'À répartir' : q === 'Ensemble' ? 'À faire à deux' : `Pour ${q}`, agir([modifier(t, { assignee: q })])); };
  const par = (q: Qui) => l.filter((t) => (t.data.assignee ?? null) === q); const vues = COLONNES.filter((q) => q !== null || tiree || par(null).length > 0);
  return <div className="colonnes" style={{ '--n': vues.length } as React.CSSProperties}>{vues.map((q) => { const ici = par(q); return <section key={q ?? 'rien'} className={cx('colonne', survol === (q ?? 'rien') && 'survol')} aria-label={`${nom(q)}, ${pluriel(ici.length, 'tâche')}`} style={{ '--encre-place': q === null ? 'var(--ligne-forte)' : encreDe(e, q) } as React.CSSProperties} onDragOver={(x) => { x.preventDefault(); survoler(q ?? 'rien'); }} onDragLeave={(x) => { if (!x.currentTarget.contains(x.relatedTarget as Node)) survoler(null); }} onDrop={(x) => { x.preventDefault(); survoler(null); tirer(false); confier(x.dataTransfer.getData('text/plain'), q); }}>
    <header><h2>{nom(q)}</h2><span className="discret">{ici.length}</span>{q !== null && <BoutonIcone libelle={`Ajouter une tâche : ${nom(q)}`} onClick={() => ajouter(q)}><Plus /></BoutonIcone>}</header>
    {cles.map((k) => { const g = ici.filter((t) => cleDe(t) === k).sort((a, b) => (a.data.echeance ?? '9').localeCompare(b.data.echeance ?? '9')); return g.length > 0 && <div key={k}><h3 className={cx('majuscule', retardDe(k) && 'retard')}>{nomDe(k)}</h3><ul>{g.map((t) => { const d = t.data.echeance; const bl = bloquantes(e, t); return <li key={t.id} className="carte-tache" draggable onDragStart={(x) => { x.dataTransfer.setData('text/plain', t.id); x.dataTransfer.effectAllowed = 'move'; setTimeout(() => tirer(true), 0); }} onDragEnd={() => { tirer(false); survoler(null); }}>
      <Coche id={t.id} faite={false} titre={t.data.titre} /><a href={`#/taches/${t.id}`} draggable={false}><span>{t.data.titre}</span>{(d || bl.length > 0) && <small>{d && <span className={cx(d < jour && 'retard')}>{d < jour ? dateRelative(d, jour) : dateMoyenne(d)}</span>}{bl.length > 0 && `${d ? ', ' : ''}après « ${bl[0].data.titre} »`}</small>}</a>
      <div className="confier" role="group" aria-label={`Confier « ${t.data.titre} »`}>{(['Rebecca', 'Ensemble', 'Laurent'] as const).filter((x) => x !== q).map((x) => <button key={x} type="button" aria-label={x === 'Ensemble' ? 'À deux' : x} title={x === 'Ensemble' ? 'À faire à deux' : `Pour ${x}`} onClick={() => confier(t.id, x)}><Initiale p={x} /></button>)}</div></li>; })}</ul></div>; })}
    {!ici.length && <p className="discret">{q === null ? 'Déposez ici ce qui reste à répartir.' : 'Rien pour l’instant.'}</p>}
  </section>; })}{ajout !== undefined && <Ajouter type="tache" depart={{ assignee: ajout }} onFermer={() => ajouter(undefined)} />}</div>;
}
export function FicheRendezVous({ id, onFermer }: { id: string; onFermer: () => void }) {
  const e = useEtat(); const x = fiche(e, 'rendezvous', id); if (!x) return null;
  return <Feuille titre={x.data.titre} onFermer={onFermer} pied={<Bouton genre="texte" icone={<Trash2 />} onClick={() => { direAvecRetour('Rendez-vous supprimé', agir([supprimer(x)])); onFermer(); }}>Supprimer</Bouton>}><div className="champs"><Champ f={x} cle="titre" /><div className="deux"><Champ f={x} cle="le" /><Champ f={x} cle="heure" /></div><Champ f={x} cle="lieu" /><Champ f={x} cle="prestataire_id" /><Champ f={x} cle="notes" /></div></Feuille>;
}
function FicheTache({ t }: { t: Fiche<'tache'> }) {
  const e = useEtat(); const bl = bloquantes(e, t); const p = projet(e)?.data; const insp = fiche(e, 'inspiration', t.data.inspiration_id); const [liens, lier] = useState(false); const autres = toutes(e, 'tache').filter((x) => x.id !== t.id && !(x.data.depend_de ?? []).includes(t.id)); const dep = t.data.depend_de ?? [];
  return (
    <Page titre={t.data.titre} retour="#/taches" surtitre={t.data.phase && LIBELLE_PHASE[t.data.phase]} actions={<BoutonIcone libelle="Supprimer la tâche" onClick={() => { direAvecRetour('Tâche supprimée', agir([supprimer(t)])); aller('#/taches', { remplacer: true }); }}><Trash2 /></BoutonIcone>}>
      {bl.length > 0 && <div className="corps espace"><Note>À faire après {bl.map((x, i) => <span key={x.id}>{i > 0 && ', '}<a href={`#/taches/${x.id}`}>{x.data.titre}</a></span>)}.</Note></div>}
      {t.data.source_url && <p className="corps espace"><a href={t.data.source_url} target="_blank" rel="noreferrer">{new URL(t.data.source_url).hostname.replace(/^www\./, '')} <ExternalLink className="petite" aria-label="s’ouvre dans un nouvel onglet" /></a></p>}
      <div className="corps champs espace"><Champ f={t} cle="statut" /><Champ f={t} cle="assignee" /><div className="deux"><Champ f={t} cle="echeance" aide={t.data.decalage !== undefined && !t.data.fixe && p?.date ? 'Suit la date du mariage' : undefined} /><Champ f={t} cle="rappel_le" /></div>{t.data.echeance && <Champ f={t} cle="fixe" libelle="Date fixe" aide="Ne bouge jamais si la date du mariage change." />}<Champ f={t} cle="notes" /></div>
      {(insp || t.data.quantite !== undefined || t.data.cout !== undefined) && <Section titre="Depuis une inspiration"><div className="corps champs">{insp && <p><a href={`#/style/${insp.data.planche_id}`}>{nomFiche(e, insp as never)}</a>{t.data.quantite && t.data.cout ? `, ${euros(t.data.cout)} au total` : ''}</p>}<div className="deux"><Champ f={t} cle="quantite" /><Champ f={t} cle="cout" /></div></div></Section>}
      <Section titre="Autour de cette tâche"><div className="corps champs"><Champ f={t} cle="titre" /><Champ f={t} cle="prestataire_id" />{t.data.prestataire_id && <a href={`#/prestataires/${t.data.prestataire_id}`}>Ouvrir la fiche</a>}<Champ f={t} cle="phase" /><Champ f={t} cle="source_url" />
        <div className="champ"><label>À faire après</label>{dep.map((id) => { const x = fiche(e, 'tache', id); return x && <div className="piece" key={id}><a className="lien" href={`#/taches/${id}`}>{x.data.titre}</a><BoutonIcone libelle={`Ne plus dépendre de ${x.data.titre}`} onClick={() => agir([modifier(t, { depend_de: dep.length > 1 ? dep.filter((y) => y !== id) : null })])}><Trash2 /></BoutonIcone></div>; })}{liens ? <select defaultValue="" autoFocus aria-label="Choisir une tâche" onChange={(x) => { if (x.target.value) agir([modifier(t, { depend_de: [...dep, x.target.value] })]); lier(false); }}><option value="">Choisir une tâche</option>{autres.filter((x) => !dep.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.data.titre}</option>)}</select> : <Bouton petit genre="texte" icone={<Plus />} onClick={() => lier(true)}>Ajouter un préalable</Bouton>}</div><Pieces lie={t.id} /></div></Section>
    </Page>
  );
}
/** Les étapes utiles à notre mariage, cochées une par une avant d'être ajoutées. */
export function Proposer({ onFermer }: { onFermer: () => void }) {
  const e = useEtat(); const l = proposerTaches(e); const [non, exclure] = useState<Set<string>>(new Set()); const p = projet(e)?.data; const garde = l.filter((x) => !non.has(x.modele.cle)); const basculer = (k: string) => { const s = new Set(non); if (!s.delete(k)) s.add(k); exclure(s); };
  return <Feuille large titre="Étapes proposées" onFermer={onFermer} pied={<Bouton genre="plein" disabled={!garde.length} onClick={() => { direAvecRetour(`${pluriel(garde.length, 'tâche ajoutée', 'tâches ajoutées')}`, agir(operationsTaches(e, garde, uid))); onFermer(); }}>Ajouter {pluriel(garde.length, 'tâche')}</Bouton>}>
    <p className="discret">{p?.date ? 'Les dates sont calculées à partir de celle du mariage. Ce sont des repères courants, pas des échéances administratives : pour la mairie, seule la vôtre fait foi.' : 'Sans date de mariage, elles sont rangées par étape. Les échéances viendront quand la date sera fixée.'}</p>
    {!l.length && <p>Toutes les étapes utiles sont déjà dans votre liste.</p>}
    {PHASES.map((ph) => { const g = l.filter((x) => x.modele.phase === ph); if (!g.length) return null; const tous = g.every((x) => !non.has(x.modele.cle)); return <section key={ph} className="phase"><div className="phase-tete"><h3>{LIBELLE_PHASE[ph as keyof typeof LIBELLE_PHASE]}</h3><button type="button" className="lien" onClick={() => { const s = new Set(non); for (const x of g) if (tous) s.add(x.modele.cle); else s.delete(x.modele.cle); exclure(s); }}>{tous ? 'Aucune' : 'Toutes'}</button></div>{g.map((x) => <button type="button" role="checkbox" aria-checked={!non.has(x.modele.cle)} className="case-ligne" key={x.modele.cle} onClick={() => basculer(x.modele.cle)}><i /><span>{x.modele.titre}{x.echeance && <small>{x.serre ? 'dès que possible' : dateMoyenne(x.echeance)}</small>}</span></button>)}</section>; })}
  </Feuille>;
}

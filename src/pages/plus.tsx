import { useMemo, useState, type ReactNode } from 'react';
import { CalendarHeart, DatabaseBackup, Eye, FolderOpen, History, Inbox, ListChecks, Palette, Scale, Search, Settings, Sparkles, Store, Undo2 } from 'lucide-react';
import { agir, annulerLot, useEtat } from '../donnees/carnet.ts';
import { raconter } from '../domaine/alertes.ts';
import { dateJour, jourParis, pluriel } from '../domaine/format.ts';
import { creer, modifier, uid } from '../domaine/metier.ts';
import { estOuverte } from '../domaine/taches.ts';
import { fiche, monProfil, projet, toutes, type Fiche } from '../domaine/types.ts';
import { Ajouter, type Neuf } from '../ui/ajouter.tsx';
import { lireLienPinterest } from '../domaine/epingles.ts';
import { ImageEpingle } from '../ui/epingles.tsx';
import { Bouton, BoutonIcone, Feuille, Ligne, Liste, Page, Prenom, Section, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { dire, direAvecRetour } from '../ui/messages.ts';
import { Photo } from '../ui/pieces.tsx';
import { aller } from '../ui/route.ts';
import { derniereCopie } from '../ui/copies.tsx';
import { demanderTrouver } from '../ui/trouver.tsx';
import { AValider } from './assistants.tsx';

export function PagePlus() {
  const e = useEtat(); const boite = toutes(e, 'idee').filter((i) => (i.data.statut ?? 'a_classer') === 'a_classer').length + e.propositions.filter((p) => p.statut === 'en_attente').length; const v = toutes(e, 'prestataire'); const t = toutes(e, 'tache').filter(estOuverte).length; const p = projet(e);
  const l = (lien: string, icone: ReactNode, titre: string, detail?: string, n?: number) => <Ligne marge={<span className="icone-marge">{icone}</span>} titre={titre} detail={detail} lien={lien} droite={n ? <b className="pastille-nombre">{n}</b> : undefined} chevron />;
  return (
    <Page titre="Plus" actions={<BoutonIcone libelle="Trouver dans le carnet" onClick={demanderTrouver}><Search /></BoutonIcone>}>
      <Section titre="Choisir"><Liste>{l('#/rechercher', <Search />, 'Rechercher un prestataire')}{l('#/prestataires', <Store />, 'Nos prestataires', v.length ? `${pluriel(v.length, 'fiche')}, ${pluriel(v.filter((x) => x.data.statut === 'retenu').length, 'réservé')}` : undefined)}{l('#/comparer', <Scale />, 'Comparer des offres')}{l('#/style', <Palette />, 'Notre style')}</Liste></Section>
      <Section titre="Avancer"><Liste>{l('#/a-classer', <Inbox />, 'À classer', 'Idées, liens et photos notés au vol', boite)}{l('#/taches', <ListChecks />, 'Tâches', t ? pluriel(t, 'ouverte') : undefined)}{l('#/semaine', <Eye />, 'Le point de la semaine')}{l('#/jour-j', <CalendarHeart />, 'Le jour J')}</Liste></Section>
      <Section titre="Garder"><Liste>{l('#/documents', <FolderOpen />, 'Documents')}{l('#/historique', <History />, 'Historique', 'Qui a changé quoi, et revenir en arrière')}{l('#/assistants', <Sparkles />, 'Assistants', 'Claude et ChatGPT')}{l('#/sauvegarde', <DatabaseBackup />, 'Sauvegarde', derniereCopie(e.espace.sauvegarde_le))}{l('#/reglages', <Settings />, 'Réglages', p?.data.date ? undefined : 'Date, moments, couleurs, accès')}</Liste></Section>
    </Page>
  );
}
export function AClasser() {
  const e = useEtat(); const l = toutes(e, 'idee').filter((i) => (i.data.statut ?? 'a_classer') === 'a_classer').sort((a, b) => b.cree_le.localeCompare(a.cree_le)); const gardees = toutes(e, 'idee').filter((i) => i.data.statut === 'gardee'); const [ouverte, ouvrir] = useState<string | null>(null); const i = fiche(e, 'idee', ouverte); const props = e.propositions.filter((p) => p.statut === 'en_attente');
  const ligne = (x: Fiche<'idee'>) => <Ligne key={x.id} marge={x.data.documents?.[0] ? <Photo id={x.data.documents[0]} className="mini" /> : lireLienPinterest(x.data.source_url) ? <ImageEpingle url={x.data.source_url!} className="mini" /> : null} titre={x.data.titre} detail={[x.data.source_url && new URL(x.data.source_url).hostname.replace(/^www\./, ''), x.data.notes?.split('\n')[0].slice(0, 90)].filter(Boolean).join(' · ')} onClick={() => ouvrir(x.id)} chevron />;
  return (
    <Page titre="À classer" retour="#/plus">
      {props.length > 0 && <Section titre="Proposé par un assistant" note="Rien n’est appliqué tant que vous n’avez pas dit oui."><AValider /></Section>}
      {l.length > 0 ? <Section titre={props.length ? 'Notes au vol' : undefined}><Liste>{l.map(ligne)}</Liste></Section> : !props.length && <Vide titre="Tout est rangé">Le bouton rond, en bas, note une idée, un lien ou une photo en quelques secondes. Vous les retrouverez ici pour décider quoi en faire. Une tâche, un invité ou un devis va directement à sa place : <a href="#/taches">voir les tâches</a>.</Vide>}
      {gardees.length > 0 && <Section titre="Gardées pour plus tard"><Liste>{gardees.map(ligne)}</Liste></Section>}
      {i && <Ranger key={i.id} i={i} onFermer={() => ouvrir(null)} />}
    </Page>
  );
}
/** Une note devient ce qu'on veut : le lien, le texte et les photos suivent. */
function Ranger({ i, onFermer }: { i: Fiche<'idee'>; onFermer: () => void }) {
  const e = useEtat(); const [vers, choisir] = useState<Neuf | null>(null); const [inspi, inspirer] = useState(false); const planches = toutes(e, 'planche').filter((p) => p.data.statut !== 'ecartee'); const docs = i.data.documents ?? []; const t = i.data.titre; const u = i.data.source_url; const n = [i.data.notes, u].filter(Boolean).join('\n');
  const depart: Partial<Record<Neuf, Record<string, unknown>>> = { tache: { titre: t, notes: i.data.notes, source_url: u, assignee: monProfil(e) }, prestataire: { nom: t.slice(0, 160), site: u, notes: i.data.notes }, decision: { question: t }, depense: { libelle: t.slice(0, 160) }, devis: { libelle: t.slice(0, 160) }, rendezvous: { titre: t.slice(0, 160), notes: n } };
  const coller = (planche: string) => { const base = { planche_id: planche, note: i.data.notes, source_url: u }; const nomme = !/^(Épingle|Tableau) Pinterest$/.test(t); const ops = docs.length ? docs.map((d, k) => creer('inspiration', { ...base, titre: k ? undefined : t.slice(0, 160), genre: 'photo', image_id: d }, uid())) : [creer('inspiration', { ...base, titre: nomme ? t.slice(0, 160) : undefined, genre: u ? 'lien' : undefined }, uid())]; direAvecRetour('Dans la planche', agir([...ops, modifier(i, { statut: 'archivee' })])); onFermer(); };
  if (vers) return <Ajouter type={vers} depart={depart[vers]} idee={i.id} onFermer={onFermer} />;
  return <Feuille titre="Qu’en fait-on ?" onFermer={onFermer} pied={<><Bouton genre="texte" onClick={() => { direAvecRetour('Archivée', agir([modifier(i, { statut: 'archivee' })])); onFermer(); }}>Archiver</Bouton>{i.data.statut !== 'gardee' && <Bouton onClick={() => { direAvecRetour('Gardée pour plus tard', agir([modifier(i, { statut: 'gardee' })])); onFermer(); }}>Plus tard</Bouton>}</>}>
    {docs.length > 0 && <div className="vignettes">{docs.map((d) => <Photo key={d} id={d} />)}</div>}{!docs.length && lireLienPinterest(u) && <ImageEpingle url={u!} className="grande" />}<div className="champs"><Champ f={i} cle="titre" sansLibelle /><Champ f={i} cle="notes" sansLibelle placeholder="Précisions" /></div>{u && <p><a href={u} target="_blank" rel="noreferrer">{new URL(u).hostname}</a></p>}
    {inspi ? <><h3>Dans quelle planche ?</h3><div className="tuiles">{planches.map((p) => <button key={p.id} type="button" onClick={() => coller(p.id)}><span>{p.data.nom}</span></button>)}{!planches.length && <button type="button" onClick={() => aller('#/style')}>Créer une planche d’abord</button>}</div></> : <div className="tuiles"><button type="button" onClick={() => inspirer(true)}><Palette /><span>Inspiration</span></button><button type="button" onClick={() => choisir('prestataire')}><Store /><span>Prestataire</span></button><button type="button" onClick={() => choisir('tache')}><ListChecks /><span>Tâche</span></button><button type="button" onClick={() => choisir('decision')}><Eye /><span>À décider</span></button><button type="button" onClick={() => choisir('depense')}><span>Dépense</span></button><button type="button" onClick={() => choisir('devis')}><span>Devis</span></button></div>}
  </Feuille>;
}
export function Historique() {
  const e = useEtat(); const quand = useMemo(() => new Map(e.journal.map((j) => [String(j.id), j.le])), [e.journal]); const [n, montrer] = useState(40); const [occupe, occuper] = useState<string | null>(null); const l = useMemo(() => raconter(e, e.journal.filter((j) => j.type !== 'document' || e.journal.filter((x) => x.lot === j.lot).length === 1)).sort((a, b) => (quand.get(b.id) ?? '').localeCompare(quand.get(a.id) ?? '')), [e.journal, e.fiches]); const jours = new Map<string, typeof l>();
  for (const c of l.slice(0, n)) { const k = jourParis(quand.get(c.id) ?? new Date()); jours.set(k, [...(jours.get(k) ?? []), c]); }
  const revenir = async (lot: string) => { occuper(lot); const r = await annulerLot(lot); occuper(null); dire(r.message, r.ok ? {} : { genre: 'erreur' }); };
  return (
    <Page titre="Historique" retour="#/plus" surtitre="Chaque changement peut être annulé, tant que rien de plus récent ne le contredit.">
      {!l.length && <Vide titre="Rien encore" />}
      {[...jours].map(([j, g]) => <Section key={j} titre={<span className="majuscule">{dateJour(j)}</span>}><Liste>{g.map((c) => <Ligne key={c.id} faible={c.annule} marge={<span className="heure-marge">{new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(quand.get(c.id)!))}</span>} titre={<span className="phrase"><Prenom p={c.assistant ? monProfil(e) : c.qui} />{c.assistant && ' (assistant)'} {c.phrase}</span>} lien={c.lien} droite={!c.annule && <Bouton petit genre="texte" icone={<Undo2 />} disabled={!!occupe} aria-label={`Annuler : ${c.phrase}`} onClick={() => void revenir(c.lot)} />} />)}</Liste></Section>)}
      {l.length > n && <div className="corps espace"><Bouton onClick={() => montrer(n + 60)}>Voir plus loin</Bouton></div>}
    </Page>
  );
}

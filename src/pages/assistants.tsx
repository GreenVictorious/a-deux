import { useMemo, useState } from 'react';
import { ArrowRight, Check, ClipboardPaste, Copy, Link2Off } from 'lucide-react';
import { agir, etatCourant, leTransport, refuserProposition, synchroniser, useEtat, useStatut } from '../donnees/carnet.ts';
import { useBrouillon } from '../donnees/brouillons.ts';
import { sb, URL_API, URL_MCP } from '../donnees/supabase.ts';
import { analyserOperation, lireImport, type Analyse } from '../domaine/contrat.ts';
import { instantCourt, pluriel } from '../domaine/format.ts';
import { pourAssistant, promptExtraction, promptSites, SECTIONS, SECTIONS_DEFAUT, type Section as Partie } from '../domaine/resume.ts';
import { profilDe, toutes, type OperationContrat } from '../domaine/types.ts';
import { Bouton, Choisir, Confirmer, cx, Depliant, Note, Onglets, Page, Section, Vide } from '../ui/base.tsx';
import { Etiquette } from '../ui/champs.tsx';
import { copier } from '../ui/fichiers.ts';
import { dire } from '../ui/messages.ts';
import { aller, useRoute } from '../ui/route.ts';

type Vue = 'demander' | 'importer' | 'relier';
export function Assistants() {
  const r = useRoute(); const vue = (['demander', 'importer', 'relier'] as Vue[]).find((v) => v === r.chemin[1]) ?? 'demander'; const e = useEtat(); const att = e.propositions.filter((p) => p.statut === 'en_attente').length;
  return (
    <Page titre="Assistants" retour="#/plus">
      <Onglets options={[['demander', 'Demander'], ['importer', att ? `Importer (${att})` : 'Importer'], ['relier', 'Relier']] as const} valeur={vue} onChange={(v) => aller(`#/assistants/${v}`, { remplacer: true })} />
      {vue === 'demander' ? <Demander depart={r.q.get('devis')} /> : vue === 'importer' ? <Importer /> : <Relier />}
    </Page>
  );
}
const EXEMPLES = ['Quelles questions poser avant de signer avec ce lieu ?', 'Trouve trois traiteurs de plus dans notre secteur et propose-les en pistes.', 'Relis nos offres et dis-moi ce qui n’est pas comparable.', 'Que devrions-nous décider ce mois-ci, et pourquoi ?'];
function Demander({ depart }: { depart: string | null }) {
  const e = useEtat(); const b = useBrouillon<{ q: string; s: Partie[]; v: string[] }>('demande', { q: '', s: SECTIONS_DEFAUT, v: [] }); const [genre, choisir] = useState<'question' | 'devis'>(depart ? 'devis' : 'question'); const [dv, viser] = useState(depart ?? ''); const pr = toutes(e, 'prestataire');
  const texte = useMemo(() => (genre === 'devis' ? (dv ? promptExtraction(e, dv) : '') : pourAssistant(e, b.v.s, b.v.q, b.v.v.length ? b.v.v : undefined)), [e, genre, dv, b.v]);
  const bascule = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  return <>
    <p className="corps espace">Le carnet prépare le texte, vous le collez dans Claude ou ChatGPT. Sa réponse se recolle dans « Importer » : vous validez chaque ligne.</p>
    <div className="corps espace champs">
      <Choisir libelle="Type de demande" options={[['question', 'Une question'], ['devis', 'Lire un devis']] as const} valeur={genre} onChange={choisir} />
      {genre === 'question' ? <>
        <Etiquette id="demande" libelle="Ma demande"><textarea id="demande" rows={3} value={b.v.q} onChange={(x) => b.changer({ q: x.target.value })} placeholder="En une phrase, comme à un ami" /></Etiquette>
        {!b.v.q && <ul className="suggestions">{EXEMPLES.map((x) => <li key={x}><button type="button" className="lien" onClick={() => b.changer({ q: x })}>{x}</button></li>)}</ul>}
        <Etiquette libelle="Ce que l’assistant pourra lire">{(Object.keys(SECTIONS) as Partie[]).map((k) => <button key={k} type="button" role="checkbox" aria-checked={b.v.s.includes(k)} className="case-ligne" onClick={() => b.changer({ s: bascule(b.v.s, k) })}><i /><span>{SECTIONS[k]}</span></button>)}</Etiquette>
        {b.v.s.includes('prestataires') && pr.length > 3 && <Depliant titre={b.v.v.length ? `Seulement ${pluriel(b.v.v.length, 'prestataire')}` : 'Tous les prestataires'}><Choisir plusieurs libelle="Prestataires" options={pr.map((v) => [v.id, v.data.nom] as const)} valeur={b.v.v} onChange={(k) => b.changer({ v: bascule(b.v.v, k) })} /></Depliant>}
      </> : <Etiquette id="dv" libelle="De qui vient ce devis ?" aide="Joignez le PDF ou la photo dans la conversation, puis collez le texte."><select id="dv" value={dv} onChange={(x) => viser(x.target.value)}><option value="">Choisir</option>{pr.map((v) => <option key={v.id} value={v.id}>{v.data.nom}</option>)}</select></Etiquette>}
      <Bouton genre="plein" icone={<Copy />} disabled={!texte} onClick={() => void copier(texte, 'Copié : collez-le dans votre assistant')}>Copier pour mon assistant</Bouton>
      <p className="discret">Jamais dedans : adresses et téléphones des invités, allergies, contrats, contributions, avis encore cachés.</p>
      {texte && <Depliant titre="Relire ce qui sera copié"><pre className="texte-brut">{texte}</pre></Depliant>}
    </div>
  </>;
}
const NOM_ETAT = { pret: 'Prêt', attention: 'À vérifier', deja_execute: 'Déjà fait', bloque: 'Bloqué' };
function Importer() {
  const b = useBrouillon('import', { t: '' }); const [l, lire] = useState<Analyse[] | null>(null); const [non, exclure] = useState<Set<string>>(new Set()); const [erreur, rater] = useState<string | null>(null); const [envoi, enCours] = useState(false); const e = useEtat(); const att = e.propositions.filter((p) => p.statut === 'en_attente'); const { enLigne } = useStatut();
  /** Deux lectures : ici pour comprendre, sur le serveur pour savoir ce qui a déjà été fait. */
  const analyser = async () => {
    rater(null); const r = lireImport(etatCourant(), b.v.t); if (!r.ok) { rater(r.message); lire(null); return; } enCours(true);
    try {
      const vu = await leTransport().rpc<{ id: string; etat: string }[]>('verifier_operations', { p_espace: etatCourant().espace.id, p_operations: r.analyses.map((a) => a.op) });
      for (const a of r.analyses) { const x = vu.find((y) => y.id === a.op.id); if (x?.etat === 'deja_executee') { a.etat = 'deja_execute'; a.operations = []; a.erreurs = []; } else if (x?.etat === 'modifiee') { a.etat = 'bloque'; a.operations = []; a.erreurs.push('Cet identifiant a déjà servi pour une autre proposition. Demandez à l’assistant d’en utiliser un nouveau.'); } }
      lire(r.analyses); exclure(new Set(r.analyses.filter((a) => a.etat === 'attention').map((a) => a.op.id)));
    } catch (x) { rater(`Vérification impossible : ${(x as Error).message}. Rien n’a été appliqué.`); } finally { enCours(false); }
  };
  const garde = (l ?? []).filter((a) => a.operations.length && !non.has(a.op.id));
  const appliquer = async () => {
    enCours(true); const s = garde.map((a) => ({ a, s: agir(a.operations, { canal: 'import', contrat: a.op, resume: a.phrase }) })); const r = await Promise.all(s.map(({ s: x }) => x.fin)); enCours(false);
    const ok = r.filter((x) => x.statut === 'applique' || x.statut === 'deja_applique').length; const ko = r.map((x, i) => ({ x, i })).filter(({ x }) => x.statut !== 'applique' && x.statut !== 'deja_applique');
    if (ko.length) { rater(ko.map(({ x, i }) => `${s[i].a.phrase} : ${x.message ?? 'refusé'}`).join('\n')); lire(ko.map(({ i }) => s[i].a)); dire(`${ok} sur ${r.length} appliquées`, { genre: 'erreur' }); return; }
    dire(`${pluriel(ok, 'proposition appliquée', 'propositions appliquées')}`, { action: { libelle: 'Voir', faire: () => aller('#/historique') } }); lire(null); b.vider();
  };
  return <>
    {att.length > 0 && <Section titre="Proposé par un assistant relié" note="Rien n’est appliqué avant votre accord."><AValider /></Section>}
    <div className="corps espace champs">
      {!l && <><Etiquette id="import" libelle="La réponse de l’assistant" aide="Collez-la en entier, le carnet y trouve le bloc utile."><textarea id="import" className="texte-brut" rows={6} value={b.v.t} onChange={(x) => b.changer({ t: x.target.value })} /></Etiquette><div className="actions"><Bouton icone={<ClipboardPaste />} onClick={() => void navigator.clipboard?.readText?.().then((t) => b.changer({ t }), () => dire('Collez avec un appui long dans la zone'))}>Coller</Bouton><Bouton genre="plein" disabled={!b.v.t.trim() || envoi} onClick={() => void analyser()}>{envoi ? 'Vérification' : 'Lire les propositions'}</Bouton></div></>}
      {!enLigne && <Note>L’import demande une connexion, pour vérifier ce qui a déjà été fait.</Note>}{erreur && <Note genre="alerte"><span className="lignes">{erreur}</span></Note>}
      {l && <><h2>{pluriel(l.length, 'proposition')}</h2><ul className="propositions">{l.map((a, i) => <li key={`${a.op.id}-${i}`} className={cx('proposition', a.etat)}><Resume a={a} coche={a.operations.length ? !non.has(a.op.id) : undefined} onCoche={() => { const s = new Set(non); if (!s.delete(a.op.id)) s.add(a.op.id); exclure(s); }} /></li>)}</ul><div className="actions"><Bouton onClick={() => lire(null)}>Revenir au texte</Bouton><Bouton genre="plein" icone={<Check />} disabled={!garde.length || envoi} onClick={() => void appliquer()}>Appliquer {pluriel(garde.length, 'ligne')}</Bouton></div></>}
    </div>
  </>;
}
function Resume({ a, coche, onCoche }: { a: Analyse; coche?: boolean; onCoche?: () => void }) {
  return <><div className="proposition-tete">{onCoche && <button type="button" role="checkbox" className="coche" aria-checked={!!coche} aria-label={a.phrase} disabled={coche === undefined} onClick={onCoche} />}<div><strong>{a.phrase}</strong>{a.etat !== 'pret' && <span className={cx('etat', a.etat)}>{NOM_ETAT[a.etat]}</span>}</div></div>
    {a.lignes.length > 0 && <dl className="avant-apres">{a.lignes.map((x, i) => <div key={i}><dt>{x.champ}</dt><dd>{x.avant && <><s>{x.avant}</s> <ArrowRight className="petite" aria-label="devient" /> </>}{x.apres}</dd></div>)}</dl>}
    {a.erreurs.map((x) => <p key={x} className="retard">{x}</p>)}{a.avertissements.map((x) => <p key={x} className="discret">{x}</p>)}{a.etat === 'deja_execute' && <p className="discret">Cette proposition a déjà été appliquée une fois. Elle ne le sera pas deux.</p>}</>;
}
/** Ce qu'un assistant relié a proposé et qui demande un oui. */
export function AValider() {
  const e = useEtat(); const l = e.propositions.filter((p) => p.statut === 'en_attente');
  return <ul className="propositions corps">{l.map((p) => { const a = analyserOperation(e, p.contrat as OperationContrat); return <li key={p.id} className={cx('proposition', a.etat)}><Resume a={a} /><p className="discret">{p.client ?? 'Assistant'}, pour {profilDe(e, p.auteur) ?? 'vous'}, {instantCourt(p.cree_le)}</p><div className="actions"><Bouton petit onClick={() => refuserProposition(p.id)}>Refuser</Bouton><Bouton petit genre="plein" disabled={!a.operations.length} onClick={() => { const s = agir(a.operations, { canal: 'assistant_valide', contrat: a.op, proposition: p.id, resume: a.phrase }); void s.fin.then((r) => dire(r.statut === 'applique' ? 'Accepté' : r.message ?? 'Refusé par le serveur', r.statut === 'applique' ? {} : { genre: 'erreur' })); }}>Accepter</Bouton></div></li>; })}</ul>;
}
const Etapes = ({ l }: { l: React.ReactNode[] }) => <ol className="etapes">{l.map((x, i) => <li key={i}>{x}</li>)}</ol>;
function Relier() {
  const e = useEtat(); const [coupe, couper] = useState<string | null>(null); const actifs = e.acces.filter((a) => !a.revoque_le); const anciens = e.acces.filter((a) => a.revoque_le); const demo = leTransport().genre === 'demo'; const url = demo ? 'https://votre-projet.supabase.co/functions/v1/mcp' : URL_MCP; const api = demo ? 'https://votre-projet.supabase.co/functions/v1/api/v1' : URL_API;
  const revoquer = async (id: string) => {
    const a = e.acces.find((x) => x.id === id); couper(null);
    try { await leTransport().rpc('revoquer_assistant', { p_espace: e.espace.id, p_id: id }); if (!demo && a && a.user_id === e.moi) await sb().auth.oauth.revokeGrant({ clientId: a.client_id }).catch(() => undefined); await synchroniser(); dire('Accès coupé'); } catch (x) { dire((x as Error).message, { genre: 'erreur' }); }
  };
  return <>
    <p className="corps espace">Une fois relié, votre assistant lit le carnet et y ajoute des pistes, des tâches ou des devis depuis vos conversations. Dépenses, présences et suppressions attendent toujours votre accord ici.</p>
    <Section titre="Accès ouverts">{actifs.length ? <ul className="liste">{actifs.map((a) => <li key={a.id} className="ligne"><div className="marge" /><div className="ligne-corps"><span className="ligne-titre">{a.nom}</span><span className="ligne-detail">{[profilDe(e, a.user_id), a.portee === 'lecture' ? 'lecture seule' : 'lit et ajoute', a.dernier_usage ? `vu ${instantCourt(a.dernier_usage)}` : 'pas encore utilisé'].filter(Boolean).join(' · ')}</span></div><div className="ligne-droite">{a.user_id === e.moi && <Bouton petit icone={<Link2Off />} onClick={() => couper(a.id)}>Couper</Bouton>}</div></li>)}</ul> : <p className="corps discret">Aucun assistant n’a accès au carnet.</p>}{anciens.length > 0 && <p className="corps discret espace">Accès coupés : {anciens.map((a) => a.nom).join(', ')}.</p>}</Section>
    <Section titre="L’adresse du carnet" note="La même pour ChatGPT et pour Claude. Copiez-la, puis suivez les étapes du vôtre."><div className="corps champs">{demo && <Note>Démonstration : l’adresse réelle apparaîtra dans votre carnet.</Note>}<div className="adresse"><code>{url}</code><Bouton petit icone={<Copy />} onClick={() => void copier(url, 'Adresse copiée')}>Copier l’adresse</Bouton></div></div></Section>
    <Section titre="ChatGPT"><div className="corps champs"><p>Tous les abonnements ne le permettent pas : c’est la présence du bouton « Add custom MCP server » qui le dit.</p>
      <Etapes l={[<>Sur un ordinateur, ouvrez <a href="https://chatgpt.com" target="_blank" rel="noreferrer">chatgpt.com</a>, puis « Plugins », « + », « Add custom MCP server ».</>, 'Nom : À deux. Dans « Server URL », collez l’adresse. Authentification : OAuth.', 'Acceptez l’avertissement, touchez « Create as a plugin », puis installez-le.', 'Cette application s’ouvre : relisez ce qui est demandé et autorisez.', <>Dans une nouvelle conversation, tapez @, choisissez « À deux » et essayez : <em>« Ajoute au carnet une tâche pour Laurent : demander si le ménage est inclus dans la location. »</em></>]} />
      <p>Pas de bouton, ou lecture seule ? « Demander » et « Importer », en haut de cette page, marchent avec tous les comptes.</p>
      <Depliant titre="Autre usage : créer un site avec ChatGPT Sites"><p className="discret">Inutile pour relier vos conversations. Ce texte sert seulement si vous fabriquez votre propre page avec ChatGPT Sites. Il n’a pas pu être essayé avec vos comptes.</p><pre className="texte-brut">{promptSites(api)}</pre><Bouton petit icone={<Copy />} onClick={() => void copier(promptSites(api))}>Copier le texte</Bouton></Depliant></div></Section>
    <Section titre="Claude"><div className="corps champs"><Etapes l={[<>Sur un ordinateur ou dans le navigateur du téléphone, ouvrez <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer">claude.ai, Customize, Connectors</a>.</>, <>Touchez « + Add », puis « Add custom connector ». Nom : À deux. Collez l’adresse.</>, 'Validez, puis « Connect ». Cette application s’ouvre : relisez ce qui est demandé et autorisez.', <>Dans une conversation, activez « À deux » et essayez : <em>« Ajoute au carnet une tâche pour Laurent : demander si le ménage est inclus dans la location. »</em></>, 'Le connecteur ajouté sur le web fonctionne ensuite aussi dans l’application mobile.']} /><p className="discret">Chacun relie son propre compte : les ajouts sont signés de votre nom.</p></div></Section>
    <Section titre="Ce qu’un assistant ne peut jamais faire"><ul className="corps puces"><li>Voir les adresses, téléphones, allergies, contrats et avis encore cachés.</li><li>Voter ou donner un accord à votre place.</li><li>Payer, signer, réserver, écrire à quelqu’un.</li></ul></Section>
    {!e.membres.length && <Vide titre="Le carnet se prépare" />}
    {coupe && <Confirmer titre={`Couper l’accès de ${e.acces.find((x) => x.id === coupe)?.nom} ?`} texte="L’effet est immédiat. Ce qu’il a déjà ajouté reste, et se retrouve dans l’historique." oui="Couper l’accès" danger onOui={() => void revoquer(coupe)} onNon={() => couper(null)} />}
  </>;
}

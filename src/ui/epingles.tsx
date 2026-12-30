/** Montrer une épingle Pinterest, et la ranger dans une planche. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, Pin, X } from 'lucide-react';
import { agir, etatCourant, useEtat } from '../donnees/carnet.ts';
import { demanderEpingle, useEpingle, type VueEpingle } from '../donnees/epingles.ts';
import { jeterBrouillon, useBrouillon } from '../donnees/brouillons.ts';
import { lireLienPinterest, liensPinterest, tailles, type LienPinterest } from '../domaine/epingles.ts';
import { pluriel } from '../domaine/format.ts';
import { creer, uid } from '../domaine/metier.ts';
import { fiche, toutes, type Etat, type Fiche, type Operation } from '../domaine/types.ts';
import { Bouton, Choisir, cx, Feuille, Note } from './base.tsx';
import { Etiquette } from './champs.tsx';
import { dire, direAvecRetour } from './messages.ts';
import { aller } from './route.ts';

const Carte = ({ v, className }: { v: VueEpingle; className?: string }) => <span className={cx('photo epingle carte-epingle', v.etat === 'attente' && 'attente', className)}><Pin aria-hidden /><small>{v.tableau ? 'Tableau Pinterest' : 'Pinterest'}</small></span>;
/** L'image d'une épingle, servie par Pinterest. Sans elle (hors ligne, épingle retirée), une carte garde la place et le lien. */
export function ImageEpingle({ url, titre, className, legende }: { url: string; titre?: string; className?: string; /** Montrer le titre donné par Pinterest, faute de mieux. */ legende?: boolean }) {
  const v = useEpingle(url); const d = v.e; const [simple, simplifier] = useState(false); const grande = className === 'grande';
  const image = d?.vignette && v.etat === 'pret' ? <img className={cx('photo epingle', className)} src={d.vignette} srcSet={simple ? undefined : tailles(d.vignette)} sizes={className === 'mini' ? '40px' : grande ? '(min-width: 700px) 560px, 92vw' : '(min-width: 700px) 260px, 46vw'} width={d.largeur} height={d.hauteur} alt={titre ?? d.titre ?? 'Épingle Pinterest'} loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable={false} onError={() => (simple ? v.cassee() : simplifier(true))} /> : <Carte v={v} className={className} />;
  const dit = v.tableau ? `Tableau « ${v.tableau} »` : d?.titre; return legende && dit ? <>{image}<span className="legende">{dit}</span></> : image;
}
/** En grand, avec l'auteur et le chemin vers Pinterest. Si l'image manque, l'affichage fourni par Pinterest prend le relais. */
export function EpingleEnGrand({ url }: { url: string }) {
  const v = useEpingle(url); const l = lireLienPinterest(url); const id = v.e?.id ?? (l?.genre === 'epingle' ? l.id : undefined);
  return <figure className="epingle-figure">{v.etat !== 'attente' && !v.e?.vignette && id && navigator.onLine && !v.erreur ? <iframe className="epingle-officielle" src={`https://assets.pinterest.com/ext/embed.html?id=${id}`} title="L’épingle, chez Pinterest" loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" /> : <ImageEpingle url={url} className="grande" />}
    <figcaption>{v.erreur && <span>{v.erreur}. </span>}{v.e?.titre && <span>{v.e.titre}. </span>}{v.e?.auteur && <span>Épinglé par {v.e.auteur}. </span>}<a href={v.url ?? l?.url ?? url} target="_blank" rel="noreferrer">Ouvrir dans Pinterest</a></figcaption></figure>;
}
/** Le nom d'une trouvaille : celui que vous lui avez donné, sinon celui de Pinterest. */
export const useNomEpingle = (titre: string | undefined, url: string | undefined) => { const v = useEpingle(titre ? undefined : url); return titre ?? (v.tableau ? `Tableau « ${v.tableau} »` : v.e?.titre) ?? (lireLienPinterest(url) ? 'Épingle Pinterest' : undefined); };
const dejaLa = (e: Etat, u: string) => toutes(e, 'inspiration').find((i) => lireLienPinterest(i.data.source_url)?.url === u);

function Trouvee({ l, retirer }: { l: LienPinterest; retirer: () => void }) {
  const e = useEtat(); const v = useEpingle(l.url); const doublon = dejaLa(e, v.url ?? l.url); const p = fiche(e, 'planche', doublon?.data.planche_id);
  return <li><ImageEpingle url={l.url} /><button type="button" className="retirer" aria-label="Retirer cette épingle" onClick={retirer}><X /></button>
    <span className="legende">{v.tableau ?? (v.etat === 'attente' ? 'Un instant…' : v.e?.titre ?? 'Épingle')}</span>{doublon ? <small className="discret">Déjà {p ? `dans « ${p.data.nom} »` : 'dans le carnet'}</small> : v.tableau ? <small className="discret">Le tableau reste un lien. Pour voir une image ici, ajoutez son épingle.</small> : v.erreur && <small className="discret">{v.erreur}</small>}</li>;
}
/** Le même rangement partout : depuis une planche, le « + », ou un partage de téléphone. */
export function RangerEpingles({ texte, planche, onFini }: { texte: string; planche?: string; onFini: () => void }) {
  const e = useEtat(); const planches = toutes(e, 'planche').filter((p) => p.data.statut !== 'ecartee'); const [non, exclure] = useState<Set<string>>(new Set()); const [note, ecrire] = useState(''); const [envoi, enCours] = useState(false);
  const seule = planches.length === 1 ? planches[0].id : planches.find((p) => p.data.statut === 'retenue')?.id; const [vers, choisir] = useState<string>(planche ?? seule ?? 'boite');
  const liens = useMemo(() => liensPinterest(texte), [texte]).filter((l) => !non.has(l.url)); if (!liens.length) return null;
  const ranger = async () => {
    enCours(true); const ops: Operation[] = []; const vues = new Set<string>(); let doublons = 0; let courts = 0;
    for (const l of liens) {
      const d = await demanderEpingle(l.url); const url = d.url ?? l.url; if (l.genre === 'court' && !d.url) courts++;
      if (vues.has(url) || dejaLa(etatCourant(), url)) { doublons++; continue; } vues.add(url); const mot = liens.length === 1 ? note.trim() || undefined : undefined;
      ops.push(vers === 'boite' ? creer('idee', { titre: mot ?? (d.tableau ? 'Tableau Pinterest' : 'Épingle Pinterest'), source_url: url, statut: 'a_classer' }, uid()) : creer('inspiration', { planche_id: vers, note: mot, source_url: url, genre: 'lien' }, uid()));
    }
    enCours(false); if (!ops.length) { dire(doublons > 1 ? 'Ces épingles sont déjà dans le carnet' : 'Cette épingle est déjà dans le carnet'); onFini(); return; }
    const nom = planches.find((p) => p.id === vers)?.data.nom; direAvecRetour(`${pluriel(ops.length, 'épingle rangée', 'épingles rangées')} dans « ${nom ?? 'À classer'} »${courts ? ', image à venir' : ''}`, agir(ops)); onFini(); if (nom && !planche) aller(`#/style/${vers}`);
  };
  return <div className="champs epingles">
    <ul className="mosaique">{liens.map((l) => <Trouvee key={l.url} l={l} retirer={() => exclure(new Set(non).add(l.url))} />)}</ul>
    {!planche && <Etiquette libelle="Dans quelle planche ?"><Choisir libelle="Dans quelle planche ?" options={[...planches.map((p) => [p.id, p.data.nom] as const), ['boite', 'Plus tard'] as const]} valeur={vers} onChange={choisir} /></Etiquette>}
    {liens.length === 1 && <Etiquette id="mot-epingle" libelle="Ce qui vous plaît"><input id="mot-epingle" value={note} onChange={(x) => ecrire(x.target.value)} placeholder="Les bougies, la couleur du ruban…" maxLength={400} /></Etiquette>}
    <div className="actions"><Bouton genre="plein" disabled={envoi} onClick={() => void ranger()}>{envoi ? 'Un instant…' : liens.length > 1 ? `Ajouter ${liens.length} épingles` : 'Ajouter l’épingle'}</Bouton></div>
  </div>;
}
export function FeuilleEpingles({ planche, depart, onFermer }: { planche?: Fiche<'planche'>; depart?: string; onFermer: () => void }) {
  const cle = `epingles-${planche?.id ?? ''}`; const b = useBrouillon(cle, { t: '' }); const zone = useRef<HTMLTextAreaElement>(null); const n = liensPinterest(b.v.t).length;
  useEffect(() => { if (depart && !b.v.t.includes(depart)) b.changer({ t: [b.v.t, depart].filter(Boolean).join('\n') }); }, [depart]); // eslint-disable-line
  const coller = () => void Promise.resolve(navigator.clipboard?.readText?.()).then((t) => { if (!t) throw new Error(); if (!liensPinterest(t).length) dire('Ce que vous avez copié ne contient pas de lien Pinterest'); else b.changer({ t: [b.v.t, t].filter(Boolean).join('\n') }); }).catch(() => { zone.current?.focus(); dire('Collez avec un appui long dans la zone'); });
  return <Feuille titre="Des épingles Pinterest" onFermer={onFermer}><div className="champs">
    <Etiquette id="epingles" libelle="Les liens des épingles" aide="Un ou plusieurs, l’un sous l’autre. Dans Pinterest : Partager, puis Copier le lien."><textarea id="epingles" ref={zone} data-depart="" rows={n ? 2 : 3} value={b.v.t} onChange={(x) => b.changer({ t: x.target.value })} placeholder="https://pin.it/…" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Etiquette>
    <div className="actions"><Bouton icone={<ClipboardPaste />} onClick={coller}>Coller</Bouton></div>
    {b.v.t.trim() && !n && <Note>Aucune épingle dans ce texte. Le lien commence par pin.it ou pinterest.</Note>}</div>
    <RangerEpingles texte={b.v.t} planche={planche?.id} onFini={() => { b.vider(); jeterBrouillon(cle); onFermer(); }} />
  </Feuille>;
}

import { createPortal } from 'react-dom';
import { createContext, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight, X } from 'lucide-react';
import { useEtat } from '../donnees/carnet.ts';
import type { Profil } from '../domaine/schema.ts';
import type { Etat } from '../domaine/types.ts';
import { aller, ouvrirFeuille, revenir } from './route.ts';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
const ENCRES: Record<Profil, string> = { Rebecca: '#C2452D', Laurent: '#2B4A9B' };
export const encreDe = (e: Etat, p: Profil | string | null | undefined) => (p === 'Ensemble' ? 'var(--encre)' : e.membres.find((m) => m.profil === p)?.encre ?? ENCRES[p as Profil] ?? 'var(--encre-2)');

/** Deux disques d'encre. Séparés, ils discutent ; superposés, ils sont d'accord. C'est aussi le logo. */
export function DeuxEncres({ taille = 24, etat = 'accord', gauche = true, droite = true, titre }: { taille?: number; etat?: 'loin' | 'proche' | 'accord' | 'reserve'; gauche?: boolean; droite?: boolean; titre?: string }) {
  const e = useEtat(); const d = { loin: 7.4, proche: 5.6, accord: 3.8, reserve: 3.8 }[etat];
  return (
    <svg className={cx('deux-encres', `signe-${etat}`)} width={taille * 1.5} height={taille} viewBox="0 0 36 24" role={titre ? 'img' : undefined} aria-label={titre} aria-hidden={titre ? undefined : true}>
      <g style={{ isolation: 'isolate' }}>
        {[[gauche, 'Rebecca', -d], [droite, 'Laurent', d]].map(([plein, p, x]) => (
          <circle key={p as string} cx={18} cy={12} r={plein ? 7.4 : 6.9} style={{ transform: `translateX(${x}px)`, fill: plein ? encreDe(e, p as Profil) : 'transparent', stroke: plein ? 'none' : encreDe(e, p as Profil), strokeWidth: plein ? 0 : 1.1, strokeDasharray: plein ? undefined : '2.2 1.7', mixBlendMode: 'multiply' }} />
        ))}
      </g>
      {etat === 'reserve' && <path d="M14.6 12.2l2.4 2.4 4.4-4.8" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
/** Le bouton « + » : le signe des deux encres, en grand, ouvert au milieu. */
export const SignePlus = () => { const e = useEtat(); return <svg className="signe-plus" width="82" height="56" viewBox="0 0 82 56" aria-hidden><g style={{ isolation: 'isolate' }}><circle cx="28" cy="28" r="26" fill={encreDe(e, 'Rebecca')} style={{ mixBlendMode: 'multiply' }} /><circle cx="54" cy="28" r="26" fill={encreDe(e, 'Laurent')} style={{ mixBlendMode: 'multiply' }} /></g><path d="M41 19.5v17M32.5 28h17" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>; };
export const Prenom = ({ p, main = false }: { p: string | null | undefined; main?: boolean }) => { const e = useEtat(); return <span className={cx('prenom', main && 'main')} style={{ color: encreDe(e, p) }}>{p}</span>; };
export const Initiale = ({ p }: { p: string | null | undefined }) => {
  const e = useEtat(); if (!p) return null;
  return p === 'Ensemble' ? <DeuxEncres taille={17} titre="Tous les deux" /> : <span className="initiale" style={{ color: encreDe(e, p) }} title={p}>{p[0]}</span>;
};

type PropsBouton = ButtonHTMLAttributes<HTMLButtonElement> & { genre?: 'plein' | 'contour' | 'texte' | 'danger'; icone?: ReactNode; petit?: boolean };
export const Bouton = ({ genre = 'contour', icone, petit, className, children, type = 'button', ...p }: PropsBouton) => <button type={type} className={cx('bouton', genre, petit && 'petit', className)} {...p}>{icone}{children && <span>{children}</span>}</button>;
export const BoutonIcone = ({ libelle, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { libelle: string }) => <button type="button" className={cx('bouton-icone', className)} aria-label={libelle} title={libelle} {...p}>{children}</button>;

export const useLarge = () => { const [l, p] = useState(() => matchMedia('(min-width: 1000px)').matches); useEffect(() => { const m = matchMedia('(min-width: 1000px)'); const f = () => p(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return l; };
/** Dans la page de droite : `ensemble`, on la ferme pour retrouver la vue entière ; `fixe`, elle reste toujours là. */
const ACote = createContext<'ensemble' | 'fixe' | null>(null);
/** À l'ordinateur, la navigation est toujours là : pas de flèche vers « Plus ». Une fiche ouverte à côté se ferme. */
function Retour({ vers }: { vers: string }) {
  const large = useLarge(); const aCote = useContext(ACote); const racine = !vers.slice(2).includes('/'); if (large && (vers === '#/plus' || (racine && aCote === 'fixe'))) return null;
  return large && aCote && racine ? <BoutonIcone libelle="Fermer la fiche" className="fermer-fiche" onClick={() => aller(vers)}><X /></BoutonIcone> : <BoutonIcone libelle="Retour" onClick={() => (large && aCote ? aller(vers) : revenir(vers))}><ArrowLeft /></BoutonIcone>;
}
export function Page({ titre, surtitre, retour, actions, children, large, sansTitre }: { titre: string; surtitre?: ReactNode; retour?: string; actions?: ReactNode; children: ReactNode; large?: boolean; sansTitre?: boolean }) {
  useEffect(() => { document.title = titre === 'Aujourd’hui' ? 'À deux' : `${titre} · À deux`; }, [titre]);
  return (
    <div className={cx('page', large && 'large')}>
      <header className="entete">
        <div className="marge">{retour && <Retour vers={retour} />}</div>
        <div className="entete-corps">{!sansTitre && <h1>{titre}</h1>}{surtitre && <div className="surtitre">{surtitre}</div>}</div>
        {actions && <div className="entete-actions">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
export const Section = ({ titre, action, children, id, note }: { titre?: ReactNode; action?: ReactNode; children: ReactNode; id?: string; note?: ReactNode }) => (
  <section className="section" id={id}>{(titre || action) && <div className="section-tete"><h2>{titre}</h2>{action}</div>}{note && <p className="note corps">{note}</p>}{children}</section>
);
/** Une ligne du cahier : ce qui la situe dans la marge, ce qu'elle dit ensuite. */
export function Ligne({ marge, titre, detail, droite, lien, onClick, chevron, faible, ici, children }: { ici?: boolean; marge?: ReactNode; titre: ReactNode; detail?: ReactNode; droite?: ReactNode; lien?: string; onClick?: () => void; chevron?: boolean; faible?: boolean; children?: ReactNode }) {
  const corps = <><span className="ligne-titre">{titre}</span>{detail && <span className="ligne-detail">{detail}</span>}</>;
  const actif = lien || onClick;
  return (
    <li className={cx('ligne', faible && 'faible', ici && 'ici')} aria-current={ici || undefined}>
      <div className="marge">{marge}</div>
      {actif ? <a className="ligne-corps" href={lien ?? '#'} onClick={(ev) => { if (onClick) { ev.preventDefault(); onClick(); } else if (!ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); aller(lien!); } }}>{corps}</a> : <div className="ligne-corps">{corps}</div>}
      {(droite || (chevron && actif)) && <div className="ligne-droite">{droite}{chevron && <ChevronRight className="chevron" aria-hidden />}</div>}
      {children && <div className="ligne-suite">{children}</div>}
    </li>
  );
}
export const Liste = ({ children, libelle }: { children: ReactNode; libelle?: string }) => <ul className="liste" aria-label={libelle}>{children}</ul>;
/** La barre d'une sélection en cours, posée au-dessus de tout, quel que soit le volet qui l'ouvre. */
export const BarreLot = ({ children }: { children: ReactNode }) => createPortal(<div className="barre-lot" role="toolbar" aria-label="Sélection">{children}</div>, document.body);
export const Vide = ({ titre, children, action }: { titre: string; children?: ReactNode; action?: ReactNode }) => <div className="vide"><p className="vide-titre">{titre}</p>{children && <p>{children}</p>}{action && <div className="actions">{action}</div>}</div>;
export const Note = ({ children, genre }: { children: ReactNode; genre?: 'alerte' | 'info' }) => <div className={cx('encart', genre)} role={genre === 'alerte' ? 'alert' : undefined}>{children}</div>;

export function Choisir<T extends string>({ options, valeur, onChange, libelle, plusieurs }: { options: readonly (readonly [T, ReactNode])[]; valeur: T | T[] | null | undefined; onChange: (v: T) => void; libelle: string; plusieurs?: boolean }) {
  return <div className="choisir" role={plusieurs ? 'group' : 'radiogroup'} aria-label={libelle}>{options.map(([k, l]) => { const on = Array.isArray(valeur) ? valeur.includes(k) : valeur === k; return <button key={k} type="button" role={plusieurs ? 'checkbox' : 'radio'} aria-checked={on} className={cx('pastille', on && 'on')} onClick={() => onChange(k)}>{l}</button>; })}</div>;
}
export function Onglets<T extends string>({ options, valeur, onChange }: { options: readonly (readonly [T, string])[]; valeur: T; onChange: (v: T) => void }) {
  return <div className="sous-onglets" role="tablist">{options.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={valeur === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

/** Feuille posée sur le cahier : monte du bas au téléphone, se centre à l'ordinateur. Le bouton retour d'Android la ferme. */
export function Feuille({ titre, onFermer, children, pied, large }: { titre: string; onFermer: () => void; children: ReactNode; pied?: ReactNode; large?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null); const fermer = useRef(onFermer); fermer.current = onFermer;
  useEffect(() => {
    const d = ref.current!; d.showModal(); // À l'ordinateur, on écrit tout de suite. Au téléphone, le clavier ne se lève pas tout seul, sauf pour chercher.
    d.querySelector<HTMLElement>(matchMedia('(min-width: 1000px)').matches ? '[data-depart], form :is(textarea, input[type=text], input[type=email], input:not([type]))' : '[data-depart=toujours]')?.focus();
    return ouvrirFeuille(() => fermer.current());
  }, []);
  return (
    <dialog ref={ref} className={cx('feuille', large && 'large')} aria-label={titre} onCancel={(e) => { e.preventDefault(); onFermer(); }} onClick={(e) => { if (e.target === ref.current) onFermer(); }}>
      <div className="feuille-corps">
        <header><h2>{titre}</h2><BoutonIcone libelle="Fermer" onClick={onFermer}><X /></BoutonIcone></header>
        <div className="feuille-contenu">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </dialog>
  );
}
export function Confirmer({ titre, texte, oui, danger, onOui, onNon }: { titre: string; texte: ReactNode; oui: string; danger?: boolean; onOui: () => void; onNon: () => void }) {
  return <Feuille titre={titre} onFermer={onNon} pied={<><Bouton onClick={onNon}>Garder</Bouton><Bouton genre={danger ? 'danger' : 'plein'} onClick={() => { onOui(); onNon(); }}>{oui}</Bouton></>}><p>{texte}</p></Feuille>;
}
export function Depliant({ titre, children, ouvert = false }: { titre: ReactNode; children: ReactNode; ouvert?: boolean }) {
  const [o, poser] = useState(ouvert);
  return <div className={cx('depliant', o && 'ouvert')}><button type="button" aria-expanded={o} onClick={() => poser(!o)}><ChevronRight aria-hidden /><span>{titre}</span></button>{o && <div className="depliant-corps">{children}</div>}</div>;
}
/**
 * Double page à l'ordinateur ; au téléphone, la liste ou la fiche.
 * `ensemble` : quand rien n'est ouvert, la liste occupe toute la largeur et devient une vue d'ensemble.
 */
export function DoublePage({ liste, detail, vide, ensemble }: { liste: ReactNode; detail: ReactNode | null; vide?: ReactNode; ensemble?: boolean }) {
  const large = useLarge(); if (!large) return <>{detail ?? liste}</>; const seule = !!ensemble && !detail;
  return <div className={cx('double-page', seule && 'seule')}><div className="gauche">{liste}</div>{!seule && <div className="droite"><ACote value={ensemble ? 'ensemble' : 'fixe'}>{detail ?? <div className="page"><div className="entete" />{vide}</div>}</ACote></div>}</div>;
}

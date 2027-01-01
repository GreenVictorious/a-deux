import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarHeart, CircleEllipsis, DatabaseBackup, Euro, Eye, FolderOpen, Globe, History, Inbox, ListChecks, Palette, Search, Settings, Sparkles, Store, Sun, Users } from 'lucide-react';
import { accueillir, fermer, marquerVu, ouvrir, quitter, useEtat, useStatut } from './donnees/carnet.ts';
import { copierSiBesoin, retrouverDossier } from './donnees/copies.ts';
import { recommencerDemo, transportDemo } from './donnees/demo.ts';
import { configure, personneConnue, sb, transportSupabase, type Personne } from './donnees/supabase.ts';
import { arrivees } from './domaine/alertes.ts';
import { attendentUnAvis } from './domaine/decisions.ts';
import { PROFILS, type Profil } from './domaine/schema.ts';
import { monProfil, projet, toutes } from './domaine/types.ts';
import { Ajouter } from './ui/ajouter.tsx';
import { Bouton, cx, DeuxEncres, encreDe } from './ui/base.tsx';
import { Cachet, Monogramme } from './ui/parures.tsx';
import { annoncer, taire, useMessage } from './ui/messages.ts';
import { CHANGER_DE_MAIN, Presence, retrouverAutre } from './ui/duo.tsx';
import { aller, useRoute } from './ui/route.ts';
import { Temoin } from './ui/synchro.tsx';
import { demanderTrouver, surDemande, TOUCHE, Trouver } from './ui/trouver.tsx';
import { Accueil } from './pages/accueil.tsx';
import { Connexion, Consentement } from './pages/connexion.tsx';
import { PremierPas } from './pages/premier-pas.tsx';

const page = <K extends string>(charger: () => Promise<Record<K, (p: never) => ReactNode>>, nom: K) => lazy(async () => ({ default: (await charger())[nom] as unknown as () => ReactNode }));
const ROUTES: Record<string, React.ComponentType> = {
  '': Accueil,
  decider: page(() => import('./pages/decider.tsx'), 'Decider'),
  invites: page(() => import('./pages/invites.tsx'), 'Invites'),
  budget: page(() => import('./pages/budget.tsx'), 'PageBudget'),
  plus: page(() => import('./pages/plus.tsx'), 'PagePlus'),
  prestataires: page(() => import('./pages/prestataires.tsx'), 'Prestataires'),
  comparer: page(() => import('./pages/comparer.tsx'), 'Comparer'),
  rechercher: page(() => import('./pages/rechercher.tsx'), 'Rechercher'),
  taches: page(() => import('./pages/taches.tsx'), 'Taches'),
  semaine: page(() => import('./pages/semaine.tsx'), 'Semaine'),
  style: page(() => import('./pages/style.tsx'), 'Style'),
  'a-classer': page(() => import('./pages/plus.tsx'), 'AClasser'),
  documents: page(() => import('./pages/documents.tsx'), 'Documents'),
  'jour-j': page(() => import('./pages/jour-j.tsx'), 'JourJ'),
  assistants: page(() => import('./pages/assistants.tsx'), 'Assistants'),
  historique: page(() => import('./pages/plus.tsx'), 'Historique'),
  sauvegarde: page(() => import('./pages/sauvegarde.tsx'), 'Sauvegarde'),
  reglages: page(() => import('./pages/reglages.tsx'), 'Reglages'),
};
/** Une page qui ne s'ouvre pas laisse la navigation en place, dit pourquoi et propose la suite. */
class Secours extends Component<{ children: ReactNode }, { e: Error | null }> {
  state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e }; }
  render() {
    if (!this.state.e) return this.props.children; const charge = /import|fetch|module|load/i.test(this.state.e.message);
    return <div className="page"><div className="vide"><p className="vide-titre">Cette page ne s’est pas ouverte</p><p>{charge && !navigator.onLine ? 'Elle n’est pas encore gardée sur cet appareil. Elle s’ouvrira au retour du réseau.' : 'Rien n’est perdu : ce que vous avez saisi est gardé. Rechargez pour reprendre.'}</p><div className="actions"><Bouton genre="plein" onClick={() => location.reload()}>Recharger</Bouton></div></div></div>;
  }
}
type Mode = 'chargement' | 'connexion' | 'carnet' | 'demo';
const estConsentement = () => /\/oauth\/consent\/?$/.test(location.pathname);

export function App() {
  const [mode, passer] = useState<Mode>('chargement'); const [profil, incarner] = useState<Profil>('Laurent'); const [tour, passerLaMain] = useState(0);
  const demo = async (p: Profil, deux = false) => { incarner(p); await ouvrir(transportDemo(p)); passer('demo'); if (deux) await accueillir(transportDemo(p === 'Laurent' ? 'Rebecca' : 'Laurent')); };
  useEffect(() => {
    if (import.meta.env.MODE === 'demo' || new URLSearchParams(location.search).has('demo')) { void demo('Laurent'); return; }
    if (!configure) { passer('connexion'); return; }
    const c = sb(); let ouvertPour = ''; let vivant = true;
    const entrer = (u: Personne) => { if (ouvertPour === u.id) return; ouvertPour = u.id; setTimeout(() => void ouvrir(transportSupabase(u, c)).then(() => { if (vivant) { passer('carnet'); return retrouverAutre(); } }), 0); };
    // Le carnet s'ouvre avec la personne connue de l'appareil, réseau ou pas ; la connexion se rafraîchit ensuite.
    const connue = personneConnue(); if (connue) entrer(connue);
    const { data } = c.auth.onAuthStateChange((_ev, session) => {
      if (session) { entrer(session.user); return; }
      if (personneConnue()) return;
      if (ouvertPour) { ouvertPour = ''; fermer(); } passer((m) => (m === 'demo' ? m : 'connexion'));
    });
    return () => { vivant = false; data.subscription.unsubscribe(); };
  }, [tour]); // eslint-disable-line
  useEffect(() => { const f = () => (mode === 'demo' ? void demo(profil === 'Laurent' ? 'Rebecca' : 'Laurent', true) : passerLaMain((n) => n + 1)); addEventListener(CHANGER_DE_MAIN, f); return () => removeEventListener(CHANGER_DE_MAIN, f); });
  if (mode === 'chargement') return <div className="ouverture"><Monogramme taille={150} titre="À deux" /></div>;
  if (mode === 'connexion') return <><Connexion onDemo={() => void demo('Laurent')} consentement={estConsentement()} /><Mot /></>;
  if (estConsentement()) return <><Consentement /><Mot /></>;
  return <Carnet demo={mode === 'demo' ? { profil, changer: (p) => void demo(p), quitter: import.meta.env.MODE === 'demo' ? undefined : () => { void quitter().then(() => { recommencerDemo(); location.href = location.pathname; }); } } : undefined} />;
}

const PRINCIPALES: [string, string, ReactNode][] = [['', 'Aujourd’hui', <Sun key="1" />], ['decider', 'À décider', null], ['invites', 'Invités', <Users key="3" />], ['budget', 'Budget', <Euro key="4" />], ['plus', 'Plus', <CircleEllipsis key="5" />]];
const AUTRES: [string, string, ReactNode][] = [
  ['prestataires', 'Prestataires', <Store key="b" />], ['rechercher', 'Recherche en ligne', <Globe key="a" />], ['style', 'Notre style', <Palette key="c" />], ['taches', 'Tâches', <ListChecks key="d" />], ['semaine', 'Point de la semaine', <Eye key="e" />],
  ['a-classer', 'À classer', <Inbox key="f" />], ['documents', 'Documents', <FolderOpen key="g" />], ['jour-j', 'Jour J', <CalendarHeart key="h" />], ['assistants', 'Assistants', <Sparkles key="i" />], ['historique', 'Historique', <History key="j" />], ['sauvegarde', 'Sauvegarde', <DatabaseBackup key="l" />], ['reglages', 'Réglages', <Settings key="k" />],
];
function Navigation({ onAjouter }: { onAjouter: () => void }) {
  const e = useEtat(); const { duo } = useStatut(); const r = useRoute(); const ici = r.chemin[0] ?? ''; const avis = attendentUnAvis(e, duo).length; const boite = toutes(e, 'idee').filter((i) => (i.data.statut ?? 'a_classer') === 'a_classer').length + e.propositions.filter((p) => p.statut === 'en_attente').length;
  const lien = ([k, l, i]: [string, string, ReactNode], actif: boolean) => (
    <a key={k} href={`#/${k}`} aria-current={actif ? 'page' : undefined} onClick={(x) => { x.preventDefault(); if (ici === k && r.chemin.length < 2) scrollTo({ top: 0, behavior: 'smooth' }); else aller(`#/${k}`); }}>
      {k === 'decider' ? <DeuxEncres taille={22} etat={avis ? 'loin' : 'proche'} droite={actif || !avis} gauche /> : i}<span>{l}</span>{((k === 'decider' && avis > 0) || (k === 'plus' && boite > 0) || (k === 'a-classer' && boite > 0)) && <b aria-label={`${k === 'decider' ? avis : boite} à voir`}>{k === 'decider' ? avis : boite}</b>}
    </a>
  );
  return (
    <>
      <nav className="navigation" aria-label="Principale">
        <a className="marque" href="#/"><Monogramme taille={52} /><span>À deux</span></a>
        <button type="button" className="ouvrir-trouver" onClick={demanderTrouver} aria-keyshortcuts="Control+K /"><Search aria-hidden /><span>Trouver</span><kbd>{TOUCHE}</kbd></button>
        <div className="principales">{PRINCIPALES.map((x) => lien(x, x[0] === ici || (x[0] === 'plus' && AUTRES.some((a) => a[0] === ici))))}</div>
        <div className="autres">{AUTRES.map((x) => lien(x, x[0] === ici))}</div>
        <div className="bas"><Presence /><Temoin /></div>
      </nav>
      <button type="button" className="ajouter" onClick={onAjouter} aria-label="Ajouter"><Cachet /></button>
    </>
  );
}
function Mot() {
  const m = useMessage();
  return <div className="mots" role="status" aria-live="polite" popover="manual" ref={(d) => { if (d && m && !d.matches(':popover-open')) d.showPopover(); else if (d && m) { d.hidePopover(); d.showPopover(); } else if (d?.matches(':popover-open')) d.hidePopover(); }}>{m && <div key={m.n} className={cx('mot', m.genre)}><span>{m.texte}</span>{m.action && <button type="button" onClick={() => { m.action!.faire(); taire(); }}>{m.action.libelle}</button>}</div>}</div>;
}
const PAGES = [...PRINCIPALES, ...AUTRES].filter(([k]) => k !== 'plus').map(([k, titre]) => ({ cle: `page-${k}`, titre, detail: 'Page', lien: `#/${k}` }));
/** À l'ordinateur : trouver, ajouter, passer d'une ligne à l'autre, fermer. Jamais pendant qu'on écrit. */
function useClavier(trouver: () => void, ajouter: () => void, actif: boolean) {
  useEffect(() => {
    if (!actif) return;
    const touche = (x: KeyboardEvent) => {
      const c = x.target instanceof HTMLElement ? x.target : null; const occupe = !!document.querySelector('dialog[open], .explorer');
      if ((x.ctrlKey || x.metaKey) && !x.altKey && !x.shiftKey && x.key.toLowerCase() === 'k') { x.preventDefault(); if (!occupe) trouver(); return; }
      if (occupe || x.ctrlKey || x.metaKey || x.altKey || c?.closest('input, textarea, select, [contenteditable]')) return;
      if (x.key === '/') { x.preventDefault(); trouver(); }
      else if (x.key.toLowerCase() === 'n') { x.preventDefault(); ajouter(); }
      else if (x.key === 'Escape') document.querySelector<HTMLElement>('.fermer-fiche')?.click();
      else if ((x.key === 'ArrowDown' || x.key === 'ArrowUp') && c?.closest('.double-page > .gauche')) {
        const l = [...document.querySelectorAll<HTMLAnchorElement>('.double-page > .gauche a.ligne-corps')]; const i = l.indexOf(c as HTMLAnchorElement); const v = l[i + (x.key === 'ArrowDown' ? 1 : -1)];
        if (i >= 0 && v) { x.preventDefault(); v.focus(); if (!document.querySelector('.double-page.seule')) v.click(); }
      }
    };
    // Un fichier lâché à côté ne doit jamais remplacer le carnet dans l'onglet.
    const fichier = (x: DragEvent) => { if (x.dataTransfer?.types.includes('Files') && !x.defaultPrevented) { x.preventDefault(); x.dataTransfer.dropEffect = 'none'; } };
    addEventListener('keydown', touche); addEventListener('dragover', fichier); addEventListener('drop', fichier);
    return () => { removeEventListener('keydown', touche); removeEventListener('dragover', fichier); removeEventListener('drop', fichier); };
  }, [actif]); // eslint-disable-line
}
function Carnet({ demo }: { demo?: { profil: Profil; changer: (p: Profil) => void; quitter?: () => void } }) {
  const e = useEtat(); const s = useStatut(); const r = useRoute(); const [ajout, ajouter] = useState(false); const [cherche, chercher] = useState(false); const p = projet(e); const moi = monProfil(e);
  useEffect(() => { const x = p?.data.accent; if (x) document.documentElement.style.setProperty('--accent', x); else document.documentElement.style.removeProperty('--accent'); }, [p?.data.accent]);
  useEffect(() => { if (r.q.get('ajouter')) { aller('#/', { remplacer: true }); ajouter(true); } }, [r]);
  // « Vu » veut dire vu : seul Aujourd'hui raconte ce qui a changé, lui seul peut le noter comme lu.
  const accueil = !r.chemin[0];
  useEffect(() => { if (!s.pret || !e.espace.seq || !accueil) return; const t = setTimeout(() => { if (document.visibilityState === 'visible') marquerVu(e.espace.seq); }, 8000); return () => clearTimeout(t); }, [e.espace.seq, s.pret, accueil]);
  // Ce que l'autre ajoute se dit tout de suite, où que l'on soit, sauf si la page ouverte le montre déjà.
  const repere = useRef<{ moi: string; seq: number } | null>(null);
  useEffect(() => {
    if (!s.pret || !e.espace.seq) return; const avant = repere.current; repere.current = { moi: e.moi, seq: e.espace.seq }; if (demo || avant?.moi !== e.moi || avant.seq >= e.espace.seq) return;
    const a = arrivees(e, avant.seq, s.duo); if (a && (a.lien === '#/' || a.lien.split('/')[1] !== r.chemin[0])) annoncer(a.texte, { libelle: 'Voir', faire: () => aller(a.lien) });
  }, [e.espace.seq, e.moi, s.pret]); // eslint-disable-line
  // La copie automatique, si un dossier a été choisi sur cet ordinateur. Elle attend que tout soit calme et enregistré.
  useEffect(() => { if (s.pret && e.moi) void retrouverDossier(); }, [s.pret, e.moi]);
  useEffect(() => { if (!s.pret || !s.enLigne || s.attente) return; const t = setTimeout(() => void copierSiBesoin(), 6000); return () => clearTimeout(t); }, [s.pret, s.enLigne, s.attente, s.derniere]);
  useEffect(() => surDemande(() => chercher(true)), []); useClavier(() => chercher(true), () => ajouter(true), !!p);
  if (!s.pret) return <div className="ouverture"><Monogramme taille={150} titre="À deux" />{!s.enLigne && <p>Le premier chargement demande une connexion.</p>}</div>;
  if (s.panne) return <div className="ouverture"><Monogramme taille={150} titre="À deux" /><p>{s.panne}</p><Bouton onClick={() => void quitter()}>Se déconnecter</Bouton></div>;
  if (!p) return <><PremierPas naissance /><Mot /></>;
  const Vue = ROUTES[r.chemin[0] ?? ''] ?? ROUTES[''];
  return (
    <div className="app" style={{ '--rebecca': encreDe(e, 'Rebecca'), '--laurent': encreDe(e, 'Laurent'), '--mienne': encreDe(e, moi) } as React.CSSProperties}>
      {demo && <div className="bandeau-demo"><span>Exemple fictif</span><div role="radiogroup" aria-label="Voir en tant que">{PROFILS.map((x) => <button key={x} type="button" role="radio" aria-checked={demo.profil === x} style={{ color: encreDe(e, x) }} onClick={() => demo.changer(x)}>{x}</button>)}</div>{demo.quitter && <button type="button" onClick={demo.quitter}>Quitter</button>}</div>}
      <Navigation onAjouter={() => ajouter(true)} />
      <main><Secours key={r.chemin[0] ?? ''}><Suspense fallback={<div className="page" aria-busy="true"><div className="entete" /></div>}><Vue key={`${r.chemin[0] ?? ''} ${e.moi}`} /></Suspense></Secours></main>
      {ajout && <Ajouter onFermer={() => ajouter(false)} />}{cherche && <Trouver pages={PAGES} onFermer={() => chercher(false)} />}
      <Mot />
    </div>
  );
}

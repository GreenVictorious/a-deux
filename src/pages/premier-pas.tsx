import { useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { agir, etatCourant, useEtat } from '../donnees/carnet.ts';
import { useBrouillon } from '../donnees/brouillons.ts';
import { proposerEnveloppes, HYPOTHESE_REPARTITION } from '../domaine/budget.ts';
import { creer, demarrage } from '../domaine/metier.ts';
import { monProfil, type Operation } from '../domaine/types.ts';
import { Bouton, BoutonIcone, Choisir, DeuxEncres, Note } from '../ui/base.tsx';
import { ChampNeuf } from '../ui/champs.tsx';
import { dire } from '../ui/messages.ts';

type R = { date?: string; periode?: string; periode_debut?: string; secteur?: string; effectif_min?: number; effectif_max?: number; plafond?: number; ceremonies: string[]; mes: string[]; siennes: string[] };
export const PRIORITES = ['Le lieu', 'Le repas', 'Danser tard', 'Les photos', 'Le temps avec nos proches', 'La cérémonie', 'La décoration', 'La simplicité', 'La tenue', 'La musique', 'Les enfants', 'Le voyage après'];
export function TroisPriorites({ valeur, onChange }: { valeur: string[]; onChange: (v: string[]) => void }) {
  const [t, ecrire] = useState(''); const plein = valeur.length >= 3; const l = [...new Set([...PRIORITES, ...valeur])];
  return <div className="priorites"><Choisir plusieurs libelle="Trois priorités" options={l.map((x) => [x, <>{valeur.includes(x) && <b className="rang">{valeur.indexOf(x) + 1}</b>}{x}</>] as const)} valeur={valeur} onChange={(x) => { if (valeur.includes(x)) onChange(valeur.filter((y) => y !== x)); else if (!plein) onChange([...valeur, x]); else dire('Trois au plus : retirez-en une d’abord'); }} />
    {!plein && <form className="actions" onSubmit={(ev) => { ev.preventDefault(); if (t.trim()) { onChange([...valeur, t.trim().slice(0, 60)]); ecrire(''); } }}><input aria-label="Une autre priorité" placeholder="Autre chose…" value={t} onChange={(x) => ecrire(x.target.value)} /><Bouton petit type="submit" disabled={!t.trim()}>Ajouter</Bouton></form>}</div>;
}
/** Une question par écran, toutes facultatives. Rien n'est écrit avant la fin, et tout se modifie ensuite. */
export function PremierPas({ naissance }: { naissance?: boolean }) {
  const e = useEtat(); const b = useBrouillon<R>('premier-pas', { secteur: 'Yvelines', ceremonies: ['civile'], mes: [], siennes: [] }); const [n, aller] = useState(0); const [envoi, enCours] = useState(false); const v = b.v; const moi = monProfil(e) ?? 'Laurent'; const autre = moi === 'Laurent' ? 'Rebecca' : 'Laurent';
  const champ = (cle: keyof R, o: Partial<Parameters<typeof ChampNeuf>[0]> = {}) => <ChampNeuf type="projet" cle={cle} valeur={v[cle]} onChange={(x) => b.changer({ [cle]: x ?? undefined })} {...o} />;
  const finir = async (vide: boolean) => {
    enCours(true); const base = demarrage(); const reserve = v.plafond ? Math.round((v.plafond * 0.08) / 10000) * 10000 : 0;
    const ops: Operation[] = vide ? base : base.map((o) => (o.action === 'creer' && o.type === 'projet' ? { ...o, champs: { ...o.champs, ...Object.fromEntries(Object.entries({ date: v.date, periode: v.periode, secteur: v.secteur, effectif_min: v.effectif_min, effectif_max: v.effectif_max, plafond: v.plafond, ...(v.plafond ? { reserve, hypotheses: HYPOTHESE_REPARTITION } : {}), ceremonies: v.ceremonies.length ? v.ceremonies : undefined }).filter(([, x]) => x !== undefined)), ...(v.mes.length ? { priorites: { [moi]: v.mes } } : {}), accueil_fait: true } }
      : o.action === 'creer' && o.type === 'moment' && v.date ? { ...o, champs: { ...o.champs, date: o.champs.genre === 'brunch' ? new Date(Date.parse(`${v.date}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : v.date } } : o));
    if (!vide && v.plafond) proposerEnveloppes(v.plafond, reserve, v.mes).forEach((x, i) => ops.push(creer('poste', { nom: x.nom, categorie: x.categorie, enveloppe: x.enveloppe, ordre: i + 1 })));
    const r = await agir(ops, { resume: 'Ouverture du carnet' }).fin; enCours(false); if (r.statut === 'applique') b.vider(); else if (![...etatCourant().fiches.values()].some((f) => f.type === 'projet')) dire(r.message ?? 'Le carnet n’a pas pu être ouvert', { genre: 'erreur' });
  };
  const pas: { q: string; aide?: string; c: ReactNode }[] = [
    { q: 'À quand le mariage ?', aide: 'Une saison suffit. Une date exacte déclenche le rétroplanning.', c: <>{champ('periode', { libelle: 'Une période', placeholder: 'Début d’automne 2028' })}{champ('date', { libelle: 'Ou une date déjà choisie' })}</> },
    { q: 'Autour d’où ?', aide: 'Les Yvelines sont proposées au départ. Écrivez une ville, un département ou une région.', c: <>{champ('secteur', { libelle: 'Secteur' })}<div className="champ"><label>Vos cérémonies</label><Choisir plusieurs libelle="Cérémonies" options={[['civile', 'À la mairie'], ['religieuse', 'Religieuse'], ['laique', 'Laïque']]} valeur={v.ceremonies} onChange={(x) => b.changer({ ceremonies: v.ceremonies.includes(x) ? v.ceremonies.filter((y) => y !== x) : [...v.ceremonies, x] })} /></div></> },
    { q: 'Combien serez-vous ?', aide: 'Une fourchette large convient très bien.', c: <div className="deux">{champ('effectif_min', { libelle: 'Au moins' })}{champ('effectif_max', { libelle: 'Au plus' })}</div> },
    { q: 'Quel montant ne pas dépasser ?', aide: 'Il sert de repère à tous les autres chiffres. Vous pouvez en reparler avant de l’écrire.', c: champ('plafond', { libelle: 'Plafond, tout compris' }) },
    { q: `${moi}, qu’est-ce qui compte le plus ?`, aide: `Trois choses, dans l’ordre. ${autre} donnera les siennes de son côté.`, c: <TroisPriorites valeur={v.mes} onChange={(mes) => b.changer({ mes })} /> },
  ];
  const p = pas[n - 1];
  if (!n) return <main className="seuil"><DeuxEncres taille={72} titre="À deux" /><h1>Votre carnet est vide, et c’est très bien.</h1><p>Cinq questions pour le mettre à votre mesure. Aucune n’est obligatoire, et chaque réponse se change ensuite.</p><div className="pile"><Bouton genre="plein" onClick={() => aller(1)}>Commencer</Bouton><Bouton genre="texte" disabled={envoi} onClick={() => void finir(true)}>Plus tard, ouvrir le carnet</Bouton></div>{!naissance && <Note>Tout est modifiable dans les réglages.</Note>}</main>;
  return <main className="seuil pas"><div className="pas-tete"><BoutonIcone libelle="Question précédente" onClick={() => aller(n - 1)}><ArrowLeft /></BoutonIcone><span className="discret">{n} sur {pas.length}</span></div><h1 key={n}>{p.q}</h1><p>{p.aide}</p><div className="champs">{p.c}</div><div className="pile"><Bouton genre="plein" disabled={envoi} onClick={() => (n === pas.length ? void finir(false) : aller(n + 1))}>{n === pas.length ? (envoi ? 'Un instant…' : 'Ouvrir le carnet') : 'Continuer'}</Bouton>{n < pas.length && <Bouton genre="texte" onClick={() => aller(n + 1)}>Passer</Bouton>}</div></main>;
}

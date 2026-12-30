/** Se prononcer, chacun pour soi. Rien ici ne permet de répondre à la place de l'autre. */
import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { donnerAccord, donnerAvis, retirerAvis, useEtat } from '../donnees/carnet.ts';
import { etatChoix, LIBELLE_AVIS, LIBELLE_STATUT, type EtatChoix, type StatutChoix } from '../domaine/decisions.ts';
import { monProfil, type Etat, type ValeurAvis } from '../domaine/types.ts';
import type { Profil } from '../domaine/schema.ts';
import { Bouton, cx, DeuxEncres, encreDe, Prenom } from './base.tsx';
import { useDuo } from './duo.tsx';

const VALEURS = ['adore', 'pourquoi_pas', 'sans_moi'] as const;
const donne = (c: EtatChoix, p: string) => { const a = c.avis.find((x) => x.profil === p); return !!(a && (a.avis?.valeur || a.accord || a.cache)); };
export function SigneChoix({ sujet, option = '', taille = 20, avecTexte }: { sujet: string; option?: string; taille?: number; avecTexte?: boolean }) {
  const e = useEtat(); const c = etatChoix(e, sujet, option); const g = donne(c, 'Rebecca'); const d = donne(c, 'Laurent');
  const dessin = c.statut === 'reserve' ? 'reserve' : c.statut === 'accord' ? 'accord' : g && d ? 'proche' : 'loin';
  return <span className="signe-choix"><DeuxEncres taille={taille} etat={dessin} gauche={g || c.statut === 'reserve'} droite={d || c.statut === 'reserve'} titre={LIBELLE_STATUT[c.statut]} />{avecTexte && <span>{LIBELLE_STATUT[c.statut]}</span>}</span>;
}
export const EtiquetteStatut = ({ s }: { s: StatutChoix }) => <span className={cx('statut', s)}>{LIBELLE_STATUT[s]}</span>;

const phraseADeux = (c: EtatChoix): string => (c.statut === 'accord' ? 'Vous êtes d’accord tous les deux.' : c.statut === 'reserve' ? 'C’est réservé.' : c.statut === 'a_revoir' ? `Un accord a été donné avant ce changement : ${[...new Set(c.avis.flatMap((a) => a.perime))].join(', ').toLowerCase()}. À confirmer à nouveau.` : '');
function phrase(e: Etat, c: EtatChoix): string {
  const autre = c.avis.find((a) => a.userId !== e.moi); const moi = c.avis.find((a) => a.userId === e.moi);
  if (c.statut === 'accord') return 'Vous êtes d’accord tous les deux.';
  if (c.statut === 'reserve') return 'C’est réservé.';
  if (c.statut === 'a_revoir') return `Un accord a été donné avant ce changement : ${[...new Set(c.avis.flatMap((a) => a.perime))].join(', ').toLowerCase()}. À confirmer à nouveau.`;
  if (!autre) return 'L’autre profil n’a pas encore rejoint le carnet.';
  if (moi?.accord) return `Il manque l’accord de ${autre.profil}.`;
  if (autre.accord) return `${autre.profil} est d’accord. Il ne manque que vous.`;
  if (autre.cache) return `${autre.profil} a répondu. Vous le découvrirez à la révélation.`;
  return '';
}
type Voix = { sujet: string; option: string; groupe: string | null; commentaire: boolean; qui: string; profil: Profil; nomme: boolean };
/** La ligne d'une personne : ses trois réponses, son mot. Ce qu'elle choisit part avec son propre compte. */
function Voix({ sujet, option, groupe, commentaire, qui, profil, nomme }: Voix) {
  const e = useEtat(); const a = etatChoix(e, sujet, option).avis.find((x) => x.userId === qui)?.avis; const [ecrit, poser] = useState<string | null>(null); const encre = encreDe(e, profil);
  const voter = (v: ValeurAvis) => (a?.valeur === v ? retirerAvis(sujet, 'avis', option, qui) : donnerAvis(sujet, v, { commentaire: a?.commentaire, option, groupe, qui }));
  return (
    <div className="voix" style={{ '--mienne': encre } as React.CSSProperties}>
      {nomme && <p className="voix-nom"><Prenom p={profil} /></p>}
      <div className="votes" role="radiogroup" aria-label={nomme ? `Avis de ${profil}` : 'Mon avis'}>
        {VALEURS.map((v) => <button key={v} type="button" role="radio" aria-checked={a?.valeur === v} onClick={() => voter(v)}>{LIBELLE_AVIS[v]}</button>)}
      </div>
      {commentaire && (ecrit !== null
        ? <form className="mon-mot" onSubmit={(ev) => { ev.preventDefault(); donnerAvis(sujet, (a?.valeur as ValeurAvis) ?? null, { commentaire: ecrit, option, groupe, qui }); poser(null); }}><textarea autoFocus rows={2} maxLength={2000} value={ecrit} aria-label={nomme ? `Commentaire de ${profil}` : 'Mon commentaire'} placeholder="Ce qui me plaît, ce qui me gêne…" onChange={(x) => poser(x.target.value)} onKeyDown={(x) => { if (x.key === 'Enter' && (x.metaKey || x.ctrlKey)) x.currentTarget.form?.requestSubmit(); }} /><div className="actions"><Bouton petit onClick={() => poser(null)}>Annuler</Bouton><Bouton petit genre="plein" type="submit">Garder</Bouton></div></form>
        : a?.commentaire ? <button type="button" className="mon-commentaire main" style={{ color: encre }} onClick={() => poser(a.commentaire ?? '')} aria-label={nomme ? `Modifier le commentaire de ${profil}` : 'Modifier mon commentaire'}>{a.commentaire}</button>
          : <Bouton genre="texte" petit icone={<MessageCircle />} aria-label={nomme ? `Ajouter un mot de ${profil}` : undefined} onClick={() => poser('')}>Ajouter un mot</Bouton>)}
    </div>
  );
}
export function BlocChoix({ sujet, option = '', groupe = null, accord = true, commentaire = true, compact }: { sujet: string; option?: string; groupe?: string | null; accord?: boolean; commentaire?: boolean; compact?: boolean }) {
  const e = useEtat(); const duo = useDuo(); const c = etatChoix(e, sujet, option); const moi = monProfil(e);
  // Un avis secret reste secret, même assis côte à côte : seule la personne au clavier répond.
  const secret = !!groupe && e.devoilements.filter((d) => d.groupe === groupe).length < 2; const ensemble = !!duo && !secret;
  const presents = c.avis.filter((a) => a.userId === e.moi || (ensemble && a.userId === duo!.user_id)).sort((a, b) => b.profil.localeCompare(a.profil)); const autres = c.avis.filter((a) => !presents.includes(a));
  const p = ensemble ? phraseADeux(c) : phrase(e, c); const accorder = (a: (typeof presents)[number]) => (a.accord && !a.perime.length ? retirerAvis(sujet, 'accord', option, a.userId) : donnerAccord(sujet, option, a.userId));
  return (
    <div className={cx('choix', compact && 'compact', ensemble && 'a-deux')}>
      <div className="les-voix">{presents.map((a) => <Voix key={a.userId} sujet={sujet} option={option} groupe={groupe} commentaire={commentaire} qui={a.userId} profil={a.profil} nomme={ensemble} />)}</div>
      {autres.map((a) => (a.avis?.valeur || a.cache || a.avis?.commentaire) ? <p key={a.profil} className="avis-autre"><Prenom p={a.profil} /> <span>{a.cache ? 'a répondu en secret' : a.avis?.valeur ? LIBELLE_AVIS[a.avis.valeur as ValeurAvis].toLowerCase() : ''}</span>{a.avis?.commentaire && <q className="main" style={{ color: encreDe(e, a.profil) }}>{a.avis.commentaire}</q>}</p> : null)}
      {accord && e.membres.length > 0 && !groupe && (
        <div className={cx('accord', c.statut)}>
          <SigneChoix sujet={sujet} option={option} taille={30} />
          <div><strong>{LIBELLE_STATUT[c.statut]}</strong>{p && <p>{p}</p>}
            {c.statut !== 'reserve' && <div className="accords">{presents.map((a) => {
              const oui = a.accord && !a.perime.length; const nom = ensemble ? a.profil : null;
              return <Bouton key={a.userId} petit genre={oui ? 'texte' : 'plein'} style={ensemble && !oui ? { background: encreDe(e, a.profil) } : undefined} onClick={() => accorder(a)}>{oui ? (nom ? `Retirer l’accord de ${nom}` : 'Retirer mon accord') : a.accord ? (nom ? `${nom} : toujours d’accord` : 'Toujours d’accord') : nom ? `${nom} est d’accord` : 'Je suis d’accord'}</Bouton>;
            })}</div>}</div>
        </div>
      )}
      {duo && secret && moi && <p className="discret">Avis secrets : à {duo.profil} de répondre avec le clavier, ou depuis son téléphone.</p>}
    </div>
  );
}

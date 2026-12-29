/** Se prononcer, chacun pour soi. Rien ici ne permet de répondre à la place de l'autre. */
import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { donnerAccord, donnerAvis, retirerAvis, useEtat } from '../donnees/carnet.ts';
import { etatChoix, LIBELLE_AVIS, LIBELLE_STATUT, type EtatChoix, type StatutChoix } from '../domaine/decisions.ts';
import { monProfil, type Etat, type ValeurAvis } from '../domaine/types.ts';
import { Bouton, cx, DeuxEncres, encreDe, Prenom } from './base.tsx';

const VALEURS = ['adore', 'pourquoi_pas', 'sans_moi'] as const;
const donne = (c: EtatChoix, p: string) => { const a = c.avis.find((x) => x.profil === p); return !!(a && (a.avis?.valeur || a.accord || a.cache)); };
export function SigneChoix({ sujet, option = '', taille = 20, avecTexte }: { sujet: string; option?: string; taille?: number; avecTexte?: boolean }) {
  const e = useEtat(); const c = etatChoix(e, sujet, option); const g = donne(c, 'Rebecca'); const d = donne(c, 'Laurent');
  const dessin = c.statut === 'reserve' ? 'reserve' : c.statut === 'accord' ? 'accord' : g && d ? 'proche' : 'loin';
  return <span className="signe-choix"><DeuxEncres taille={taille} etat={dessin} gauche={g || c.statut === 'reserve'} droite={d || c.statut === 'reserve'} titre={LIBELLE_STATUT[c.statut]} />{avecTexte && <span>{LIBELLE_STATUT[c.statut]}</span>}</span>;
}
export const EtiquetteStatut = ({ s }: { s: StatutChoix }) => <span className={cx('statut', s)}>{LIBELLE_STATUT[s]}</span>;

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
export function BlocChoix({ sujet, option = '', groupe = null, accord = true, commentaire = true, compact }: { sujet: string; option?: string; groupe?: string | null; accord?: boolean; commentaire?: boolean; compact?: boolean }) {
  const e = useEtat(); const c = etatChoix(e, sujet, option); const moi = monProfil(e); const [ecrit, poser] = useState<string | null>(null);
  const mien = c.monAvis; const autres = c.avis.filter((a) => a.userId !== e.moi);
  const voter = (v: ValeurAvis) => (mien?.valeur === v ? retirerAvis(sujet, 'avis', option) : donnerAvis(sujet, v, { commentaire: mien?.commentaire, option, groupe }));
  const p = phrase(e, c); const monAccord = c.avis.find((a) => a.userId === e.moi);
  return (
    <div className={cx('choix', compact && 'compact')}>
      <div className="votes" role="radiogroup" aria-label="Mon avis" style={{ '--mienne': encreDe(e, moi) } as React.CSSProperties}>
        {VALEURS.map((v) => <button key={v} type="button" role="radio" aria-checked={mien?.valeur === v} onClick={() => voter(v)}>{LIBELLE_AVIS[v]}</button>)}
      </div>
      {autres.map((a) => (a.avis?.valeur || a.cache || a.avis?.commentaire) ? <p key={a.profil} className="avis-autre"><Prenom p={a.profil} /> <span>{a.cache ? 'a répondu en secret' : a.avis?.valeur ? LIBELLE_AVIS[a.avis.valeur as ValeurAvis].toLowerCase() : ''}</span>{a.avis?.commentaire && <q className="main" style={{ color: encreDe(e, a.profil) }}>{a.avis.commentaire}</q>}</p> : null)}
      {commentaire && (ecrit !== null
        ? <form className="mon-mot" onSubmit={(ev) => { ev.preventDefault(); donnerAvis(sujet, (mien?.valeur as ValeurAvis) ?? null, { commentaire: ecrit, option, groupe }); poser(null); }}><textarea autoFocus rows={2} maxLength={2000} value={ecrit} aria-label="Mon commentaire" placeholder="Ce qui me plaît, ce qui me gêne…" onChange={(x) => poser(x.target.value)} /><div className="actions"><Bouton petit onClick={() => poser(null)}>Annuler</Bouton><Bouton petit genre="plein" type="submit">Garder</Bouton></div></form>
        : mien?.commentaire ? <button type="button" className="mon-commentaire main" style={{ color: encreDe(e, moi) }} onClick={() => poser(mien.commentaire ?? '')} aria-label="Modifier mon commentaire">{mien.commentaire}</button>
          : <Bouton genre="texte" petit icone={<MessageCircle />} onClick={() => poser('')}>Ajouter un mot</Bouton>)}
      {accord && e.membres.length > 0 && !groupe && (
        <div className={cx('accord', c.statut)}>
          <SigneChoix sujet={sujet} option={option} taille={30} />
          <div><strong>{LIBELLE_STATUT[c.statut]}</strong>{p && <p>{p}</p>}
            {c.statut !== 'reserve' && (monAccord?.accord && !monAccord.perime.length ? <Bouton petit genre="texte" onClick={() => retirerAvis(sujet, 'accord', option)}>Retirer mon accord</Bouton> : <Bouton petit genre="plein" onClick={() => donnerAccord(sujet, option)}>{monAccord?.accord ? 'Toujours d’accord' : 'Je suis d’accord'}</Bouton>)}</div>
        </div>
      )}
    </div>
  );
}

/**
 * À deux devant le même ordinateur.
 * Chacun s'y connecte une fois avec son mot de passe ; ensuite, chacun répond sur sa ligne et son avis part avec son propre compte.
 * Une seule personne tient le clavier : c'est elle qui signe les ajouts et les changements.
 */
import { useState, type FormEvent } from 'react';
import { Keyboard, LogOut, Repeat2, UserPlus } from 'lucide-react';
import { accueillir, etatCourant, laisser, leTransport, synchroniser, toutEstParti, useEtat, useStatut } from '../donnees/carnet.ts';
import { transportDemo } from '../donnees/demo.ts';
import { effacerBase } from '../donnees/idb.ts';
import { autreConnu, passerLeClavier, rejoindre, sbAutre, seConnecter, transportSupabase } from '../donnees/supabase.ts';
import type { Profil } from '../domaine/schema.ts';
import { autreMembre, monProfil, type Membre } from '../domaine/types.ts';
import { Bouton, cx, encreDe, Feuille, Note, Prenom } from './base.tsx';
import { Etiquette } from './champs.tsx';
import { dire } from './messages.ts';

/** L'autre, s'il est là lui aussi. */
export function useDuo(): Membre | null { const e = useEtat(); const { duo } = useStatut(); return e.membres.find((m) => m.user_id === duo) ?? null; }
export const CHANGER_DE_MAIN = 'a-deux:changer-de-main';

/** Au démarrage : si l'autre s'est déjà connecté ici, il est toujours là. */
let oublier: (() => void) | null = null;
export async function retrouverAutre(): Promise<void> {
  oublier?.(); oublier = null; const u = autreConnu(); if (!u) { await laisser(); return; }
  if (!etatCourant().membres.length) return;
  try { await accueillir(transportSupabase(u, sbAutre())); } catch { await sbAutre().auth.signOut({ scope: 'local' }).catch(() => undefined); await laisser(); return; }
  // Son mot de passe a changé, ou son accès a été fermé ailleurs : il n'est plus là.
  const { data } = sbAutre().auth.onAuthStateChange((_ev, s) => { if (!s && !autreConnu()) void laisser(); }); oublier = () => data.subscription.unsubscribe();
}
export function changerDeMain(vers: string) {
  if (!toutEstParti()) { dire('Un changement attend encore. Passez le clavier quand « Enregistré » s’affiche.', { genre: 'erreur' }); return; }
  if (leTransport().genre !== 'demo') passerLeClavier();
  dispatchEvent(new CustomEvent(CHANGER_DE_MAIN)); dire(`${vers} tient le clavier`);
}
async function raccompagner(id: string) {
  if (leTransport().genre !== 'demo') { await sbAutre().auth.signOut({ scope: 'local' }).catch(() => undefined); await effacerBase(`a-deux-${id}`); }
  await laisser();
}

/** Deux places devant l'écran. Vide, la seconde attend en pointillé, comme un avis qui manque. */
export function Presence() {
  const e = useEtat(); const duo = useDuo(); const moi = monProfil(e); const nom: Profil = moi === 'Laurent' ? 'Rebecca' : 'Laurent'; const [ouvert, ouvrir] = useState<'accueil' | 'detail' | null>(null);
  if (!moi) return null;
  const place = (p: Profil) => {
    const clavier = p === moi; const la = clavier || !!duo;
    return <button key={p} type="button" className={cx('place-ecran', clavier && 'clavier', !la && 'absente')} style={{ '--encre-place': encreDe(e, p) } as React.CSSProperties} onClick={() => (!la ? ouvrir('accueil') : clavier ? ouvrir('detail') : changerDeMain(p))} aria-label={!la ? `${p} est là aussi` : clavier ? `${p} tient le clavier` : `Passer le clavier à ${p}`} title={!la ? `${p} est là aussi ?` : clavier ? undefined : `Passer le clavier à ${p}`}><i aria-hidden /><span>{p}{!la && <small>est là ?</small>}</span>{clavier && duo && <Keyboard aria-hidden />}</button>;
  };
  return <div className="presence-ecran" role="group" aria-label="Devant cet écran">{(['Rebecca', 'Laurent'] as const).map(place)}{ouvert === 'accueil' && <Accueillir nom={nom} onFermer={() => ouvrir(null)} />}{ouvert === 'detail' && <DevantEcran onFermer={() => ouvrir(null)} />}</div>;
}
function DevantEcran({ onFermer }: { onFermer: () => void }) {
  const e = useEtat(); const duo = useDuo(); const moi = monProfil(e)!; const [accueil, ouvrir] = useState(false); const nom: Profil = moi === 'Laurent' ? 'Rebecca' : 'Laurent';
  if (accueil) return <Accueillir nom={nom} onFermer={onFermer} />;
  return <Feuille titre="Devant cet écran" onFermer={onFermer}>
    <p><Prenom p={moi} /> tient le clavier : ce qui s’ajoute ou se modifie porte son nom.</p>
    {duo ? <><p><Prenom p={duo.profil} /> est là aussi. Chacun répond sur sa ligne, avec son propre compte.</p><div className="actions"><Bouton genre="plein" icone={<Repeat2 />} onClick={() => { onFermer(); changerDeMain(duo.profil); }}>Passer le clavier à {duo.profil}</Bouton><Bouton icone={<LogOut />} onClick={() => { onFermer(); void raccompagner(duo.user_id).then(() => dire(`${duo.profil} n’est plus connecté${duo.profil === 'Rebecca' ? 'e' : ''} ici`)); }}>{duo.profil} s’en va</Bouton></div></>
      : <><p className="discret">Vous êtes deux ? {nom} peut se connecter ici aussi : vous donnerez chacun votre avis sans changer de compte.</p><div className="actions"><Bouton genre="plein" icone={<UserPlus />} onClick={() => ouvrir(true)}>{nom} est là aussi</Bouton></div></>}
  </Feuille>;
}
/** Chacun tape son propre mot de passe. Si l'autre n'a pas encore d'accès, il le crée ici, sans passer par un lien. */
export function Accueillir({ nom, onFermer }: { nom: Profil; onFermer: () => void }) {
  const e = useEtat(); const connu = !!autreMembre(e); const demo = leTransport().genre === 'demo'; const [email, poserEmail] = useState(''); const [mdp, poserMdp] = useState(''); const [erreur, signaler] = useState<string | null>(null); const [envoi, enCours] = useState(false);
  const entrer = async (ev?: FormEvent) => {
    ev?.preventDefault(); signaler(null); enCours(true); const c = sbAutre();
    try {
      if (demo) await accueillir(transportDemo(nom));
      else {
        let adresse = email.trim();
        if (!connu) { const code = await leTransport().rpc<string>('creer_invitation', { p_espace: e.espace.id, p_profil: nom }); adresse = (await rejoindre({ code, email: adresse, mot_de_passe: mdp, profil: nom })).email; await synchroniser(); }
        await seConnecter(adresse, mdp, c); await retrouverAutre();
        if (!autreConnu()) throw new Error(`Ce compte n’est pas celui de ${nom} dans ce carnet`);
      }
      onFermer(); dire(`${nom} est là aussi`);
    } catch (x) { signaler((x as Error).message); enCours(false); }
  };
  if (demo) return <Feuille titre={`${nom} est là aussi`} onFermer={onFermer} pied={<Bouton genre="plein" disabled={envoi} onClick={() => void entrer()}>Installer {nom} à côté</Bouton>}><p>Dans le vrai carnet, {nom} tape ici son mot de passe, une seule fois. Dans la démonstration, il suffit de l’inviter à s’asseoir.</p></Feuille>;
  return <Feuille titre={connu ? `${nom} est là aussi` : `Créer l’accès de ${nom}`} onFermer={onFermer}>
    <form className="formulaire" onSubmit={(x) => void entrer(x)}>
      <p className="discret">{connu ? `À ${nom} de taper. Ensuite, chacun répond sur sa ligne, et personne ne change de compte.` : `À ${nom} de choisir son adresse et son mot de passe. Ils serviront aussi sur son téléphone.`}</p>
      <Etiquette id="email-autre" libelle={`Adresse électronique de ${nom}`}><input id="email-autre" type="email" autoComplete="off" value={email} onChange={(x) => poserEmail(x.target.value)} required autoFocus /></Etiquette>
      <Etiquette id="mdp-autre" libelle="Mot de passe" aide={connu ? undefined : 'Dix caractères au moins.'}><input id="mdp-autre" type="password" autoComplete={connu ? 'off' : 'new-password'} minLength={connu ? undefined : 10} value={mdp} onChange={(x) => poserMdp(x.target.value)} required /></Etiquette>
      {erreur && <Note genre="alerte">{erreur}</Note>}
      <div className="actions"><Bouton genre="plein" type="submit" disabled={envoi}>{envoi ? 'Un instant…' : connu ? 'Se connecter' : 'Créer mon accès'}</Bouton></div>
    </form>
  </Feuille>;
}

import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { leTransport, useEtat } from '../donnees/carnet.ts';
import { configure, rejoindre, sb, seConnecter } from '../donnees/supabase.ts';
import { PROFILS, type Profil } from '../domaine/schema.ts';
import { monProfil } from '../domaine/types.ts';
import { Bouton, Choisir, cx, DeuxEncres, Note, Prenom } from '../ui/base.tsx';
import { Etiquette } from '../ui/champs.tsx';

const Cadre = ({ children, titre }: { children: React.ReactNode; titre?: string }) => <main className="seuil"><DeuxEncres taille={64} titre="À deux" /><h1>{titre ?? 'À deux'}</h1>{children}</main>;

/** Le code d'invitation voyage après le # : il n'est jamais envoyé au serveur qui héberge les pages. */
const invitation = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('code') ?? '';
export function Connexion({ onDemo, consentement }: { onDemo: () => void; consentement: boolean }) {
  const [code, poserCode] = useState(invitation()); const [vue, voir] = useState<'connexion' | 'rejoindre'>(location.hash.startsWith('#/rejoindre') ? 'rejoindre' : 'connexion');
  const [email, poserEmail] = useState(''); const [mdp, poserMdp] = useState(''); const [profil, choisir] = useState<Profil | null>((new URLSearchParams(location.hash.split('?')[1] ?? '').get('profil') as Profil) || null);
  const [erreur, dire] = useState<string | null>(null); const [envoi, enCours] = useState(false); const invite = !!invitation(); const [aide, aider] = useState(false);
  const valider = async (ev: FormEvent) => {
    ev.preventDefault(); dire(null); enCours(true);
    try {
      if (vue === 'rejoindre') { const r = await rejoindre({ code: code.trim(), email: email.trim() || undefined, mot_de_passe: mdp, profil: profil ?? undefined }); history.replaceState(null, '', '#/'); await seConnecter(r.email, mdp); }
      else await seConnecter(email, mdp);
    } catch (x) { dire((x as Error).message); } finally { enCours(false); }
  };
  if (!configure) return <Cadre><p>L’application est prête, mais elle n’est pas encore reliée à sa base. Le guide d’installation indique les deux valeurs à renseigner.</p><Bouton genre="plein" onClick={onDemo}>Voir la démonstration</Bouton></Cadre>;
  return (
    <Cadre titre={vue === 'rejoindre' ? 'Ouvrir le carnet' : undefined}>
      <p>{consentement ? 'Connectez-vous pour décider de l’accès demandé par votre assistant.' : vue === 'rejoindre' ? (invite ? 'Choisissez votre adresse et un mot de passe. Ils ne servent qu’à ce carnet.' : 'Le code se trouve dans le guide d’installation, ou dans le lien envoyé par l’autre.') : 'Notre carnet de mariage'}</p>
      <form onSubmit={valider}>
        {vue === 'rejoindre' && !invite && <><Etiquette id="code" libelle="Code"><input id="code" value={code} onChange={(x) => poserCode(x.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} required /></Etiquette><Etiquette libelle="Je suis"><Choisir libelle="Je suis" options={PROFILS.map((p) => [p, p] as const)} valeur={profil} onChange={choisir} /></Etiquette></>}
        <Etiquette id="email" libelle="Adresse électronique" aide={vue === 'rejoindre' && invite ? 'Si ce lien sert à retrouver votre accès, laissez vide : l’adresse ne change pas.' : undefined}><input id="email" type="email" autoComplete="username" value={email} onChange={(x) => poserEmail(x.target.value)} required={!(vue === 'rejoindre' && invite)} /></Etiquette>
        <Etiquette id="mdp" libelle="Mot de passe" aide={vue === 'rejoindre' ? 'Dix caractères au moins. Une petite phrase fait très bien l’affaire.' : undefined}><input id="mdp" type="password" autoComplete={vue === 'rejoindre' ? 'new-password' : 'current-password'} minLength={vue === 'rejoindre' ? 10 : undefined} value={mdp} onChange={(x) => poserMdp(x.target.value)} required /></Etiquette>
        {erreur && <Note genre="alerte">{erreur}</Note>}
        <Bouton genre="plein" type="submit" disabled={envoi}>{envoi ? 'Un instant…' : vue === 'rejoindre' ? 'Ouvrir le carnet' : 'Se connecter'}</Bouton>
      </form>
      <div className={cx('seuil-liens')}>
        {vue === 'connexion' ? <><Bouton genre="texte" onClick={() => aider(!aide)}>Mot de passe oublié</Bouton><Bouton genre="texte" onClick={() => voir('rejoindre')}>J’ai un code</Bouton></> : <Bouton genre="texte" onClick={() => voir('connexion')}>J’ai déjà un compte</Bouton>}
        {!consentement && <Bouton genre="texte" onClick={onDemo}>Voir la démonstration</Bouton>}
      </div>
      {aide && <Note>Depuis le carnet de l’autre : Réglages, Accès, « Lien de secours ». Ce lien permet de choisir un nouveau mot de passe sans rien perdre.</Note>}
    </Cadre>
  );
}

type Details = { client: { name: string; uri?: string }; user: { email: string }; redirect_uri?: string };
/** Un assistant demande à entrer. La personne connectée voit qui, pour faire quoi, et choisit l'étendue. */
export function Consentement() {
  const e = useEtat(); const id = new URLSearchParams(location.search).get('authorization_id') ?? ''; const [d, poser] = useState<(Details & { client_id: string }) | null>(null); const [erreur, dire] = useState<string | null>(null);
  const [portee, choisir] = useState<'lecture' | 'ecriture'>('ecriture'); const [envoi, enCours] = useState(false);
  useEffect(() => { void (async () => {
    if (!id) { dire('Demande incomplète. Relancez la connexion depuis votre assistant.'); return; }
    const r = await sb().auth.oauth.getAuthorizationDetails(id);
    if (r.error || !r.data) { dire('Cette demande a expiré. Relancez la connexion depuis votre assistant.'); return; }
    const x = r.data as unknown as { authorization_id?: string; redirect_url?: string; redirect_uri?: string; client: { id: string; name: string; uri?: string }; user: { email: string } };
    if (!x.authorization_id && x.redirect_url) { location.href = x.redirect_url; return; }
    poser({ client: x.client, client_id: x.client.id, user: x.user, redirect_uri: x.redirect_uri });
  })(); }, [id]);
  const repondre = async (oui: boolean) => {
    enCours(true); dire(null);
    try {
      if (oui) await leTransport().rpc('autoriser_assistant', { p_espace: e.espace.id, p_client_id: d!.client_id, p_nom: d!.client.name || 'Assistant', p_portee: portee });
      const r = oui ? await sb().auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }) : await sb().auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
      if (r.error || !r.data) throw new Error('La demande a expiré. Relancez la connexion depuis votre assistant.');
      location.href = (r.data as { redirect_url: string }).redirect_url;
    } catch (x) { dire((x as Error).message); enCours(false); }
  };
  let vers = ''; try { vers = d?.redirect_uri ? new URL(d.redirect_uri).hostname : ''; } catch { /* adresse particulière */ }
  return (
    <Cadre titre={d ? `${d.client.name || 'Un assistant'} demande un accès` : 'Demande d’accès'}>
      {erreur && <Note genre="alerte">{erreur}</Note>}
      {d && <>
        <p>Pour agir dans le carnet au nom de <Prenom p={monProfil(e)} />, depuis ses conversations.{vers && <> Retour vers <strong>{vers}</strong>.</>}</p>
        <Etiquette libelle="Il pourra"><Choisir libelle="Étendue de l’accès" options={[['ecriture', 'Lire et ajouter'], ['lecture', 'Lire seulement']] as const} valeur={portee} onChange={choisir} /></Etiquette>
        <ul className="consentement">
          <li>Lire le projet, les prestataires, les tâches, le budget, les décisions et le nom des invités.</li>
          {portee === 'ecriture' && <><li>Ajouter des tâches, idées, pistes, questions et devis. Chaque ajout s’annule.</li><li>Proposer une dépense, une présence ou une suppression : rien ne change avant votre validation ici.</li></>}
          <li className="jamais">Jamais : les adresses et téléphones des invités, les allergies, les fichiers, les avis non dévoilés, un paiement, une signature ou un message envoyé.</li>
        </ul>
        <div className="actions large"><Bouton disabled={envoi} onClick={() => void repondre(false)}>Refuser</Bouton><Bouton genre="plein" icone={<ShieldCheck />} disabled={envoi} onClick={() => void repondre(true)}>Autoriser</Bouton></div>
        <p className="note">Vous pourrez couper cet accès à tout moment dans Plus, Assistants.</p>
      </>}
    </Cadre>
  );
}

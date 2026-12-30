import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Copy, Download, KeyRound, LogOut, Plus, Share2, Trash2, Upload, UserPlus } from 'lucide-react';
import { agir, choisirEncre, etatCourant, leTransport, quitter, useEtat, useStatut } from '../donnees/carnet.ts';
import { recommencerDemo } from '../donnees/demo.ts';
import { faireSauvegarde, ouvrirArchive, restaurer, type Archive } from '../donnees/zip.ts';
import { csvBudget, csvInvites, csvPaiements, csvPrestataires, csvTaches } from '../domaine/exports.ts';
import { seSouvenir, souvenir } from '../donnees/brouillons.ts';
import { installation } from '../donnees/installation.ts';
import { aujourdhui, dateLongue, dateMoyenne, heureFr, instantCourt, pluriel } from '../domaine/format.ts';
import { moments } from '../domaine/invites.ts';
import { changerDate, creer, modifier, supprimer, uid } from '../domaine/metier.ts';
import { planifierRestauration } from '../domaine/sauvegarde.ts';
import { CATEGORIES, type Profil } from '../domaine/schema.ts';
import { apercuDeplacement } from '../domaine/taches.ts';
import { autreMembre, fiche, monProfil, projet, toutes, type Fiche } from '../domaine/types.ts';
import { Bouton, Choisir, Confirmer, cx, Depliant, DeuxEncres, Feuille, Ligne, Liste, Note, Page, Prenom, Section } from '../ui/base.tsx';
import { Champ, Etiquette } from '../ui/champs.tsx';
import { copier, nomFichier, telecharger } from '../ui/fichiers.ts';
import { dire, direAvecRetour } from '../ui/messages.ts';
import { PLACE_MAX } from '../ui/pieces.tsx';
import { TroisPriorites } from './premier-pas.tsx';

const ENCRES = ['#B3243F', '#7A1230', '#A8325E', '#7A3560', '#4B3F9E', '#2B4A9B', '#1E6B8C', '#1F5E47', '#5C6B1E', '#8A5A12', '#4A4453'];
export function Reglages() {
  const e = useEtat(); const { duo } = useStatut(); const p = projet(e)!; const moi = monProfil(e); const autre = autreMembre(e); const nomAutre: Profil = moi === 'Laurent' ? 'Rebecca' : 'Laurent'; const [date, dater] = useState(false); const [m, ouvrir] = useState<string | null>(null); const demo = leTransport().genre === 'demo';
  const mienne = e.membres.find((x) => x.user_id === e.moi)?.encre; const cer = p.data.ceremonies ?? []; const pre = p.data.prestations ?? [];
  const priorites = (qui: Profil) => (p.data.priorites as Record<string, string[]> | undefined)?.[qui] ?? [];
  return (
    <Page titre="Réglages" retour="#/plus">
      <Section titre="Notre mariage">
        <div className="corps champs"><div className="champ"><label>Date</label><div className="actions entre">{p.data.date ? <strong className="majuscule">{dateLongue(p.data.date)}</strong> : <span className="discret">Pas encore fixée</span>}<Bouton petit onClick={() => dater(true)}>{p.data.date ? 'Changer' : 'Fixer la date'}</Bouton></div></div>
          {!p.data.date && <><Champ f={p} cle="periode" /><div className="deux"><Champ f={p} cle="periode_debut" /><Champ f={p} cle="periode_fin" /></div></>}
          <Champ f={p} cle="secteur" /><div className="deux"><Champ f={p} cle="effectif_min" /><Champ f={p} cle="effectif_max" /></div>
          <Etiquette libelle="Cérémonies"><Choisir plusieurs libelle="Cérémonies" options={[['civile', 'À la mairie'], ['religieuse', 'Religieuse'], ['laique', 'Laïque']]} valeur={cer} onChange={(x) => agir([modifier(p, { ceremonies: cer.includes(x) ? cer.filter((y) => y !== x) : [...cer, x] })])} /></Etiquette>
          {cer.includes('civile') && <><Champ f={p} cle="mairie" aide="Les pièces et les délais dépendent d’elle : à lui demander directement." /><p className="discret"><a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F930" target="_blank" rel="noreferrer">Le mariage en France, sur service-public.gouv.fr</a></p></>}
          <Depliant titre={pre.length ? `Prestations envisagées (${pre.length})` : 'Prestations envisagées'}><p className="discret">Les tâches proposées s’y adaptent. Aucune cochée : toutes les étapes sont proposées.</p><Choisir plusieurs libelle="Prestations" options={CATEGORIES.map((c) => [c, c] as const)} valeur={pre as never} onChange={(x) => agir([modifier(p, { prestations: pre.includes(x) ? pre.filter((y) => y !== x) : [...pre, x] })])} /></Depliant></div>
      </Section>
      <Section titre="Nos priorités" note="Trois chacun, dans l’ordre. Personne ne remplit celles de l’autre."><div className="corps champs">{moi && <div><h3><Prenom p={moi} /></h3><TroisPriorites valeur={priorites(moi)} onChange={(v) => agir([modifier(p, { [`priorites.${moi}`]: v.length ? v : null })])} /></div>}<div><h3><Prenom p={nomAutre} /></h3>{duo ? <TroisPriorites valeur={priorites(nomAutre)} onChange={(v) => agir([modifier(p, { [`priorites.${nomAutre}`]: v.length ? v : null })], { qui: duo })} /> : <p>{priorites(nomAutre).length ? priorites(nomAutre).map((x, i) => `${i + 1}. ${x}`).join('  ') : <span className="discret">Pas encore dites.</span>}</p>}</div></div></Section>
      <Section titre="Les moments" note="Chacun a ses propres invités, son repas et ses horaires." action={<Bouton petit genre="texte" icone={<Plus />} onClick={() => { const id = uid(); agir([creer('moment', { nom: 'Nouveau moment', repas: 'aucun', date: p.data.date, ordre: moments(e).length + 1 }, id)]); ouvrir(id); }}>Ajouter</Bouton>}><Liste>{moments(e).map((x) => <Ligne key={x.id} marge={<span className="heure-marge">{heureFr(x.data.debut)}</span>} titre={x.data.nom} detail={[x.data.date && x.data.date !== p.data.date && dateMoyenne(x.data.date), fiche(e, 'prestataire', x.data.lieu_id)?.data.nom ?? x.data.lieu, { aucun: null, cocktail: 'pièces cocktail', assis: 'repas assis', buffet: 'buffet' }[x.data.repas ?? 'aucun']].filter(Boolean).join(', ')} onClick={() => ouvrir(x.id)} chevron />)}</Liste></Section>
      <Section titre="Couleurs"><div className="corps champs"><Etiquette libelle="Mon encre" aide="La couleur de vos avis et de votre prénom, partout où le carnet s’ouvre."><Palette valeur={mienne} exclue={autre?.encre} onChange={choisirEncre} /></Etiquette><DeuxEncres taille={44} /><Etiquette libelle="Accent du carnet" aide="Distinct du style du mariage."><Palette valeur={p.data.accent ?? '#1F5E47'} onChange={(c) => agir([modifier(p, { accent: c })])} /></Etiquette></div></Section>
      <Section titre="Accès">{demo ? <p className="corps discret">Dans la démonstration, passez d’un profil à l’autre avec le bandeau du haut.</p> : <Acces />}</Section>
      <Installer />
      <Section titre="Sauvegarde et exports"><Sauvegardes /></Section>
      <Section titre="Place"><Place /></Section>
      <div className="corps espace">{demo ? <Bouton onClick={() => { recommencerDemo(); location.reload(); }}>Remettre la démonstration à zéro</Bouton> : <Deconnexion />}</div>
      {date && <ChangerDate p={p} onFermer={() => dater(false)} />}{m && <FicheMoment id={m} onFermer={() => ouvrir(null)} />}
    </Page>
  );
}
function Palette({ valeur, onChange, exclue }: { valeur?: string; onChange: (c: string) => void; exclue?: string }) {
  const l = ENCRES.filter((c) => c.toLowerCase() !== exclue?.toLowerCase()); const libre = !!valeur && !l.some((c) => c.toLowerCase() === valeur.toLowerCase());
  return <div className="palette-choix" role="radiogroup">{l.map((c) => <button key={c} type="button" role="radio" aria-checked={c.toLowerCase() === valeur?.toLowerCase()} aria-label={`Couleur ${c}`} style={{ background: c }} onClick={() => onChange(c)} />)}<label className={cx('libre', libre && 'on')} style={libre ? { background: valeur } : undefined}><input type="color" value={valeur ?? '#1F5E47'} aria-label="Une autre couleur" onChange={(x) => onChange(x.target.value)} /><Plus aria-hidden /></label></div>;
}
function FicheMoment({ id, onFermer }: { id: string; onFermer: () => void }) {
  const e = useEtat(); const m = fiche(e, 'moment', id); const [sur, demander] = useState(false); if (!m) return null; const n = toutes(e, 'invite').filter((i) => i.data.presences?.[id] && i.data.presences[id] !== 'non_invite').length;
  return <Feuille titre={m.data.nom} onFermer={onFermer} pied={<Bouton genre="texte" icone={<Trash2 />} onClick={() => demander(true)}>Supprimer</Bouton>}><div className="champs"><Champ f={m} cle="nom" /><Champ f={m} cle="date" /><div className="deux"><Champ f={m} cle="debut" /><Champ f={m} cle="fin" /></div><Champ f={m} cle="lieu_id" filtre={(x) => x.data.categorie === 'Lieu'} />{!m.data.lieu_id && <Champ f={m} cle="lieu" libelle="Ou un lieu écrit" />}<Champ f={m} cle="repas" /><Champ f={m} cle="genre" /><Champ f={m} cle="ordre" /></div>
    {sur && <Confirmer titre={`Supprimer « ${m.data.nom} » ?`} texte={n ? `${pluriel(n, 'personne y est invitée', 'personnes y sont invitées')}. Leurs réponses pour les autres moments ne changent pas.` : 'Personne n’y est encore invité.'} oui="Supprimer" danger onOui={() => { direAvecRetour('Moment supprimé', agir([supprimer(m)])); onFermer(); }} onNon={() => demander(false)} />}</Feuille>;
}
/** Avant de déplacer quoi que ce soit : ce qui bouge, ce qui reste. */
export function ChangerDate({ p, onFermer }: { p: Fiche<'projet'>; onFermer: () => void }) {
  const e = useEtat(); const [d, poser] = useState(p.data.date ?? ''); const x = d ? apercuDeplacement(e, d) : null; const [non, exclure] = useState<Set<string>>(new Set()); const accord = x?.bougent.filter((b) => !non.has(b.tache.id)) ?? []; const change = !!d && d !== p.data.date; const dv = d ? toutes(e, 'devis').filter((y) => y.data.date_prestation && y.data.date_prestation !== d && y.data.statut !== 'refuse' && y.data.statut !== 'remplace') : [];
  return <Feuille titre={p.data.date ? 'Changer la date' : 'Fixer la date'} onFermer={onFermer} pied={<Bouton genre="plein" disabled={!change} onClick={() => { direAvecRetour('Date enregistrée', agir(changerDate(e, d, new Set(accord.map((b) => b.tache.id))))); onFermer(); }}>{accord.length ? `Fixer et déplacer ${pluriel(accord.length, 'tâche')}` : 'Fixer la date'}</Bouton>}>
    <Etiquette id="nouvelle-date" libelle="Date du mariage"><input id="nouvelle-date" type="date" min={aujourdhui()} value={d} onChange={(y) => poser(y.target.value)} /></Etiquette>{change && <p className="majuscule"><strong>{dateLongue(d)}</strong></p>}
    {change && x && x.bougent.length > 0 && <><h3>Ces tâches suivraient</h3>{x.bougent.map((b) => <button key={b.tache.id} type="button" role="checkbox" aria-checked={!non.has(b.tache.id)} className="case-ligne" onClick={() => { const s = new Set(non); if (!s.delete(b.tache.id)) s.add(b.tache.id); exclure(s); }}><i /><span>{b.tache.data.titre}<small>{b.avant ? `${dateMoyenne(b.avant)}, puis ` : ''}{dateMoyenne(b.apres)}</small></span></button>)}</>}
    {change && x && x.fixes.length > 0 && <Depliant titre={`Ne bougent pas (${x.fixes.length})`}><ul className="compte-lignes">{x.fixes.map((f, i) => <li key={i}><span>{f.libelle}<small>{f.raison}</small></span><span>{dateMoyenne(f.date)}</span></li>)}</ul></Depliant>}
    {change && dv.length > 0 && <Note genre="alerte">{pluriel(dv.length, 'devis établi', 'devis établis')} pour une autre date : à faire confirmer par {dv.map((y) => fiche(e, 'prestataire', y.data.prestataire_id)?.data.nom).join(', ')}.</Note>}
  </Feuille>;
}
function Acces() {
  const e = useEtat(); const moi = monProfil(e)!; const autre = autreMembre(e); const nom: Profil = moi === 'Laurent' ? 'Rebecca' : 'Laurent'; const [lien, poser] = useState<{ u: string; pour: string } | null>(null);
  const inviter = async (pour: Profil) => { try { const code = await leTransport().rpc<string>('creer_invitation', { p_espace: e.espace.id, p_profil: pour }); poser({ u: `${location.origin}${import.meta.env.BASE_URL}#/rejoindre?code=${encodeURIComponent(code)}&profil=${pour}`, pour }); } catch (x) { dire((x as Error).message, { genre: 'erreur' }); } };
  return <div className="corps champs"><p>Connecté avec {leTransport().email}. {autre ? <><Prenom p={autre.profil} /> a aussi son accès.</> : <><Prenom p={nom} /> n’a pas encore rejoint le carnet.</>}</p>
    <div className="actions">{!autre ? <Bouton genre="plein" icone={<UserPlus />} onClick={() => void inviter(nom)}>Inviter {nom}</Bouton> : <Bouton petit icone={<KeyRound />} onClick={() => void inviter(nom)}>Lien de secours pour {nom}</Bouton>}</div>
    {lien && <Feuille titre={autre ? `Lien de secours pour ${lien.pour}` : `Inviter ${lien.pour}`} onFermer={() => poser(null)} pied={<><Bouton icone={<Copy />} onClick={() => void copier(lien.u, 'Lien copié')}>Copier</Bouton>{!!navigator.share && <Bouton genre="plein" icone={<Share2 />} onClick={() => void navigator.share({ title: 'À deux', text: 'Notre carnet de mariage', url: lien.u }).catch(() => undefined)}>Envoyer</Bouton>}</>}><p>{autre ? `Il permet à ${lien.pour} de choisir un nouveau mot de passe, sans rien perdre.` : `Envoyez ce lien à ${lien.pour}, par un message privé.`} Il fonctionne une seule fois, pendant sept jours.</p><p className="adresse"><code>{lien.u}</code></p></Feuille>}</div>;
}
function Installer() {
  const invite = useSyncExternalStore(installation.abonner, installation.lire); const ios = /iphone|ipad/i.test(navigator.userAgent); if (matchMedia('(display-mode: standalone)').matches) return null;
  const large = matchMedia('(min-width: 1000px)').matches; return <Section titre={large ? 'Sur cet ordinateur' : 'Sur l’écran d’accueil'}><div className="corps champs">{invite ? <Bouton icone={<Download />} onClick={() => void installation.proposer()}>Installer l’application</Bouton> : <p>{large ? 'Dans Chrome ou Edge : l’icône d’installation, à droite de la barre d’adresse. Dans Safari : Fichier, puis « Ajouter au Dock ». Le carnet s’ouvre alors dans sa propre fenêtre.' : ios ? 'Dans Safari : bouton Partager, puis « Sur l’écran d’accueil ».' : 'Dans Chrome : menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».'}</p>}</div></Section>;
}
/** Ce que pèsent les fichiers, face au plafond qui garde le carnet gratuit. */
function Place() {
  const e = useEtat(); const s = useStatut(); const demo = leTransport().genre === 'demo'; const [reel, poser] = useState<number | null>(null); const [sur, demander] = useState(false); const docs = [...e.fiches.values()].filter((f) => f.type === 'document');
  const lire = () => { if (!demo) leTransport().rpc<number>('place_utilisee', {}).then(poser, () => undefined); }; useEffect(lire, [demo, docs.length, s.attente]);
  const poids = (l: typeof docs) => l.reduce((n, f) => n + Number(f.data.taille ?? 0), 0); const total = reel ?? poids(docs.filter((f) => !f.supprime_le)); const retires = docs.filter((f) => f.supprime_le && f.data.chemin); const gain = Math.max(0, reel === null ? 0 : reel - poids(docs.filter((f) => !f.supprime_le)));
  const mo = (n: number) => `${n > 0 && n < 1e6 ? 'moins de 1' : Math.round(n / 1e6)} Mo`;
  const liberer = async () => { demander(false); try { await leTransport().retirer(retires.map((f) => String(f.data.chemin))); lire(); dire('Place libérée'); } catch (x) { dire((x as Error).message, { genre: 'erreur' }); } };
  return <div className="corps champs"><div className="place"><meter min={0} max={PLACE_MAX} high={PLACE_MAX * 0.85} value={total} aria-label="Place utilisée par les fichiers" /><p><strong>{mo(total)}</strong> de photos et documents sur 900 Mo gratuits.</p></div>
    <p className="discret">{total > PLACE_MAX * 0.85 ? 'Bientôt plein : l’app refusera alors les nouveaux fichiers, pour rester gratuite.' : 'Une fois pleine, l’app refuse les nouveaux fichiers, pour rester gratuite.'}</p>
    {gain > 1e5 && retires.length > 0 && <div className="actions"><Bouton petit icone={<Trash2 />} disabled={!s.enLigne || s.attente > 0} onClick={() => demander(true)}>Libérer {mo(gain)} de fichiers retirés</Bouton></div>}
    {sur && <Confirmer titre="Effacer les fichiers déjà retirés ?" texte={`${pluriel(retires.length, 'fichier retiré ne pourra', 'fichiers retirés ne pourront')} plus être rétabli${retires.length > 1 ? 's' : ''} depuis l’historique. Ceux du carnet ne changent pas.`} oui="Effacer" danger onOui={() => void liberer()} onNon={() => demander(false)} />}</div>;
}
function Sauvegardes() {
  const e = useEtat(); const [etat, dire2] = useState<string | null>(null); const [a, ouvrir] = useState<Archive | null>(null); const r = useRef<HTMLInputElement>(null); const jour = aujourdhui();
  const sauver = async () => { dire2('Préparation'); try { const { blob, manquants } = await faireSauvegarde((n, t) => dire2(`Fichiers : ${n} sur ${t}`)); telecharger(blob, `a-deux-${jour}.zip`); seSouvenir('a-deux:sauvegarde', new Date().toISOString()); dire(manquants.length ? `Sauvegarde faite, sans ${pluriel(manquants.length, 'fichier indisponible', 'fichiers indisponibles')}` : 'Sauvegarde enregistrée', manquants.length ? { genre: 'erreur' } : {}); } catch (x) { dire((x as Error).message, { genre: 'erreur' }); } dire2(null); };
  const der = souvenir('a-deux:sauvegarde'); const t = (nom: string, f: (x: typeof e) => string) => <Bouton petit key={nom} onClick={() => telecharger(f(etatCourant()), nomFichier(nom, 'csv'), 'text/csv;charset=utf-8')}>{nom}</Bouton>;
  return <div className="corps champs"><p>Une archive avec tout le carnet, les tableaux et les fichiers. {der ? `Dernière sur cet appareil : ${instantCourt(der)}.` : 'Aucune faite depuis cet appareil.'} Une par mois suffit, à garder dans un endroit privé.</p><div className="actions"><Bouton genre="plein" icone={<Download />} disabled={!!etat} onClick={() => void sauver()}>{etat ?? 'Sauvegarder'}</Bouton><Bouton icone={<Upload />} disabled={!!etat} onClick={() => r.current?.click()}>Restaurer</Bouton></div>
    <input ref={r} type="file" hidden accept=".zip,.json,application/zip,application/json" data-restaurer onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) void ouvrirArchive(f).then(ouvrir, (y: Error) => dire(y.message, { genre: 'erreur' })); }} />
    <Depliant titre="Un seul tableau, en CSV"><div className="actions">{t('Invités', csvInvites)}{t('Budget', csvBudget)}{t('Paiements', csvPaiements)}{t('Tâches', csvTaches)}{t('Prestataires', csvPrestataires)}</div><p className="discret espace">Le tableau des invités contient des données personnelles.</p></Depliant>{a && <Restaurer a={a} onFermer={() => ouvrir(null)} />}</div>;
}
function Restaurer({ a, onFermer }: { a: Archive; onFermer: () => void }) {
  const e = useEtat(); const [mode, choisir] = useState<'manquantes' | 'retour'>('manquantes'); const p = planifierRestauration(e, a.sauvegarde, mode); const [etat, suivre] = useState<string | null>(null);
  const faire = async () => { suivre('Restauration'); const r = await restaurer(a, mode, suivre); suivre(null); dire(r.message, r.ok ? {} : { genre: 'erreur' }); if (r.ok) onFermer(); };
  return <Feuille titre="Restaurer une sauvegarde" onFermer={onFermer} pied={<Bouton genre="plein" disabled={!!etat || !p.lots.length} onClick={() => void faire()}>{etat ?? 'Restaurer'}</Bouton>}><p>Sauvegarde du {dateLongue(a.sauvegarde.le.slice(0, 10))}, {pluriel(a.sauvegarde.fiches.length, 'fiche')}.</p><Etiquette libelle="Que faire ?"><Choisir libelle="Mode" options={[['manquantes', 'Remettre ce qui manque'], ['retour', 'Revenir à cette version']] as const} valeur={mode} onChange={choisir} /></Etiquette>
    <ul className="puces"><li>{pluriel(p.recreees + p.remises, 'fiche absente sera remise', 'fiches absentes seront remises')}.</li>{mode === 'retour' && <li>{pluriel(p.retablies, 'fiche reprendra ses anciennes valeurs', 'fiches reprendront leurs anciennes valeurs')}.</li>}<li>Ce qui a été ajouté depuis reste en place.</li></ul><p className="discret">Les avis appartiennent à chacun : ils ne sont pas recréés s’ils ont disparu.</p></Feuille>;
}
function Deconnexion() {
  const s = useStatut(); const [sur, demander] = useState(false); const e = useEtat(); const autre = s.duo && e.membres.find((m) => m.user_id === s.duo)?.profil;
  return <><Bouton icone={<LogOut />} onClick={() => demander(true)}>Se déconnecter</Bouton>{sur && <Confirmer titre="Se déconnecter de cet appareil ?" texte={s.attente ? `${pluriel(s.attente, 'changement')} n’${s.attente > 1 ? 'ont' : 'a'} pas encore été envoyé${s.attente > 1 ? 's' : ''} et serai${s.attente > 1 ? 'en' : ''}t perdu${s.attente > 1 ? 's' : ''}. Attendez « Enregistré » avant de partir.` : `Tout est enregistré. Les données gardées sur cet appareil seront effacées.${autre ? ` ${autre} sera déconnecté${autre === 'Rebecca' ? 'e' : ''} aussi.` : ''}`} oui="Se déconnecter" danger={s.attente > 0} onOui={() => void quitter().then(() => location.reload())} onNon={() => demander(false)} />}</>;
}

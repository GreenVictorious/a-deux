/** Une copie du carnet à soi : la faire d'un geste, la laisser se faire toute seule, la reprendre. */
import { useRef, useState } from 'react';
import { FolderCheck, FolderPlus, Share2, Upload } from 'lucide-react';
import { etatCourant, useEtat } from '../donnees/carnet.ts';
import { arreterAutomatique, automatiquePossible, choisirDossier, redonnerAccord, rythme, useCopies, type Faite } from '../donnees/copies.ts';
import { ouvrirArchive, restaurer, type Archive } from '../donnees/zip.ts';
import { csvBudget, csvInvites, csvPaiements, csvPrestataires, csvTaches } from '../domaine/exports.ts';
import { dateLongue, dateRelative, jourParis, pluriel } from '../domaine/format.ts';
import { planifierRestauration } from '../domaine/sauvegarde.ts';
import { Bouton, Choisir, Depliant, Feuille, Note, Page, Section, useLarge } from '../ui/base.tsx';
import { Etiquette } from '../ui/champs.tsx';
import { BoutonSauver, derniereCopie, essayer } from '../ui/copies.tsx';
import { nomFichier, partageable, partagerFichier, telecharger } from '../ui/fichiers.ts';
import { dire } from '../ui/messages.ts';

export function Sauvegarde() {
  const e = useEtat(); const [f, poser] = useState<Faite | null>(null); const [a, ouvrir] = useState<Archive | null>(null); const r = useRef<HTMLInputElement>(null); const large = useLarge();
  const t = (nom: string, g: (x: typeof e) => string) => <Bouton petit key={nom} onClick={() => telecharger(g(etatCourant()), nomFichier(nom, 'csv'), 'text/csv;charset=utf-8')}>{nom}</Bouton>;
  return (
    <Page titre="Sauvegarde" retour="#/plus">
      <section className="corps champs copie-tete">
        <p className="copie-date">{derniereCopie(e.espace.sauvegarde_le)}</p>
        <p>Tout le carnet, vos photos et vos documents, dans un seul fichier à garder chez vous. Une fois par mois suffit : le carnet vous le rappellera.</p>
        <div className="actions"><BoutonSauver onFaite={poser} /></div>
        {f && <Note genre={f.manquants ? 'alerte' : undefined}><p><strong>{f.nom}</strong><br />{pluriel(f.fiches, 'fiche copiée et relue', 'fiches copiées et relues')}. {f.manquants ? `${pluriel(f.manquants, 'fichier manque', 'fichiers manquent')} : réessayez avec une bonne connexion.` : f.dans ? `Rangée dans « ${f.dans} ».` : 'Elle est dans vos téléchargements.'}</p>{!f.dans && partageable(new File([f.blob], f.nom, { type: f.blob.type })) && <div className="actions"><Bouton petit icone={<Share2 />} onClick={() => void partagerFichier(f.blob, f.nom, 'Copie du carnet')}>Ranger ailleurs</Bouton></div>}</Note>}
      </section>
      {large && <Automatique onFaite={poser} />}
      <Section titre="La mettre à l’abri"><div className="corps champs"><p>{large ? 'Un téléphone ou un ordinateur peut se perdre. Gardez aussi une copie dans votre espace en ligne personnel ou sur une clé USB.' : 'Un téléphone peut se perdre. Dans l’application Fichiers, ouvrez Téléchargements, appuyez longuement sur la copie, puis Partager : envoyez-la vers votre Drive, par exemple.'}</p><p className="discret">Ce fichier contient les données de vos invités. Gardez-le dans un endroit privé.{!large && ' Sur un ordinateur, avec Chrome ou Edge, la copie peut se faire toute seule.'}</p></div></Section>
      <Section titre="Reprendre une copie"><div className="corps champs"><p>Le carnet vous montre d’abord ce qui va changer. Rien de ce que vous avez ajouté depuis n’est effacé.</p><div className="actions"><Bouton icone={<Upload />} onClick={() => r.current?.click()}>Restaurer</Bouton></div>
        <input ref={r} type="file" hidden accept=".zip,.json,application/zip,application/json" data-restaurer onChange={(x) => { const g = x.target.files?.[0]; x.target.value = ''; if (g) void ouvrirArchive(g).then(ouvrir, (y: Error) => dire(y.message, { genre: 'erreur' })); }} />
        <Depliant titre="Un seul tableau, en CSV"><div className="actions">{t('Invités', csvInvites)}{t('Budget', csvBudget)}{t('Paiements', csvPaiements)}{t('Tâches', csvTaches)}{t('Prestataires', csvPrestataires)}</div><p className="discret espace">Le tableau des invités contient des données personnelles.</p></Depliant></div></Section>
      {a && <Restaurer a={a} onFermer={() => ouvrir(null)} />}
    </Page>
  );
}
function Automatique({ onFaite }: { onFaite: (f: Faite) => void }) {
  const c = useCopies(); const lancer = (f: () => Promise<Faite | null>) => () => void essayer(f).then((x) => { if (x) onFaite(x); }); const quand = rythme() > 7 ? 'chaque mois' : 'chaque semaine';
  if (!automatiquePossible()) return <Section titre="Toute seule"><div className="corps"><p className="discret">Dans Chrome ou Edge, sur un ordinateur, la copie peut se faire toute seule dans un dossier de votre choix.</p></div></Section>;
  return <Section titre="Toute seule"><div className="corps champs">
    {!c.dossier ? <><p>Choisissez un dossier une seule fois : le carnet y range une copie {quand}, dès que vous l’ouvrez sur cet ordinateur. Il garde les quatre dernières.</p><p className="discret">Créez-le par exemple dans Documents, et nommez-le « À deux ». S’il est déjà synchronisé avec votre espace en ligne, la copie est à l’abri sans rien faire. Si le navigateur le propose, choisissez « Autoriser à chaque visite ».</p><div className="actions"><Bouton icone={<FolderPlus />} disabled={!!c.enCours} onClick={lancer(choisirDossier)}>Choisir un dossier</Bouton></div></>
      : <>{c.erreur ? <Note genre="alerte">{c.erreur}</Note> : c.accord ? <p>Une copie {quand} dans « {c.dossier} ». {c.le && `La dernière : ${dateRelative(jourParis(c.le))}.`}</p> : <p>Le navigateur redemande votre accord pour écrire dans « {c.dossier} ». S’il le propose, choisissez « Autoriser à chaque visite ».</p>}
        <div className="actions">{!c.accord && !c.erreur && <Bouton genre="plein" icone={<FolderCheck />} disabled={!!c.enCours} onClick={lancer(redonnerAccord)}>Autoriser</Bouton>}<Bouton petit disabled={!!c.enCours} onClick={lancer(choisirDossier)}>Changer de dossier</Bouton><Bouton petit genre="texte" onClick={() => void arreterAutomatique().then(() => dire('Copie automatique arrêtée. Vos copies restent dans le dossier.'))}>Arrêter</Bouton></div></>}
  </div></Section>;
}
function Restaurer({ a, onFermer }: { a: Archive; onFermer: () => void }) {
  const e = useEtat(); const [mode, choisir] = useState<'manquantes' | 'retour'>('manquantes'); const p = planifierRestauration(e, a.sauvegarde, mode); const [etat, suivre] = useState<string | null>(null);
  const faire = async () => { suivre('Restauration'); const r = await restaurer(a, mode, suivre); suivre(null); dire(r.message, r.ok ? {} : { genre: 'erreur' }); if (r.ok) onFermer(); };
  return <Feuille titre="Restaurer une sauvegarde" onFermer={onFermer} pied={<Bouton genre="plein" disabled={!!etat || !p.lots.length} onClick={() => void faire()}>{etat ?? 'Restaurer'}</Bouton>}><p>Sauvegarde du {dateLongue(a.sauvegarde.le.slice(0, 10))}, {pluriel(a.sauvegarde.fiches.length, 'fiche')}.</p><Etiquette libelle="Que faire ?"><Choisir libelle="Mode" options={[['manquantes', 'Remettre ce qui manque'], ['retour', 'Revenir à cette version']] as const} valeur={mode} onChange={choisir} /></Etiquette>
    <ul className="puces"><li>{pluriel(p.recreees + p.remises, 'fiche absente sera remise', 'fiches absentes seront remises')}.</li>{mode === 'retour' && <li>{pluriel(p.retablies, 'fiche reprendra ses anciennes valeurs', 'fiches reprendront leurs anciennes valeurs')}.</li>}<li>Ce qui a été ajouté depuis reste en place.</li></ul><p className="discret">Les avis appartiennent à chacun : ils ne sont pas recréés s’ils ont disparu.</p></Feuille>;
}

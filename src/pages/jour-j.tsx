import { useState } from 'react';
import { FileDown, Phone, Plus, Trash2 } from 'lucide-react';
import { agir, etatCourant, useEtat } from '../donnees/carnet.ts';
import { dateLongue, heureFr } from '../domaine/format.ts';
import { contactsUtiles, derouler, enHeure, ETAPES_DEPART, lieuEtape, type Creneau } from '../domaine/jourj.ts';
import { creer, supprimer, uid } from '../domaine/metier.ts';
import { fiche, projet, toutes } from '../domaine/types.ts';
import { Bouton, BoutonIcone, Choisir, cx, Feuille, Ligne, Liste, Note, Page, Section, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { BoutonsPdf } from '../ui/partager.tsx';

export function JourJ() {
  const e = useEtat(); const p = projet(e); const jours = derouler(e); const [id, ouvrir] = useState<string | null>(null); const [pdf, exporter] = useState(false); const contacts = contactsUtiles(e); const n = toutes(e, 'deroule').length;
  const neuve = (debut?: string) => { const i = uid(); agir([creer('deroule', { titre: 'Nouvelle étape', debut, duree: 30, public: 'temoins' }, i)]); ouvrir(i); };
  return (
    <Page titre="Le jour J" retour="#/plus" surtitre={p?.data.date ? <span className="majuscule">{dateLongue(p.data.date)}</span> : 'La date n’est pas encore fixée'} actions={n > 0 && <><BoutonIcone libelle="Obtenir le PDF" onClick={() => exporter(true)}><FileDown /></BoutonIcone><Bouton petit icone={<Plus />} onClick={() => neuve()}>Étape</Bouton></>}>
      {!n ? <Vide titre="Une journée à dérouler, tranquillement" action={<><Bouton genre="plein" onClick={() => direAvecRetour('Un premier déroulé est posé', agir(ETAPES_DEPART.map((x) => creer('deroule', { ...x, public: 'temoins' }))))}>Partir d’un exemple</Bouton><Bouton onClick={() => neuve('14:30')}>Ajouter une étape</Bouton></>}>Neuf étapes habituelles, du montage au rangement. Horaires indicatifs, à ajuster avec le lieu et la mairie.</Vide>
        : jours.map((j) => <Section key={j.jour ?? '?'} titre={j.jour && j.jour !== p?.data.date ? <span className="majuscule">{dateLongue(j.jour)}</span> : jours.length > 1 ? 'Le jour J' : undefined}><ol className="deroule">{j.creneaux.map((c) => <Etape key={c.etape.id} c={c} onOuvrir={() => ouvrir(c.etape.id)} />)}</ol></Section>)}
      {contacts.length > 0 && <Section titre="Qui appeler"><Liste>{contacts.map((c) => <Ligne key={c.nom} titre={c.nom} detail={[c.role, c.contact].filter(Boolean).join(', ')} droite={c.telephone ? <a className="bouton-icone" aria-label={`Appeler ${c.nom}`} href={`tel:${c.telephone.replace(/[^\d+]/g, '')}`}><Phone /></a> : <small>pas de numéro</small>} />)}</Liste></Section>}
      {n > 0 && <p className="corps discret espace">Ce déroulé reste lisible sans réseau sur chacun de vos appareils. Le PDF sert à vos témoins.</p>}
      {id && <FicheEtape key={id} id={id} onFermer={() => ouvrir(null)} />}{pdf && <Exporter onFermer={() => exporter(false)} />}
    </Page>
  );
}
function Etape({ c, onOuvrir }: { c: Creneau; onOuvrir: () => void }) {
  const e = useEtat(); const x = c.etape.data; const lieu = lieuEtape(e, c.etape);
  return <li className={cx('etape', x.genre, x.public === 'nous' && 'privee')} style={{ '--duree': Math.min(5, Math.max(1, (x.duree ?? 30) / 45)) } as React.CSSProperties}><button type="button" onClick={onOuvrir}><time>{c.debut === null ? '?' : heureFr(enHeure(c.debut))}{c.debut !== null && !!x.duree && <small>{heureFr(enHeure(c.debut + x.duree))}</small>}</time><i aria-hidden /><span><strong>{x.titre}</strong>{(lieu || x.responsable) && <small>{[lieu, x.responsable].filter(Boolean).join(', ')}</small>}{c.depart !== null && <small>Départ à {heureFr(enHeure(c.depart))}, {x.trajet} min de trajet{x.marge ? ` et ${x.marge} de marge` : ''}</small>}{x.repli && <small>S’il pleut : {x.repli}</small>}{x.public === 'nous' && <small>Pour vous deux seulement</small>}{c.tension && <em>{c.tension}</em>}</span></button></li>;
}
function FicheEtape({ id, onFermer }: { id: string; onFermer: () => void }) {
  const e = useEtat(); const x = fiche(e, 'deroule', id); if (!x) return null;
  return <Feuille titre={x.data.titre} onFermer={onFermer} pied={<Bouton genre="texte" icone={<Trash2 />} onClick={() => { direAvecRetour('Étape supprimée', agir([supprimer(x)])); onFermer(); }}>Supprimer</Bouton>}><div className="champs"><Champ f={x} cle="titre" /><div className="deux"><Champ f={x} cle="debut" /><Champ f={x} cle="duree" /></div><Champ f={x} cle="lieu" /><Champ f={x} cle="responsable" placeholder="Prénom, témoin, prestataire" /><Champ f={x} cle="contact" /><div className="deux"><Champ f={x} cle="trajet" /><Champ f={x} cle="marge" /></div><Champ f={x} cle="repli" /><Champ f={x} cle="genre" /><Champ f={x} cle="prestataire_id" /><Champ f={x} cle="jour" aide="Vide : le jour du mariage." /><Champ f={x} cle="public" /><Champ f={x} cle="notes" aide="Jamais dans la feuille des témoins." /></div></Feuille>;
}
function Exporter({ onFermer }: { onFermer: () => void }) {
  const [v, choisir] = useState<'temoins' | 'nous'>('temoins');
  return <Feuille titre="Le déroulé en PDF" onFermer={onFermer} pied={<BoutonsPdf key={v} nom={v === 'temoins' ? 'jour-j-temoins' : 'jour-j'} titre="Le jour J" fabriquer={async () => (await import('../pdf/feuilles.ts')).pdfJourJ(etatCourant(), v === 'temoins')} />}><Choisir libelle="Version" options={[['temoins', 'Pour les témoins'], ['nous', 'Pour nous']] as const} valeur={v} onChange={choisir} />{v === 'temoins' ? <p>Horaires, lieux, responsables, contacts utiles et solutions de repli. Aucun montant, aucune note privée, aucune étape réservée à vous deux.</p> : <Note>Avec vos notes privées et toutes les étapes. À garder pour vous.</Note>}</Feuille>;
}

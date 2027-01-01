import { useMemo, useState } from 'react';
import { ArrowRight, Palette, Search } from 'lucide-react';
import { useEtat, useStatut } from '../donnees/carnet.ts';
import { agir } from '../donnees/carnet.ts';
import { alertes, nouveautes, raconter } from '../domaine/alertes.ts';
import { echeances } from '../domaine/budget.ts';
import { attendentUnAvis, lienFiche, nomFiche } from '../domaine/decisions.ts';
import { Bougies, Guirlande } from '../ui/parures.tsx';
import { ajouterJours, aujourdhui, compteARebours, dateJour, dateMoyenne, dateRelative, euros, heureFr, joursEntre, jourNum, moisCourt } from '../domaine/format.ts';
import { modifier } from '../domaine/metier.ts';
import { prochainesActions } from '../domaine/taches.ts';
import { autreMembre, monProfil, projet, toutes } from '../domaine/types.ts';
import { Bouton, Initiale, Ligne, Liste, Page, Prenom, Section } from '../ui/base.tsx';
import { BlocChoix, SigneChoix } from '../ui/avis.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { Photo } from '../ui/pieces.tsx';
import { aller } from '../ui/route.ts';
import { Temoin } from '../ui/synchro.tsx';
import { RappelCopie } from '../ui/copies.tsx';

export const DateMarge = ({ d, retard }: { d?: string | null; retard?: boolean }) => (d ? <time className={retard ? 'date-marge retard' : 'date-marge'} dateTime={d}><b>{jourNum(d)}</b><span>{moisCourt(d).replace('.', '')}</span></time> : null);
export const Coche = ({ id, faite, titre }: { id: string; faite: boolean; titre: string }) => {
  const e = useEtat(); const t = toutes(e, 'tache').find((x) => x.id === id);
  return <button type="button" className="coche" role="checkbox" aria-checked={faite} aria-label={`${titre} : ${faite ? 'rouvrir' : 'faite'}`} onClick={() => { if (t) direAvecRetour(faite ? 'Tâche rouverte' : 'C’est fait', agir([modifier(t, faite ? { statut: 'a_faire', faite_le: null } : { statut: 'faite', faite_le: aujourdhui() })])); }} />;
};
export const jourBref = (q: string) => q.replace(/ à .*/, '').replace(/^(lun|mar|mer|jeu|ven|sam|dim)[a-z]+$/, '$1.');
/** Les nouveautés restent affichées pendant toute la visite, même une fois marquées comme vues. */
let visite: { moi: string; seq: number } | null = null;
export function Accueil() {
  const e = useEtat(); const p = projet(e)!; const jour = aujourdhui(); const moi = monProfil(e); const autre = autreMembre(e); const [tout, voirTout] = useState(false);
  const vu = e.membres.find((m) => m.user_id === e.moi)?.vu_seq ?? 0; if (visite?.moi !== e.moi) visite = { moi: e.moi, seq: vu };
  const nouveau = useMemo(() => raconter(e, nouveautes({ ...e, membres: e.membres.map((m) => (m.user_id === e.moi ? { ...m, vu_seq: visite!.seq } : m)) })), [e]);
  const actions = prochainesActions(e, 3, jour); const paiements = echeances(e, jour); const prochain = paiements[0]; const retards = paiements.filter((x) => x.retard).length;
  const { duo } = useStatut(); const avis = attendentUnAvis(e, duo); const urgences = alertes(e, jour).filter((a) => a.gravite === 2 && !a.id.startsWith(prochain?.paiement.id ?? '-') && !a.action.lien.startsWith('#/taches')).slice(0, 2);
  const rdv = toutes(e, 'rendezvous').filter((r) => r.data.le >= jour && r.data.le <= ajouterJours(jour, 14)).sort((a, b) => a.data.le.localeCompare(b.data.le));
  const retenue = toutes(e, 'planche').find((x) => x.data.statut === 'retenue') ?? toutes(e, 'planche').find((x) => x.data.couverture_id); const calme = !actions.some((a) => a.retard || (a.date && joursEntre(jour, a.date) <= 7)) && !retards && !avis.length && !urgences.length;
  const d = p.data;
  return (
    <Page titre="Aujourd’hui" large tete={<header className="ouverture-page">
        <div className="ouverture-haut"><p className="date-du-jour">{dateJour(jour)}</p><span className="seulement-mobile"><Temoin /></span></div>
        <Bougies cote="gauche" /><Bougies cote="droite" />
        <h1 className="noms">Rebecca <span>&amp;</span> Laurent</h1>
        <p className="echeance">{d.date ? <><strong>{compteARebours(d.date, jour)}</strong> <a href="#/reglages">{dateMoyenne(d.date)}</a></> : <><strong>{d.periode ?? (d.periode_debut ? `À partir du ${dateMoyenne(d.periode_debut)}` : 'Date à choisir')}</strong> <a href="#/reglages">{d.periode || d.periode_debut ? 'Préciser' : 'Donner une période'}</a></>}</p>
        <Guirlande />
      </header>}>
      {retenue?.data.couverture_id && <a className="couverture" href={`#/style/${retenue.id}`}><Photo id={retenue.data.couverture_id} alt={retenue.data.nom} /></a>}
      {calme && <p className="tout-va-bien main corps">Rien ne presse. Tout est à jour.</p>}

      <div className="volets"><div>
      {urgences.length > 0 && <Section titre="À régler"><Liste>{urgences.map((a) => <Ligne key={a.id} marge={<DateMarge d={a.date} retard />} titre={a.titre} detail={a.detail} lien={a.action.lien} chevron />)}</Liste></Section>}
      <Section titre="La suite" action={<Bouton genre="texte" petit onClick={() => aller('#/taches')}>Toutes les tâches</Bouton>}>
        {actions.length ? <Liste>{actions.map((a) => <Ligne key={a.id} marge={a.tache ? <Coche id={a.tache.id} faite={false} titre={a.titre} /> : <DateMarge d={a.date} />} titre={a.titre} detail={<span className={a.retard ? 'retard' : undefined}>{a.detail.replace(/^(Rebecca|Laurent|Ensemble|Tous les deux) · /, '')}</span>} lien={a.lien} droite={<Initiale p={a.tache?.data.assignee} />} />)}</Liste>
          : <p className="corps discret">Aucune tâche ouverte. <a href="#/taches/proposer">Composer notre liste</a></p>}
      </Section>

      {avis.length > 0 && <Section titre={duo ? 'Il manque un avis' : <>{autre ? <Prenom p={autre.profil} /> : 'L’autre'} attend votre avis</>} action={avis.length > 2 && <Bouton genre="texte" petit onClick={() => aller('#/decider')}>Voir les {avis.length}</Bouton>}><Liste>{avis.slice(0, 2).map(({ f, choix, raison }) => <Ligne key={f.id} marge={<SigneChoix sujet={f.id} taille={18} />} titre={nomFiche(e, f)} detail={choix.statut === 'a_revoir' ? raison : undefined} lien={lienFiche(f)} chevron>{f.type !== 'decision' || !Array.isArray(f.data.options) ? <BlocChoix sujet={f.id} accord={false} compact commentaire={false} /> : null}</Ligne>)}</Liste></Section>}

      </div><div>
      {(prochain || rdv.length > 0) && <Section titre="Au calendrier"><Liste>
        {rdv.slice(0, 2).map((r) => <Ligne key={r.id} marge={<DateMarge d={r.data.le} />} titre={r.data.titre} detail={[dateRelative(r.data.le, jour), heureFr(r.data.heure), r.data.lieu].filter(Boolean).join(', ')} lien={r.data.prestataire_id ? `#/prestataires/${r.data.prestataire_id}` : '#/taches'} />)}
        {prochain && <Ligne marge={<DateMarge d={prochain.paiement.data.prevu_le} retard={prochain.retard} />} titre={<>Payer {euros(prochain.paiement.data.montant)}</>} detail={<>{prochain.depense.data.libelle}{prochain.paiement.data.prevu_le ? `, ${dateRelative(prochain.paiement.data.prevu_le, jour)}` : ', date à fixer'}{retards > 1 && <span className="retard"> · {retards} en retard</span>}</>} lien={`#/budget/depense/${prochain.depense.id}`} chevron />}
      </Liste></Section>}

      {nouveau.length > 0 && <Section titre="Depuis votre dernière visite"><Liste>{(tout ? nouveau : nouveau.slice(0, 4)).map((c) => <Ligne key={c.id} faible={c.annule} marge={<span className="heure-marge">{jourBref(c.quand)}</span>} titre={<><Prenom p={c.assistant ? moi : c.qui} />{c.assistant && ' (assistant)'} {c.phrase}</>} lien={c.lien} />)}</Liste>{nouveau.length > 4 && !tout && <div className="corps"><Bouton genre="texte" petit onClick={() => voirTout(true)}>Voir les {nouveau.length - 4} autres</Bouton></div>}</Section>}

      <RappelCopie />
      <div className="acces corps">
        <a href="#/rechercher"><Search aria-hidden /><span>Chercher un prestataire</span><ArrowRight aria-hidden /></a>
        <a href="#/style"><Palette aria-hidden /><span>{toutes(e, 'planche').some((x) => x.data.statut === 'retenue') ? 'Nos inspirations' : 'Trouver notre style'}</span><ArrowRight aria-hidden /></a>
      </div>
      <p className="corps discret"><a href="#/semaine">Faire le point de la semaine</a></p>
      </div></div>
    </Page>
  );
}

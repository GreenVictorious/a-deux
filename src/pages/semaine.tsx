import { useEtat } from '../donnees/carnet.ts';
import { pointHebdo } from '../domaine/alertes.ts';
import { dateJour, aujourdhui, ajouterJours, pluriel } from '../domaine/format.ts';
import { Ligne, Liste, Page, Prenom, Section } from '../ui/base.tsx';
import { DateMarge, jourBref } from './accueil.tsx';

export function Semaine() {
  const e = useEtat(); const p = pointHebdo(e); const n = p.changements.reduce((s, c) => s + c.nombre, 0);
  return (
    <Page titre="Le point de la semaine" retour="#/plus" surtitre={`Du ${dateJour(ajouterJours(aujourdhui(), -7))} à aujourd’hui`}>
      <Section titre="Qu’est-ce qui a changé ?" note={n ? `${pluriel(n, 'changement')} en sept jours.` : undefined}>{p.changements.length ? p.changements.map((c) => <div key={c.theme} className="theme"><h3 className="corps">{c.theme} <span className="discret">{c.nombre}</span></h3><Liste>{c.phrases.map((x) => <Ligne key={x.id} faible={x.annule} marge={<span className="heure-marge">{jourBref(x.quand)}</span>} titre={<span className="phrase"><Prenom p={x.qui} /> {x.phrase}</span>} lien={x.lien} />)}</Liste></div>) : <p className="corps discret">Une semaine tranquille : rien n’a bougé.</p>}</Section>
      <Section titre="Qu’est-ce qui risque de nous retarder ?">{p.risques.length ? <Liste>{p.risques.map((a) => <Ligne key={a.id} marge={<DateMarge d={a.date} retard={a.gravite === 2} />} titre={a.titre} detail={<>{a.detail}{a.detail && ' · '}<span className="lien">{a.action.libelle}</span></>} lien={a.action.lien} chevron />)}</Liste> : <p className="corps main">Rien ne menace votre calendrier.</p>}</Section>
      <Section titre="Que faut-il décider ensemble ?">{p.decisions.length ? <Liste>{p.decisions.map((d, i) => <Ligne key={d.lien + d.titre} marge={<span className="nombre-marge">{i + 1}</span>} titre={d.titre} detail={d.detail} lien={d.lien} chevron />)}</Liste> : <p className="corps main">Aucune décision en attente.</p>}</Section>
      <p className="corps discret espace">Ce point est calculé par le carnet lui-même, à partir de ce que vous y avez écrit.</p>
    </Page>
  );
}

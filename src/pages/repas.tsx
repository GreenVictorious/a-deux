import { useState } from 'react';
import { Plus, Share2, Trash2 } from 'lucide-react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { euros, pluriel } from '../domaine/format.ts';
import { nomInvite, repasACommander } from '../domaine/invites.ts';
import { creer, modifier, supprimer, uid } from '../domaine/metier.ts';
import type { ServiceMenu } from '../domaine/schema.ts';
import { fiche, toutes, type Fiche } from '../domaine/types.ts';
import { BlocChoix } from '../ui/avis.tsx';
import { Bouton, BoutonIcone, Confirmer, Depliant, Feuille, Ligne, Liste, Page, Section, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { Partager } from '../ui/partager.tsx';
import { ChoixMoment, OngletsInvites, useMoment } from './invites.tsx';

const POUR = { adulte: 'Adultes', enfant: 'Enfants', prestataire: 'Équipes', alternative: 'Alternative' };
export function Repas() {
  const e = useEtat(); const avecRepas = (x: Fiche<'moment'>) => !!x.data.repas && x.data.repas !== 'aucun'; const [m, choisir] = useMoment(avecRepas); const [menu, ouvrir] = useState<string | null>(null); const [partage, partager] = useState(false); const r = repasACommander(e, m);
  const menus = toutes(e, 'menu').filter((x) => !x.data.moment_id || x.data.moment_id === m); const equipes = toutes(e, 'repas_equipe').filter((x) => x.data.moment_id === m); const moment = fiche(e, 'moment', m);
  const neuf = (pub: 'adulte' | 'enfant' | 'alternative') => { const id = uid(); agir([creer('menu', { nom: { adulte: 'Menu des adultes', enfant: 'Menu enfant', alternative: 'Menu végétarien' }[pub], public: pub, moment_id: m }, id)]); ouvrir(id); };
  const attribuer = (x: Fiche<'menu'>) => { const l = r.sansMenu.filter((i) => (x.data.public === 'enfant' ? i.data.categorie === 'enfant' : x.data.public === 'adulte' ? i.data.categorie === 'adulte' : false)); if (l.length) direAvecRetour(`${x.data.nom} pour ${pluriel(l.length, 'personne')}`, agir(l.map((i) => modifier(i, { [`menus.${m}`]: x.id })))); };
  if (!moment) return <Page titre="Invités"><OngletsInvites ici="repas" /><Vide titre="Aucun repas prévu">Les moments et leurs repas se règlent dans Plus, Réglages.</Vide></Page>;
  return (
    <Page titre="Invités" actions={<Bouton petit icone={<Share2 />} onClick={() => partager(true)}>Traiteur</Bouton>}>
      <OngletsInvites ici="repas" /><ChoixMoment valeur={m} onChange={choisir} filtre={avecRepas} />
      <div className="compte corps"><p><strong className="grand">{r.total}</strong> repas à commander</p><p className="discret">{[pluriel(r.adultes, 'adulte'), r.enfants && pluriel(r.enfants, 'enfant'), r.prestataires && `${pluriel(r.prestataires, 'repas', 'repas')} pour les équipes`, r.bebes && `${pluriel(r.bebes, 'bébé')} sans repas`].filter(Boolean).join(', ')}.</p>{r.aConfirmer > 0 && <p className="discret">Ne compte que les présences confirmées : {pluriel(r.aConfirmer, 'réponse')} encore à obtenir.</p>}</div>
      {r.sansMenu.length > 0 && menus.length > 0 && <Section titre="Sans menu" note={r.sansMenu.map(nomInvite).join(', ')}><div className="corps actions">{menus.filter((x) => (x.data.public === 'adulte' || x.data.public === 'enfant') && r.sansMenu.some((i) => i.data.categorie === x.data.public)).map((x) => <Bouton petit key={x.id} onClick={() => attribuer(x)}>« {x.data.nom} » aux {x.data.public === 'enfant' ? 'enfants' : 'adultes'}</Bouton>)}</div></Section>}
      <Section titre="Les menus">{menus.length ? <Liste>{menus.map((x) => <Ligne key={x.id} marge={<span className="nombre-marge">{r.parMenu.find((y) => y.menuId === x.id)?.nombre ?? 0}</span>} titre={x.data.nom} detail={[x.data.public ? POUR[x.data.public] : null, x.data.prix !== undefined ? `${euros(x.data.prix)} par personne` : null, x.data.services?.map((s) => s.options.map((o) => o.nom).join(' ou ')).filter(Boolean).join(', ')].filter(Boolean).join(' · ')} onClick={() => ouvrir(x.id)} chevron />)}</Liste> : <p className="corps discret">Un menu suffit pour commencer. Les plats au choix viendront après la dégustation.</p>}<div className="corps actions espace"><Bouton petit icone={<Plus />} onClick={() => neuf('adulte')}>Menu adulte</Bouton><Bouton petit icone={<Plus />} onClick={() => neuf('enfant')}>Enfant</Bouton><Bouton petit icone={<Plus />} onClick={() => neuf('alternative')}>Alternative</Bouton></div></Section>
      <Section titre="Repas des équipes" note="Photographe, DJ, personnel : à commander aussi, sans compter parmi les invités." action={<Bouton petit genre="texte" icone={<Plus />} onClick={() => agir([creer('repas_equipe', { libelle: 'Équipe', moment_id: m, nombre: 1 })])}>Ajouter</Bouton>}>{equipes.length > 0 && <div className="corps champs">{equipes.map((q) => <div className="equipe" key={q.id}><Champ f={q} cle="libelle" /><Champ f={q} cle="nombre" libelle="Repas" /><BoutonIcone libelle={`Retirer ${q.data.libelle}`} onClick={() => direAvecRetour('Retiré', agir([supprimer(q)]))}><Trash2 /></BoutonIcone></div>)}</div>}</Section>
      <Section titre="Boissons et formule"><div className="corps champs"><Champ f={moment} cle="notes" sansLibelle placeholder="Pièces par personne, ateliers, vins, softs, eau, café…" /></div></Section>
      {menu && <FicheMenu id={menu} onFermer={() => ouvrir(null)} />}{partage && <Partager genre="traiteur" moment={m} onFermer={() => partager(false)} />}
    </Page>
  );
}
function FicheMenu({ id, onFermer }: { id: string; onFermer: () => void }) {
  const e = useEtat(); const m = fiche(e, 'menu', id); const [sur, demander] = useState(false); if (!m) return null; const s = m.data.services ?? []; const poser = (x: ServiceMenu[]) => agir([modifier(m, { services: x.length ? x : null })]); const n = toutes(e, 'invite').filter((i) => Object.values(i.data.menus ?? {}).includes(id)); const court = () => uid().slice(0, 8);
  const retirer = () => { direAvecRetour('Menu supprimé', agir([...n.flatMap((i) => Object.entries(i.data.menus ?? {}).filter(([, x]) => x === id).map(([k]) => modifier(i, { [`menus.${k}`]: null }))), supprimer(m)])); onFermer(); };
  return <Feuille titre={m.data.nom} onFermer={onFermer} pied={<Bouton genre="texte" icone={<Trash2 />} onClick={() => (n.length ? demander(true) : retirer())}>Supprimer</Bouton>}>
    <div className="champs"><Champ f={m} cle="nom" /><Champ f={m} cle="public" />
      {s.map((x, i) => <div className="service" key={x.cle}><div className="actions"><input aria-label="Service" defaultValue={x.nom} onBlur={(ev) => { const v = ev.target.value.trim(); if (v && v !== x.nom) poser(s.with(i, { ...x, nom: v })); }} /><BoutonIcone libelle={`Retirer ${x.nom}`} onClick={() => poser(s.filter((_, k) => k !== i))}><Trash2 /></BoutonIcone></div>
        <textarea rows={Math.max(1, x.options.length)} aria-label={`Plats, ${x.nom}`} placeholder="Un plat par ligne. Deux lignes : chacun choisit." defaultValue={x.options.map((o) => o.nom).join('\n')} onBlur={(ev) => { const l = ev.target.value.split('\n').map((y) => y.trim()).filter(Boolean); const o = l.map((nom, k) => ({ cle: x.options.find((y) => y.nom === nom)?.cle ?? x.options[k]?.cle ?? court(), nom })); if (JSON.stringify(o) !== JSON.stringify(x.options)) poser(s.with(i, { ...x, options: o })); }} /></div>)}
      <div className="actions">{['Entrée', 'Plat', 'Fromage', 'Dessert'].filter((x) => !s.some((y) => y.nom === x)).map((nom) => <Bouton petit key={nom} icone={<Plus />} onClick={() => poser([...s, { cle: `s${court()}`, nom, options: [] }])}>{nom}</Bouton>)}</div>
      <Champ f={m} cle="boissons" /><Champ f={m} cle="prix" /><Champ f={m} cle="prestataire_id" filtre={(x) => x.data.categorie === 'Traiteur' || x.data.categorie === 'Pâtissier'} /></div>
    <Depliant titre="Nos avis sur ce menu" ouvert><BlocChoix sujet={m.id} /></Depliant>
    {sur && <Confirmer titre="Supprimer ce menu ?" texte={`${pluriel(n.length, 'personne')} n’${n.length > 1 ? 'auront' : 'aura'} plus de menu.`} oui="Supprimer" danger onOui={retirer} onNon={() => demander(false)} />}
  </Feuille>;
}

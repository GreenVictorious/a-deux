import { useMemo, useState } from 'react';
import { Baby, Plus, Share2, Trash2, X } from 'lucide-react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { pluriel } from '../domaine/format.ts';
import { alertesPlacement, compterMoment, nomInvite, occupants, presence, tablesDuMoment, type Invite } from '../domaine/invites.ts';
import { creer, modifier, supprimer } from '../domaine/metier.ts';
import { fiche, toutes, type Fiche } from '../domaine/types.ts';
import { BarreLot, Bouton, Confirmer, cx, encreDe, Feuille, Page, Section, useLarge, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { Partager } from '../ui/partager.tsx';
import { ChoixMoment, OngletsInvites, useMoment } from './invites.tsx';

/** La table vue du dessus : une chaise par place, à l'encre du côté de chacun. */
function Dessin({ t, gens }: { t: Fiche<'table'>; gens: Invite[] }) {
  const e = useEtat(); const n = Math.max(t.data.capacite, gens.length); const rect = t.data.forme === 'rectangulaire' || t.data.forme === 'banquet'; const l = rect ? 62 + Math.min(n, 24) * 5 : 84;
  const place = (i: number): [number, number] => { if (!rect) { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [42 + 34 * Math.cos(a), 42 + 34 * Math.sin(a)]; } const haut = Math.ceil(n / 2); const k = i < haut ? i : i - haut; const m = i < haut ? haut : n - haut; return [((k + 0.5) / m) * (l - 24) + 12, i < haut ? 13 : 71]; };
  return <svg width={l} height={84} viewBox={`0 0 ${l} 84`} aria-hidden className="dessin-table">{rect ? <rect x="10" y="24" width={l - 20} height="36" rx="4" /> : <circle cx="42" cy="42" r="23" />}{Array.from({ length: n }, (_, i) => { const [x, y] = place(i); const g = gens[i]; return <circle key={i} className={cx('chaise', i >= t.data.capacite && 'en-trop')} cx={x} cy={y} r={rect ? 5 : 5.6} style={g ? { fill: g.data.cote === 'Ensemble' || !g.data.cote ? 'var(--encre)' : encreDe(e, g.data.cote), stroke: 'none' } : undefined} />; })}</svg>;
}
export function Tables() {
  const e = useEtat(); const large = useLarge(); const [m, choisir] = useMoment((x) => x.data.repas === 'assis' || x.data.repas === 'buffet'); const [choisis, selectionner] = useState<Set<string>>(new Set()); const [edite, editer] = useState<string | null>(null); const [survol, survoler] = useState<string | null>(null); const [partage, partager] = useState(false);
  const tables = tablesDuMoment(e, m); const ids = new Set(tables.map((t) => t.id)); const alertes = alertesPlacement(e, m).filter((a) => a.genre !== 'sans_place'); const c = compterMoment(e, m);
  const attendus = toutes(e, 'invite').filter((i) => ['present', 'en_attente', 'a_inviter'].includes(presence(i, m))); const sans = attendus.filter((i) => !ids.has(i.data.tables?.[m] ?? ''));
  const parFoyer = useMemo(() => { const g = new Map<string, Invite[]>(); for (const i of sans) { const k = i.data.foyer_id ?? i.id; g.set(k, [...(g.get(k) ?? []), i]); } return [...g]; }, [sans.map((x) => x.id).join()]); // eslint-disable-line
  const placer = (qui: string[], table: string | null) => { const l = qui.map((id) => fiche(e, 'invite', id)).filter((i): i is Invite => !!i && (i.data.tables?.[m] ?? null) !== table); selectionner(new Set()); if (l.length) direAvecRetour(table ? `${l.length > 1 ? pluriel(l.length, 'personne') : nomInvite(l[0])} à « ${fiche(e, 'table', table)?.data.nom} »` : 'Retiré de la table', agir(l.map((i) => modifier(i, { [`tables.${m}`]: table })))); };
  const basculer = (l: string[]) => { const s = new Set(choisis); const tous = l.every((x) => s.has(x)); for (const x of l) if (tous) s.delete(x); else s.add(x); selectionner(s); };
  const personne = (i: Invite) => <button key={i.id} type="button" className={cx('personne', choisis.has(i.id) && 'on', presence(i, m) !== 'present' && 'incertain')} aria-pressed={choisis.has(i.id)} draggable onDragStart={(x) => { const l = choisis.has(i.id) ? [...choisis] : [i.id]; x.dataTransfer.setData('text/plain', l.join(',')); x.dataTransfer.effectAllowed = 'move'; }} onClick={(x) => { x.stopPropagation(); basculer([i.id]); }}><i style={{ background: i.data.cote && i.data.cote !== 'Ensemble' ? encreDe(e, i.data.cote) : 'var(--encre)' }} />{nomInvite(i)}{i.data.categorie === 'bebe' && <Baby aria-label="bébé" />}{i.data.chaise_haute && <small>chaise haute</small>}{!i.data.menus?.[m] && i.data.categorie !== 'bebe' && toutes(e, 'menu').length > 0 && presence(i, m) === 'present' && <small className="retard">sans menu</small>}</button>;
  const cible = (id: string | null) => ({ onDragOver: (x: React.DragEvent) => { x.preventDefault(); survoler(id ?? 'aucune'); }, onDragLeave: () => survoler(null), onDrop: (x: React.DragEvent) => { x.preventDefault(); survoler(null); placer(x.dataTransfer.getData('text/plain').split(',').filter(Boolean), id); } });
  const nouvelle = () => agir([creer('table', { nom: `Table ${tables.length + 1}`, capacite: tables.at(-1)?.data.capacite ?? 8, forme: tables.at(-1)?.data.forme ?? 'ronde', moment_id: m, ordre: tables.length + 1 })]);
  if (!m) return <Page titre="Invités"><OngletsInvites ici="tables" /><Vide titre="Aucun repas assis prévu">Ajoutez un moment avec un repas assis dans les réglages.</Vide></Page>;
  return (
    <Page titre="Invités" large actions={tables.length > 0 && <Bouton petit icone={<Share2 />} onClick={() => partager(true)}>Placement</Bouton>}>
      <OngletsInvites ici="tables" /><ChoixMoment valeur={m} onChange={(x) => { selectionner(new Set()); choisir(x); }} filtre={(x) => x.data.repas === 'assis' || x.data.repas === 'buffet'} />
      <p className="corps discret espace">{pluriel(c.previsionnel, 'personne attendue', 'personnes attendues')}, {pluriel(tables.reduce((n, t) => n + t.data.capacite, 0), 'place')} sur {pluriel(tables.length, 'table')}. {large ? 'Glissez un prénom vers une table, ou choisissez-en plusieurs, puis la table.' : 'Touchez des prénoms, puis une table.'}</p>
      {alertes.length > 0 && <ul className="corps alertes-table">{alertes.map((a) => <li key={a.message}><button type="button" onClick={() => selectionner(new Set(a.invites.map((i) => i.id)))}>{a.message}</button></li>)}</ul>}
      <div className="plan corps">
        <section className={cx('attente-table', survol === 'aucune' && 'survol')} {...cible(null)}><h2>Sans place <span className="discret">{sans.length}</span></h2>{sans.length ? parFoyer.map(([k, l]) => <div className="groupe" key={k}>{l.length > 1 && <button type="button" className="lien-foyer" onClick={() => basculer(l.map((i) => i.id))}>{fiche(e, 'foyer', k)?.data.nom ?? ''}</button>}<div className="personnes">{l.map(personne)}</div></div>) : <p className="main">Tout le monde a une place.</p>}</section>
        <div className="tables">{tables.map((t) => { const o = occupants(e, t.id, m); return (
          <section key={t.id} className={cx('table', choisis.size > 0 && 'accueille', survol === t.id && 'survol', o.length > t.data.capacite && 'pleine')} {...cible(t.id)}>
            <button type="button" className="table-tete" onClick={() => (choisis.size ? placer([...choisis], t.id) : editer(t.id))} aria-label={choisis.size ? `Placer la sélection à ${t.data.nom}` : `Modifier ${t.data.nom}`}><Dessin t={t} gens={o} /><span><strong>{t.data.nom}</strong><small className="nombre">{o.length} / {t.data.capacite}</small></span></button>
            <div className="personnes">{o.map(personne)}</div>
          </section>); })}<Bouton icone={<Plus />} onClick={nouvelle}>Ajouter une table</Bouton></div>
      </div>
      {choisis.size > 0 && <BarreLot><span>{pluriel(choisis.size, 'personne')} : touchez une table</span>{[...choisis].some((id) => ids.has(fiche(e, 'invite', id)?.data.tables?.[m] ?? '')) && <Bouton petit onClick={() => placer([...choisis], null)}>Retirer</Bouton>}<Bouton petit icone={<X />} onClick={() => selectionner(new Set())}>Annuler</Bouton></BarreLot>}
      {edite && <ModifierTable id={edite} m={m} onFermer={() => editer(null)} />}{partage && <Partager genre="placement" moment={m} onFermer={() => partager(false)} />}
    </Page>
  );
}
function ModifierTable({ id, m, onFermer }: { id: string; m: string; onFermer: () => void }) {
  const e = useEtat(); const t = fiche(e, 'table', id); const [sur, demander] = useState(false); if (!t) return null; const o = toutes(e, 'invite').filter((i) => Object.values(i.data.tables ?? {}).includes(id));
  const retirer = () => { direAvecRetour('Table supprimée', agir([...o.flatMap((i) => Object.entries(i.data.tables ?? {}).filter(([, x]) => x === id).map(([k]) => modifier(i, { [`tables.${k}`]: null }))), supprimer(t)])); onFermer(); };
  return <Feuille titre={t.data.nom} onFermer={onFermer} pied={<Bouton genre="texte" icone={<Trash2 />} onClick={() => (o.length ? demander(true) : retirer())}>Supprimer la table</Bouton>}><div className="champs"><Champ f={t} cle="nom" /><Champ f={t} cle="capacite" /><Champ f={t} cle="forme" /></div>{occupants(e, id, m).length > 0 && <Section titre="À cette table"><p>{occupants(e, id, m).map(nomInvite).join(', ')}</p></Section>}{sur && <Confirmer titre="Supprimer cette table ?" texte={`${pluriel(o.length, 'personne')} ${o.length > 1 ? 'retourneront' : 'retournera'} dans « Sans place ».`} oui="Supprimer" danger onOui={retirer} onNon={() => demander(false)} />}</Feuille>;
}

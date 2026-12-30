import { useMemo, useState } from 'react';
import { Baby, Check, ChevronRight, ListChecks, Plus, Search, Trash2, X } from 'lucide-react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { cleTexte, dateRelative, pluriel } from '../domaine/format.ts';
import { compterMoment, moments, nomInvite, presence, type Invite } from '../domaine/invites.ts';
import { creer, modifier, supprimer, supprimerAvecSuite } from '../domaine/metier.ts';
import { PRESENCES, type Presence } from '../domaine/schema.ts';
import { fiche, projet, toutes, type Fiche } from '../domaine/types.ts';
import { Ajouter } from '../ui/ajouter.tsx';
import { BarreLot, Bouton, BoutonIcone, Choisir, Confirmer, cx, Depliant, DoublePage, Feuille, Onglets, Page, Section, useLarge, Vide } from '../ui/base.tsx';
import { Champ } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { aller, useRoute } from '../ui/route.ts';
import { Repas } from './repas.tsx';
import { Tables } from './tables.tsx';

export const ORDRE_PRESENCE: Presence[] = ['a_inviter', 'en_attente', 'present', 'absent', 'non_invite'];
export const ChoixMoment = ({ valeur, onChange, filtre }: { valeur: string; onChange: (id: string) => void; filtre?: (m: Fiche<'moment'>) => boolean }) => { const e = useEtat(); return <div className="corps defile espace"><Choisir libelle="Moment" options={moments(e).filter((m) => !filtre || filtre(m)).map((m) => [m.id, m.data.nom] as const)} valeur={valeur} onChange={onChange} /></div>; };
/** Le dernier moment regardé reste choisi d'un écran à l'autre. */
let dernier = '';
export function useMoment(filtre?: (m: Fiche<'moment'>) => boolean) { const e = useEtat(); const l = moments(e).filter((m) => !filtre || filtre(m)); const [m, poser] = useState(dernier); const v = l.find((x) => x.id === m)?.id ?? l.find((x) => x.data.genre === 'diner')?.id ?? l[0]?.id ?? ''; return [v, (id: string) => { dernier = id; poser(id); }] as const; }

export function Invites() {
  const r = useRoute(); const e = useEtat(); const large = useLarge(); const vue = r.chemin[1]; const i = fiche(e, 'invite', vue);
  if (vue === 'repas') return <Repas />; if (vue === 'tables') return <Tables />;
  return <DoublePage ensemble liste={<ListeInvites ici={vue} ensemble={large && !i} />} detail={i ? <FicheInvite key={i.id} i={i} /> : null} />;
}
export const OngletsInvites = ({ ici }: { ici: 'liste' | 'repas' | 'tables' }) => <Onglets options={[['liste', 'Liste'], ['repas', 'Repas'], ['tables', 'Plan de table']] as const} valeur={ici} onChange={(k) => aller(k === 'liste' ? '#/invites' : `#/invites/${k}`, { remplacer: true })} />;

function ListeInvites({ ici, ensemble }: { ici?: string; ensemble: boolean }) {
  const e = useEtat(); const [m, choisir] = useMoment(); const [q, chercher] = useState(''); const [filtre, filtrer] = useState<Presence | 'relance' | null>(null); const [ajout, ajouter] = useState(false); const [lot, enLot] = useState<Set<string> | null>(null); const [foyer, ouvrir] = useState<string | null>(null);
  const tous = toutes(e, 'invite'); const c = compterMoment(e, m); const p = projet(e)?.data;
  const garde = (i: Invite) => (!q || cleTexte(`${nomInvite(i)} ${fiche(e, 'foyer', i.data.foyer_id)?.data.nom ?? ''}`).includes(cleTexte(q))) && (!filtre || filtre === 'relance' || presence(i, m) === filtre);
  const groupes = useMemo(() => { const g = new Map<string, Invite[]>(); for (const i of tous) { const k = i.data.foyer_id && e.fiches.has(i.data.foyer_id) ? i.data.foyer_id : ''; g.set(k, [...(g.get(k) ?? []), i]); } for (const f of toutes(e, 'foyer')) if (!g.has(f.id)) g.set(f.id, []); return [...g].map(([id, l]) => ({ f: fiche(e, 'foyer', id), l: l.sort((a, b) => ({ adulte: 0, enfant: 1, bebe: 2 })[a.data.categorie] - ({ adulte: 0, enfant: 1, bebe: 2 })[b.data.categorie] || a.cree_le.localeCompare(b.cree_le)) })).sort((a, b) => (a.f?.data.nom ?? 'zz').localeCompare(b.f?.data.nom ?? 'zz', 'fr')); }, [e.fiches]); // eslint-disable-line
  const poser = (l: Invite[], v: Presence, mot: string) => { const ops = l.filter((i) => presence(i, m) !== v).map((i) => modifier(i, { [`presences.${m}`]: v === 'non_invite' ? null : v })); if (ops.length) direAvecRetour(mot, agir(ops)); };
  const nomMoment = fiche(e, 'moment', m)?.data.nom ?? '';
  const chiffres: [Presence, number, string][] = [['present', c.presents, c.presents > 1 ? 'présents' : 'présent'], ['en_attente', c.en_attente, 'en attente'], ['a_inviter', c.a_inviter, 'à inviter'], ['absent', c.absents, c.absents > 1 ? 'absents' : 'absent']];
  return (
    <Page titre="Invités" actions={<Bouton petit icone={<Plus />} onClick={() => ajouter(true)}>Invités</Bouton>}>
      <OngletsInvites ici="liste" />
      {!tous.length ? <Vide titre="Qui aimerions-nous voir ce jour-là ?" action={<Bouton genre="plein" icone={<Plus />} onClick={() => ajouter(true)}>Écrire les premiers noms</Bouton>}>Commencez par les évidences, foyer par foyer. {p?.effectif_max ? `Votre estimation : ${p.effectif_min ?? '?'} à ${p.effectif_max} personnes.` : 'Une liste, même incomplète, aide à choisir un lieu.'}</Vide> : <>
        {!ensemble && <ChoixMoment valeur={m} onChange={choisir} />}
        <div className="compte corps"><p><strong className="grand">{c.previsionnel}</strong> attendus {nomMoment.toLowerCase() === 'dîner' ? 'au dîner' : `· ${nomMoment}`}<span className="discret"> dont {pluriel(c.attendus.adultes, 'adulte')}{c.attendus.enfants ? `, ${pluriel(c.attendus.enfants, 'enfant')}` : ''}{c.attendus.bebes ? `, ${pluriel(c.attendus.bebes, 'bébé')}` : ''}</span></p>
          <div className="filtres-presence">{chiffres.map(([k, n, l]) => <button key={k} type="button" className={cx('presence', k)} aria-pressed={filtre === k} onClick={() => filtrer(filtre === k ? null : k)}><b>{n}</b> {l}</button>)}</div></div>
        <div className="corps recherche"><Search aria-hidden /><input type="search" placeholder="Un nom, un foyer" aria-label="Chercher un invité" value={q} onChange={(x) => chercher(x.target.value)} />{!ensemble && <BoutonIcone libelle={lot ? 'Terminer la sélection' : 'Sélectionner plusieurs personnes'} aria-pressed={!!lot} onClick={() => enLot(lot ? null : new Set())}>{lot ? <X /> : <ListChecks />}</BoutonIcone>}</div>
        {ensemble ? <Grille groupes={groupes.map(({ f, l }) => ({ f, l: l.filter(garde), n: l.length })).filter((g) => g.l.length || (!q && !filtre && !g.n))} m={m} choisir={(x) => { filtrer(null); choisir(x); }} lot={lot} enLot={enLot} ouvrir={ouvrir} tousPresents={(l) => poser(l, 'present', 'Tout le foyer est présent')} /> : groupes.map(({ f, l }) => { const v = l.filter(garde); if (!v.length && (q || filtre || l.length)) return null; return (
          <section className="foyer" key={f?.id ?? 'sans'}>
            <div className="foyer-tete">{f ? <button type="button" onClick={() => ouvrir(f.id)}><h2>{f.data.nom}</h2><ChevronRight aria-hidden /></button> : <h2>Sans foyer</h2>}{f?.data.relance_le && <span className="discret">relancer {dateRelative(f.data.relance_le)}</span>}{v.length > 1 && !lot && v.some((i) => presence(i, m) === 'en_attente') && <Bouton petit genre="texte" icone={<Check />} onClick={() => poser(v.filter((i) => presence(i, m) === 'en_attente'), 'present', 'Tout le foyer est présent')}>Tous présents</Bouton>}</div>
            <ul className="liste">{v.map((i) => <li key={i.id} className={cx('ligne invite', ici === i.id && 'ici')}>
              <div className="marge">{lot ? <button type="button" className="coche" role="checkbox" aria-checked={lot.has(i.id)} aria-label={`Sélectionner ${nomInvite(i)}`} onClick={() => { const s = new Set(lot); if (!s.delete(i.id)) s.add(i.id); enLot(s); }} /> : i.data.categorie === 'adulte' ? (i.data.temoin ? <span className="heure-marge">témoin</span> : null) : <span className="heure-marge">{i.data.categorie === 'bebe' ? <Baby aria-label="Bébé" /> : 'enfant'}</span>}</div>
              <a className="ligne-corps" href={`#/invites/${i.id}`}><span className="ligne-titre">{nomInvite(i)}</span></a>
              <SelecteurPresence i={i} m={m} />
            </li>)}</ul>{!l.length && f && <p className="corps discret">Aucune personne dans ce foyer.</p>}
          </section>); })}
        {lot && <BarreLot><span>{pluriel(lot.size, 'personne')}</span><select aria-label={`Présence, ${nomMoment}`} value="" disabled={!lot.size} onChange={(x) => { const v = x.target.value as Presence; if (!v) return; poser(tous.filter((i) => lot.has(i.id)), v, `${pluriel(lot.size, 'personne')} : ${PRESENCES[v].toLowerCase()}`); enLot(null); }}><option value="">{ensemble ? `${nomMoment} : mettre à…` : 'Mettre à…'}</option>{ORDRE_PRESENCE.map((k) => <option key={k} value={k}>{PRESENCES[k]}</option>)}</select><Bouton petit onClick={() => enLot(new Set(tous.filter(garde).map((i) => i.id)))}>Tous</Bouton>{ensemble && <BoutonIcone libelle="Terminer la sélection" onClick={() => enLot(null)}><X /></BoutonIcone>}</BarreLot>}
      </>}
      {ajout && <Ajouter type="invite" onFermer={() => ajouter(false)} />}{foyer && <FicheFoyer id={foyer} onFermer={() => ouvrir(null)} />}
    </Page>
  );
}
/** À l'ordinateur : une personne par ligne, un moment par colonne, tout se règle sans ouvrir de fiche. */
type Groupe = { f?: Fiche<'foyer'>; l: Invite[]; n: number };
function Grille({ groupes, m, choisir, lot, enLot, ouvrir, tousPresents }: { groupes: Groupe[]; m: string; choisir: (id: string) => void; lot: Set<string> | null; enLot: (s: Set<string> | null) => void; ouvrir: (id: string) => void; tousPresents: (l: Invite[]) => void }) {
  const e = useEtat(); const ms = moments(e); const repas = ms.find((x) => x.data.repas === 'assis') ?? ms.find((x) => x.data.repas === 'buffet'); const pour = (x: Fiche<'menu'> | Fiche<'table'>) => !x.data.moment_id || x.data.moment_id === repas?.id; const menus = repas ? toutes(e, 'menu').filter(pour) : []; const tables = repas ? toutes(e, 'table').filter(pour) : []; const besoins = new Map(toutes(e, 'sante').map((s) => [s.data.invite_id, s.data.libelle]));
  const cocher = (ids: string[]) => { const s = new Set(lot ?? []); const tous = ids.every((x) => s.has(x)); for (const x of ids) if (tous) s.delete(x); else s.add(x); enLot(s.size ? s : null); };
  const choix = (i: Invite, cle: 'menus' | 'tables', l: { id: string; nom: string }[], mot: string) => { const v = i.data[cle]?.[repas!.id]; const nom = l.find((x) => x.id === v)?.nom; if (!['present', 'en_attente', 'a_inviter'].includes(presence(i, repas!.id)) || (cle === 'menus' && i.data.categorie === 'bebe' && !v)) return <td />; return <td><label className={cx('cellule', !nom && 'vide-cellule')}><span>{nom ?? (presence(i, repas!.id) === 'present' ? 'À choisir' : '–')}</span><select aria-label={`${mot} de ${nomInvite(i)}`} value={v ?? ''} onChange={(x) => agir([modifier(i, { [`${cle}.${repas!.id}`]: x.target.value || null })])}><option value="">Aucun</option>{l.map((y) => <option key={y.id} value={y.id}>{y.nom}</option>)}</select></label></td>; };
  const lm = menus.map((x) => ({ id: x.id, nom: x.data.nom })); const lt = tables.map((x) => ({ id: x.id, nom: x.data.nom })); const larg = 2 + ms.length + (lm.length ? 1 : 0) + (lt.length ? 1 : 0);
  return <div className="defile-large"><table className={cx('tableau grille-invites', lot && 'en-lot')}>
    <thead><tr><td /><th scope="col">Personne</th>{ms.map((x) => { const c = compterMoment(e, x.id); return <th key={x.id} scope="col" className={cx(x.id === m && 'choisi')}><button type="button" aria-pressed={x.id === m} onClick={() => choisir(x.id)}><span>{x.data.nom}</span><small><b>{c.previsionnel}</b> attendus</small></button></th>; })}{lm.length > 0 && <th scope="col">Menu</th>}{lt.length > 0 && <th scope="col">Table</th>}</tr></thead>
    {groupes.map(({ f, l }) => { const ids = l.map((i) => i.id); const attente = l.filter((i) => presence(i, m) === 'en_attente'); return <tbody key={f?.id ?? 'sans'}>
      <tr className="rang-foyer"><td>{l.length > 1 && <button type="button" className="coche" role="checkbox" aria-checked={ids.every((x) => lot?.has(x))} aria-label={`Sélectionner ${f?.data.nom ?? 'les personnes sans foyer'}`} onClick={() => cocher(ids)} />}</td><th colSpan={larg - 1} scope="rowgroup"><div>{f ? <button type="button" onClick={() => ouvrir(f.id)}>{f.data.nom}<ChevronRight aria-hidden /></button> : <span>Sans foyer</span>}{f?.data.relance_le && <span className="discret">relancer {dateRelative(f.data.relance_le)}</span>}{attente.length > 1 && <Bouton petit genre="texte" icone={<Check />} onClick={() => tousPresents(attente)}>Tous présents, {fiche(e, 'moment', m)?.data.nom.toLowerCase()}</Bouton>}{!l.length && <span className="discret">Aucune personne dans ce foyer</span>}</div></th></tr>
      {l.map((i) => <tr key={i.id} className={cx(lot?.has(i.id) && 'choisi')}><td><button type="button" className="coche" role="checkbox" aria-checked={!!lot?.has(i.id)} aria-label={`Sélectionner ${nomInvite(i)}`} onClick={() => cocher([i.id])} /></td>
        <th scope="row"><a href={`#/invites/${i.id}`}>{nomInvite(i)}</a>{[i.data.temoin && 'témoin', i.data.categorie === 'enfant' && 'enfant', i.data.categorie === 'bebe' && 'bébé', besoins.get(i.id)].filter(Boolean).map((x) => <small key={x as string}>{x}</small>)}</th>
        {ms.map((x) => <td key={x.id}><SelecteurPresence i={i} m={x.id} moment={x.data.nom} /></td>)}{lm.length > 0 && choix(i, 'menus', lm, 'Menu')}{lt.length > 0 && choix(i, 'tables', lt, 'Table')}</tr>)}</tbody>; })}
  </table></div>;
}
/** Un appui ouvre les cinq états : aucun n'est déduit d'un autre moment. */
export function SelecteurPresence({ i, m, plein, moment }: { i: Invite; m: string; plein?: boolean; moment?: string }) {
  const v = presence(i, m);
  return <label className={cx('presence choix-presence', v, plein && 'plein')}><span>{PRESENCES[v]}</span><select aria-label={`Présence de ${nomInvite(i)}${moment ? `, ${moment}` : ''}`} value={v} onChange={(x) => { const n = x.target.value as Presence; agir([modifier(i, { [`presences.${m}`]: n === 'non_invite' ? null : n })]); }}>{ORDRE_PRESENCE.map((k) => <option key={k} value={k}>{PRESENCES[k]}</option>)}</select></label>;
}
function FicheFoyer({ id, onFermer }: { id: string; onFermer: () => void }) {
  const e = useEtat(); const f = fiche(e, 'foyer', id); const [sur, demander] = useState(false); if (!f) return null; const l = toutes(e, 'invite').filter((i) => i.data.foyer_id === id);
  return <Feuille titre={f.data.nom} onFermer={onFermer} pied={<Bouton genre="texte" icone={<Trash2 />} onClick={() => demander(true)}>Supprimer</Bouton>}>
    <div className="champs"><Champ f={f} cle="nom" /><Champ f={f} cle="cote" /><div className="deux"><Champ f={f} cle="invitation_le" /><Champ f={f} cle="relance_le" /></div><Champ f={f} cle="adresse" aide="Jamais transmise aux assistants, comme le téléphone et le courriel." /><div className="deux"><Champ f={f} cle="telephone" /><Champ f={f} cle="email" /></div><Champ f={f} cle="notes" /></div>
    <Bouton petit icone={<Plus />} onClick={() => { const n: string = crypto.randomUUID(); agir([creer('invite', { prenom: 'Accompagnant', categorie: 'adulte', accompagnant: true, foyer_id: id, cote: f.data.cote, presences: l[0]?.data.presences ? Object.fromEntries(Object.entries(l[0].data.presences).map(([k, v]) => [k, v === 'non_invite' ? v : 'en_attente'])) : undefined }, n)]); aller(`#/invites/${n}`); onFermer(); }}>Ajouter un accompagnant encore anonyme</Bouton>
    {sur && <Confirmer titre={`Supprimer « ${f.data.nom} » ?`} texte={l.length ? `${pluriel(l.length, 'personne')} de ce foyer ${l.length > 1 ? 'seront retirées' : 'sera retirée'} de la liste.` : 'Ce foyer est vide.'} oui="Supprimer" danger onOui={() => { direAvecRetour('Foyer supprimé', agir(supprimerAvecSuite(e, f))); onFermer(); }} onNon={() => demander(false)} />}
  </Feuille>;
}
function FicheInvite({ i }: { i: Invite }) {
  const e = useEtat(); const ms = moments(e); const [sur, demander] = useState(false); const sante = toutes(e, 'sante').filter((s) => s.data.invite_id === i.id); const f = fiche(e, 'foyer', i.data.foyer_id);
  const repas = ms.filter((m) => m.data.repas && m.data.repas !== 'aucun' && ['present', 'en_attente', 'a_inviter'].includes(presence(i, m.id)));
  return (
    <Page titre={nomInvite(i)} retour="#/invites" surtitre={[f?.data.nom, i.data.accompagnant && 'accompagnant encore anonyme'].filter(Boolean).join(' · ')} actions={<BoutonIcone libelle="Supprimer cette personne" onClick={() => demander(true)}><Trash2 /></BoutonIcone>}>
      <Section titre="Présence"><ul className="liste">{ms.map((m) => <li key={m.id} className="ligne"><div className="marge"><span className="heure-marge">{m.data.debut?.replace(':', ' h ').replace(' h 00', ' h') ?? ''}</span></div><div className="ligne-corps"><span className="ligne-titre">{m.data.nom}</span></div><SelecteurPresence i={i} m={m.id} /></li>)}</ul></Section>
      {repas.length > 0 && <Section titre="À table"><div className="corps champs">{repas.map((m) => { const menu = fiche(e, 'menu', i.data.menus?.[m.id]); return <div key={m.id} className="champs"><Champ f={i} cle={`menus.${m.id}`} libelle={`Menu, ${m.data.nom.toLowerCase()}`} filtre={(x) => !x.data.moment_id || x.data.moment_id === m.id} />{menu?.data.services?.filter((s) => s.options.length > 1).map((s) => <div className="champ" key={s.cle}><label>{s.nom}</label><Choisir libelle={s.nom} options={s.options.map((o) => [o.cle, o.nom] as const)} valeur={i.data.choix?.[s.cle]} onChange={(k) => agir([modifier(i, { [`choix.${s.cle}`]: k })])} /></div>)}{toutes(e, 'table').length > 0 && m.data.repas === 'assis' && <Champ f={i} cle={`tables.${m.id}`} libelle="Table" filtre={(x) => !x.data.moment_id || x.data.moment_id === m.id} />}</div>; })}</div></Section>}
      <Section titre="Besoins alimentaires" action={<Bouton petit genre="texte" icone={<Plus />} onClick={() => agir([creer('sante', { invite_id: i.id, nature: 'a_confirmer', libelle: 'À préciser' })])}>Ajouter</Bouton>}>{sante.length ? <div className="corps champs">{sante.map((s) => <div key={s.id} className="besoin"><Champ f={s} cle="libelle" sansLibelle /><Champ f={s} cle="nature" sansLibelle /><div className="actions"><Champ f={s} cle="transmis" /><BoutonIcone libelle="Retirer" onClick={() => direAvecRetour('Retiré', agir([supprimer(s)]))}><Trash2 /></BoutonIcone></div></div>)}<p className="note">Jamais transmis aux assistants.</p></div> : <p className="corps discret">Rien de signalé.</p>}</Section>
      <Section titre="Qui est-ce ?"><div className="corps champs"><div className="deux"><Champ f={i} cle="prenom" /><Champ f={i} cle="nom" /></div><Champ f={i} cle="categorie" /><Champ f={i} cle="foyer_id" /><Champ f={i} cle="cote" /><Champ f={i} cle="temoin" />{i.data.categorie !== 'adulte' && <Champ f={i} cle="chaise_haute" />}{i.data.accompagnant && <Champ f={i} cle="accompagnant" aide="À décocher quand vous connaissez son nom." />}</div></Section>
      <div className="corps espace"><Depliant titre="Accès, hébergement, transport" ouvert={!!(i.data.acces || i.data.hebergement || i.data.transport)}><div className="champs"><Champ f={i} cle="place_assise" /><Champ f={i} cle="acces" placeholder="Fauteuil, escaliers à éviter…" /><Champ f={i} cle="hebergement" />{i.data.hebergement === 'reserve' && <Champ f={i} cle="hebergement_id" filtre={(x) => x.data.categorie === 'Hébergement' || x.data.categorie === 'Lieu'} />}<Champ f={i} cle="transport" /><Champ f={i} cle="notes" /></div></Depliant></div>
      {sur && <Confirmer titre={`Retirer ${nomInvite(i)} ?`} texte="La personne quitte la liste, les repas et le plan de table." oui="Retirer" danger onOui={() => { direAvecRetour('Retiré de la liste', agir(supprimerAvecSuite(e, i))); aller('#/invites', { remplacer: true }); }} onNon={() => demander(false)} />}
    </Page>
  );
}

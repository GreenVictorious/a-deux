import { useState } from 'react';
import { Check, HelpCircle, Minus, Plus, X } from 'lucide-react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { effectifDans, scenarioActif } from '../domaine/budget.ts';
import { comparer, questionsAPoser, type Offre } from '../domaine/comparaison.ts';
import { cleTexte, euros, heureFr, pluriel } from '../domaine/format.ts';
import { moments } from '../domaine/invites.ts';
import { creer } from '../domaine/metier.ts';
import { TYPES, type Effectif } from '../domaine/schema.ts';
import { toutes, type Etat } from '../domaine/types.ts';
import { SigneChoix } from '../ui/avis.tsx';
import { Bouton, Choisir, cx, Depliant, Feuille, Note, Page, Section, Vide } from '../ui/base.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { aller, useRoute } from '../ui/route.ts';
import { Compteur } from './scenarios.tsx';

const TEINTE = ['a', 'b', 'c', 'd'];
export function Comparer() {
  const e = useEtat(); const r = useRoute(); const ids = (r.q.get('ids') ?? '').split(',').filter(Boolean).slice(0, 4); const [ajout, ajouter] = useState(false);
  const ms = moments(e).filter((m) => m.data.repas && m.data.repas !== 'aucun'); const s = scenarioActif(e); const [eff, poser] = useState<Record<string, Effectif>>({});
  const c = comparer(e, ids, eff); const aller2 = (l: string[]) => aller(`#/comparer?ids=${l.join(',')}`, { remplacer: true });
  const concernes = ms.filter((m) => c.offres.some((o) => o.devis?.data.tarifs?.some((t) => t.moment_id === m.id))); const change = Object.keys(eff).length > 0;
  const nom = (o: Offre, i: number) => <span className={cx('offre-nom', TEINTE[i])}>{o.prestataire.data.nom}</span>;
  const cols = { '--n': Math.max(1, c.offres.length) } as React.CSSProperties; const infos = infosDe(e, c.offres); const manques = c.offres.filter((o) => o.aVerifier.length);
  return (
    <Page titre="Comparer" retour="#/prestataires" large actions={ids.length < 4 && ids.length > 0 && <Bouton petit icone={<Plus />} onClick={() => ajouter(true)}>Offre</Bouton>}>
      {!c.offres.length ? <Vide titre="Quelles offres mettre côte à côte ?" action={<Bouton genre="plein" onClick={() => ajouter(true)}>Choisir</Bouton>}>De deux à quatre, dans la même catégorie. Elles sont calculées pour le même nombre de personnes.</Vide> : <>
        <div className={cx('corps verdict', c.verdict.concluant && 'concluant')} role="status"><p className="grand-montant">{c.verdict.phrase}</p></div>
        <div className="comparaison corps" style={cols}>
          <div className="comp-tete" role="row"><span />{c.offres.map((o, i) => <div key={o.prestataire.id}>{nom(o, i)}<button type="button" aria-label={`Retirer ${o.prestataire.data.nom} de la comparaison`} onClick={() => aller2(ids.filter((x) => x !== o.prestataire.id && x !== o.devis?.id))}><X /></button></div>)}</div>
          <Rangee nom="Total estimé" fort>{c.offres.map((o) => <a key={o.prestataire.id} href={o.devis ? `#/prestataires/${o.prestataire.id}/devis/${o.devis.id}` : `#/prestataires/${o.prestataire.id}`}><b className="montant">{o.cout?.total == null ? 'inconnu' : euros(o.cout.total)}</b><small>{!o.devis ? 'aucun devis' : o.devis.data.ttc === 'ttc' ? 'TTC' : o.devis.data.ttc === 'ht' ? 'hors taxes' : 'TTC ou HT ?'}</small></a>)}</Rangee>
          {c.offres.some((o) => o.cout?.minimums.some((m) => m.surcout)) && <Rangee nom="Minimum facturé">{c.offres.map((o) => { const m = o.cout?.minimums.filter((x) => x.surcout) ?? []; return <span key={o.prestataire.id}>{m.length ? <>{euros(m.reduce((a, x) => a + x.surcout, 0))}<small>payés sans convive</small></> : <small>atteint</small>}</span>; })}</Rangee>}
          <Rangee nom="Notre avis">{c.offres.map((o) => <span key={o.prestataire.id}><SigneChoix sujet={o.prestataire.id} taille={22} /></span>)}</Rangee>
          {c.lignes.map((l) => <Rangee key={l.cle} nom={l.nom} differe={l.differe}>{l.cellules.map((x, i) => <span key={i} className={cx('cellule', x.etat)}>{x.etat === 'inclus' ? <><Check aria-hidden />Compris</> : x.etat === 'en_sus' ? <><Plus aria-hidden />{x.montant == null ? 'En sus, prix ?' : euros(x.montant)}</> : x.etat === 'absent' ? <><Minus aria-hidden />Non proposé</> : <><HelpCircle aria-hidden />Non précisé</>}</span>)}</Rangee>)}
          {infos.map((l) => <Rangee key={l.nom} nom={l.nom} differe={new Set(l.v).size > 1}>{l.v.map((x, i) => <span key={i} className={cx('cellule', !x && 'inconnu')}>{x ?? <><HelpCircle aria-hidden />Non précisé</>}</span>)}</Rangee>)}
        </div>
        {concernes.length > 0 && <Section titre="Pour combien de personnes ?" note={change ? 'Essai local : vos prévisions ne changent pas.' : 'D’après vos invités et le scénario en cours.'} action={change && <Bouton petit genre="texte" onClick={() => poser({})}>Revenir</Bouton>}><div className="corps compteurs">{concernes.map((m) => { const x = eff[m.id] ?? effectifDans(e, s, m.id); return <div key={m.id} className="effectif"><h3>{m.data.nom}</h3><div><span>Adultes</span><Compteur libelle={`Adultes, ${m.data.nom}`} v={x.adultes} onChange={(n) => poser({ ...eff, [m.id]: { ...x, adultes: n } })} /></div><div><span>Enfants</span><Compteur libelle={`Enfants, ${m.data.nom}`} v={x.enfants} onChange={(n) => poser({ ...eff, [m.id]: { ...x, enfants: n } })} /></div></div>; })}</div></Section>}
        {manques.length > 0 && <Section titre="Ce qu’il reste à savoir">{manques.map((o) => <Manques key={o.prestataire.id} o={o} />)}</Section>}
        <p className="corps discret espace">Un point non précisé n’est jamais compté comme gratuit, ni comme refusé.</p></>}
      {ajout && <ChoisirOffres ids={ids} onFermer={() => ajouter(false)} onChoisir={(l) => { aller2(l); ajouter(false); }} />}
    </Page>
  );
}
const Rangee = ({ nom, children, differe, fort }: { nom: string; children: React.ReactNode; differe?: boolean; fort?: boolean }) => <div className={cx('rangee', differe && 'differe', fort && 'fort')}><span className="rangee-nom">{nom}</span>{children}</div>;
function infosDe(_e: Etat, o: Offre[]) {
  const l: { nom: string; v: (string | undefined)[] }[] = []; const oui = TYPES.prestataire.champs.exclusivite.valeurs as Record<string, string>; const p = o.map((x) => x.prestataire.data); const d = o.map((x) => x.devis?.data);
  const mettre = (nom: string, v: (string | undefined)[], toujours = false) => { if (toujours || v.some(Boolean)) l.push({ nom, v }); };
  if (p.some((x) => x.categorie === 'Lieu')) { mettre('Places assises', p.map((x) => x.capacite_assise?.toString()), true); mettre('Debout', p.map((x) => x.capacite_debout?.toString())); mettre('Jusqu’à', p.map((x) => (x.heure_fin ? heureFr(x.heure_fin) : undefined)), true); for (const [k, n] of [['exclusivite', 'Exclusivité'], ['plan_pluie', 'En cas de pluie'], ['traiteur_libre', 'Traiteur libre'], ['accessibilite', 'Accessible'], ['hebergement', 'Hébergement'], ['stationnement', 'Stationnement']] as const) mettre(n, p.map((x) => (x[k] ? oui[x[k]!] : undefined))); }
  mettre('Distance', p.map((x) => (x.distance_km !== undefined ? `${x.distance_km} km` : undefined))); mettre('Disponibilité', p.map((x) => (x.disponibilite && x.disponibilite !== 'a_verifier' ? TYPES.prestataire.champs.disponibilite.valeurs[x.disponibilite] : undefined)), true); mettre('Acompte', d.map((x) => (x?.acompte !== undefined ? euros(x.acompte) : undefined))); mettre('Caution', d.map((x) => (x?.caution !== undefined ? euros(x.caution) : undefined))); mettre('Annulation', d.map((x) => x?.annulation), true); mettre('Exclusions', d.map((x) => x?.exclusions));
  return l;
}
function Manques({ o }: { o: Offre }) {
  const e = useEtat(); const v = o.prestataire; const deja = toutes(e, 'question').filter((q) => q.data.prestataire_id === v.id).map((q) => cleTexte(q.data.texte)); const q = questionsAPoser(e, v.id).filter((x) => !deja.includes(cleTexte(x)));
  return <div className="corps manques"><h3>{v.data.nom}</h3><ul className="puces">{o.aVerifier.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul>{o.aVerifier.length > 4 && <Depliant titre={`Et ${pluriel(o.aVerifier.length - 4, 'autre point', 'autres points')}`}><ul className="puces">{o.aVerifier.slice(4).map((x) => <li key={x}>{x}</li>)}</ul></Depliant>}
    <div className="actions">{q.length > 0 ? <Bouton petit onClick={() => direAvecRetour(`${pluriel(q.length, 'question ajoutée', 'questions ajoutées')} pour ${v.data.nom}`, agir(q.map((x) => creer('question', { prestataire_id: v.id, texte: x, statut: 'ouverte' }))))}>Préparer {pluriel(q.length, 'question')}</Bouton> : <a href={`#/prestataires/${v.id}/courriel`}>Écrire à {v.data.nom}</a>}</div></div>;
}
function ChoisirOffres({ ids, onFermer, onChoisir }: { ids: string[]; onFermer: () => void; onChoisir: (l: string[]) => void }) {
  const e = useEtat(); const l = toutes(e, 'prestataire').filter((v) => v.data.statut !== 'ecarte'); const cats = [...new Set(l.map((v) => v.data.categorie))].filter((c) => l.filter((v) => v.data.categorie === c).length > 1); const [c, choisir] = useState(l.find((v) => ids.includes(v.id))?.data.categorie ?? cats[0]); const [x, poser] = useState(ids);
  return <Feuille titre="Offres à comparer" onFermer={onFermer} pied={<Bouton genre="plein" disabled={x.length < 2} onClick={() => onChoisir(x)}>{x.length < 2 ? 'Deux au moins' : `Comparer ${x.length} offres`}</Bouton>}>{!cats.length ? <Note>Il faut au moins deux prestataires d’une même catégorie.</Note> : <><div className="defile"><Choisir libelle="Catégorie" options={cats.map((y) => [y, y] as const)} valeur={c} onChange={(y) => { choisir(y as never); poser([]); }} /></div>{l.filter((v) => v.data.categorie === c).map((v) => <button key={v.id} type="button" role="checkbox" aria-checked={x.includes(v.id)} className="case-ligne" disabled={!x.includes(v.id) && x.length >= 4} onClick={() => poser(x.includes(v.id) ? x.filter((y) => y !== v.id) : [...x, v.id])}><i /><span>{v.data.nom}<small>{[v.data.ville, toutes(e, 'devis').some((d) => d.data.prestataire_id === v.id) ? null : 'aucun devis'].filter(Boolean).join(', ')}</small></span></button>)}</>}</Feuille>;
}

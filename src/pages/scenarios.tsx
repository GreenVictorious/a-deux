import { useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { agir, useEtat } from '../donnees/carnet.ts';
import { calculerBudget, comparerScenarios, coutDevis, effectifDans, scenarioActif, simulerRetrait, type EcartScenario, type Scenario } from '../domaine/budget.ts';
import { devisDe } from '../domaine/decisions.ts';
import { ecart, enumerer, euros, pluriel } from '../domaine/format.ts';
import { moments } from '../domaine/invites.ts';
import { creer, dupliquerScenario, modifier, supprimer, uid } from '../domaine/metier.ts';
import type { TarifMoment } from '../domaine/schema.ts';
import { fiche, projet, toutes } from '../domaine/types.ts';
import { BlocChoix } from '../ui/avis.tsx';
import { Bouton, BoutonIcone, Confirmer, cx, Depliant, Feuille, Ligne, Liste, Page, Section, Vide } from '../ui/base.tsx';
import { Champ, ChampNeuf } from '../ui/champs.tsx';
import { direAvecRetour } from '../ui/messages.ts';
import { aller } from '../ui/route.ts';

export const Compteur = ({ v, onChange, libelle, max = 999 }: { v: number; onChange: (n: number) => void; libelle: string; max?: number }) => <span className="compteur" role="group" aria-label={libelle}><button type="button" aria-label={`Moins, ${libelle}`} disabled={v <= 0} onClick={() => onChange(Math.max(0, v - 1))}>−</button><input inputMode="numeric" aria-label={libelle} value={v} onChange={(x) => onChange(Math.min(max, Number(x.target.value.replace(/\D/g, '')) || 0))} /><button type="button" aria-label={`Plus, ${libelle}`} onClick={() => onChange(Math.min(max, v + 1))}>+</button></span>;
const nommerRetrait = (r: { adultes: number; enfants: number }) => enumerer([r.adultes && pluriel(r.adultes, 'adulte'), r.enfants && pluriel(r.enfants, 'enfant')].filter(Boolean) as string[]);

export function Scenarios({ id }: { id?: string }) {
  const e = useEtat(); const s = fiche(e, 'scenario', id); return s ? <FicheScenario key={s.id} s={s} /> : <ListeScenarios />;
}
function ListeScenarios() {
  const e = useEtat(); const actif = scenarioActif(e); const l = toutes(e, 'scenario'); const base = calculerBudget(e, null); const p = projet(e);
  const neuf = (de: Scenario | null, nom: string) => { const n = uid(); agir([dupliquerScenario(de, nom, n)]); aller(`#/budget/scenarios/${n}`); };
  return (
    <Page titre="Et si…" retour="#/budget">
      <EtSi />
      <Section titre="Scénarios" note="Chacun part de votre situation actuelle et n’en modifie que ce que vous changez. Rien n’y est signé." action={<Bouton petit genre="texte" icone={<Copy />} onClick={() => neuf(null, `Scénario ${l.length + 1}`)}>Nouveau</Bouton>}>
        <Liste><Ligne titre="Notre situation actuelle" detail={!actif ? 'Affichée dans le budget' : 'Offres et engagements actuels'} droite={<b className="montant">{euros(base.prevision)}</b>} />{l.map((s) => { const b = calculerBudget(e, s); return <Ligne key={s.id} titre={s.data.nom} detail={[actif?.id === s.id && 'Affiché dans le budget', ecart(b.prevision - base.prevision), b.sansChiffre.length > 0 && `${pluriel(b.sansChiffre.length, 'poste')} sans chiffre`].filter(Boolean).join(' · ')} droite={<b className="montant">{euros(b.prevision)}</b>} lien={`#/budget/scenarios/${s.id}`} chevron />; })}</Liste>
        {actif && p && <div className="corps espace"><Bouton petit onClick={() => agir([modifier(p, { scenario_actif: null })])}>Afficher la situation actuelle</Bouton></div>}
      </Section>
    </Page>
  );
}
/** « Que gagnerait-on si douze adultes venaient seulement au vin d'honneur ? » */
function EtSi() {
  const e = useEtat(); const ms = moments(e).filter((m) => m.data.repas && m.data.repas !== 'aucun'); const [m, choisir] = useState(ms.find((x) => x.data.genre === 'diner')?.id ?? ms[0]?.id ?? ''); const [a, adultes] = useState(12); const [n, enfants] = useState(0); const base = scenarioActif(e); const x = m ? simulerRetrait(e, base, m, { adultes: a, enfants: n }) : null; const mom = fiche(e, 'moment', m);
  if (!x || !mom) return <Vide titre="Ajoutez d’abord un repas">Les moments se règlent dans Plus, Réglages.</Vide>;
  const eff = effectifDans(e, base, m); const garder = () => { const id = uid(); agir([creer('scenario', { ...(base?.data ?? {}), nom: `${nommerRetrait({ adultes: a, enfants: n })} de moins, ${mom.data.nom.toLowerCase()}`.slice(0, 80), initial: undefined, effectifs: { ...(base?.data.effectifs ?? {}), [m]: { adultes: Math.max(0, eff.adultes - a), enfants: Math.max(0, eff.enfants - n) } } }, id)]); aller(`#/budget/scenarios/${id}`); };
  return <Section titre="Et si on était moins nombreux ?"><div className="corps et-si"><p className="phrase-si">Si <Compteur v={a} onChange={adultes} libelle="adultes" /> {a > 1 ? 'adultes' : 'adulte'} et <Compteur v={n} onChange={enfants} libelle="enfants" /> {n > 1 ? 'enfants' : 'enfant'} ne venaient pas <select value={m} onChange={(y) => choisir(y.target.value)} aria-label="Moment">{ms.map((y) => <option key={y.id} value={y.id}>{y.data.genre === 'diner' ? 'au dîner' : y.data.nom}</option>)}</select></p><Ecart x={x} /><Bouton petit onClick={garder} disabled={!a && !n}>En faire un scénario</Bouton></div></Section>;
}
export function Ecart({ x }: { x: EcartScenario }) {
  const d = x.difference; const bouge = x.postes.filter((p) => p.difference || p.avant !== p.apres); const neuf = x.postes.reduce((n, p) => n + (p.avant === null ? p.apres ?? 0 : 0), 0);
  return <div className="ecart"><p className="grand-montant">{d === 0 ? 'Aucun changement' : euros(Math.abs(d))}{d !== 0 && <small> {d < 0 ? 'économisés' : 'de plus'}</small>}</p>{neuf > 0 && <p className="discret">Dont {euros(neuf)} sur des postes encore sans chiffre aujourd’hui : ce n’est pas un surcoût.</p>}
    {x.effectifs.map((y) => <p key={y.moment} className="discret">{y.moment} : de {y.avant.adultes + y.avant.enfants} à {y.apres.adultes + y.apres.enfants} personnes</p>)}
    {bouge.length > 0 && <ul className="compte-lignes">{bouge.map((p) => <li key={p.nom}><span>{p.nom}<small>{p.avant === null ? 'Sans chiffre aujourd’hui' : p.apres === null ? 'Plus de chiffre' : `${euros(p.avant)} puis ${euros(p.apres)}`}</small></span><b className="montant">{p.difference !== null ? ecart(p.difference) : p.apres !== null ? euros(p.apres) : '?'}</b></li>)}</ul>}
    {x.explications.map((t) => <p key={t} className="encart">{t}</p>)}
    {d === 0 && !x.explications.length && x.effectifs.length > 0 && <p className="discret">Aucune offre retenue ou signée n’est facturée par personne sur ce moment : l’effectif ne change donc pas encore le total.</p>}
    {x.inconnus.length > 0 && <Depliant titre={`Ce que ce calcul ignore (${x.inconnus.length})`}><p className="discret">{x.inconnus.join(', ')}.</p></Depliant>}</div>;
}
function FicheScenario({ s }: { s: Scenario }) {
  const e = useEtat(); const p = projet(e); const actif = p?.data.scenario_actif === s.id; const x = comparerScenarios(e, null, s); const [sur, demander] = useState(false); const [tarif, tarifer] = useState<string | null>(null); const ms = moments(e).filter((m) => m.data.repas && m.data.repas !== 'aucun');
  const changer = (c: Record<string, unknown>) => agir([modifier(s, c)]);
  return (
    <Page titre={s.data.nom} retour="#/budget/scenarios" actions={<><BoutonIcone libelle="Dupliquer" onClick={() => { const n = uid(); agir([dupliquerScenario(s, `${s.data.nom} (copie)`.slice(0, 80), n)]); aller(`#/budget/scenarios/${n}`); }}><Copy /></BoutonIcone><BoutonIcone libelle="Supprimer" onClick={() => demander(true)}><Trash2 /></BoutonIcone></>}>
      <div className="corps espace"><p className="grand-montant">{euros(x.apres.prevision)}</p><p className="discret">au lieu de {euros(x.avant.prevision)} aujourd’hui.</p><Ecart x={x} />{p && <Bouton petit genre={actif ? 'contour' : 'plein'} onClick={() => agir([modifier(p, { scenario_actif: actif ? null : s.id })])}>{actif ? 'Ne plus l’afficher dans le budget' : 'L’afficher dans le budget'}</Bouton>}</div>
      <Section titre="Qui vient"><ul className="liste">{ms.map((m) => { const v = effectifDans(e, s, m.id); const propre = !!s.data.effectifs?.[m.id]; const poser = (k: 'adultes' | 'enfants', n: number) => changer({ [`effectifs.${m.id}`]: { ...v, [k]: n } }); return <li key={m.id} className="ligne effectif"><div className="marge" /><div className="ligne-corps"><span className="ligne-titre">{m.data.nom}</span><span className="ligne-detail">{propre ? <button type="button" className="lien" onClick={() => changer({ [`effectifs.${m.id}`]: null })}>Reprendre la liste d’invités</button> : 'D’après la liste d’invités'}</span></div><div className="ligne-suite compteurs"><label>Adultes <Compteur v={v.adultes} onChange={(n) => poser('adultes', n)} libelle={`adultes, ${m.data.nom}`} /></label><label>Enfants <Compteur v={v.enfants} onChange={(n) => poser('enfants', n)} libelle={`enfants, ${m.data.nom}`} /></label></div></li>; })}</ul></Section>
      <Section titre="Offres et coûts, poste par poste"><div className="corps champs">{x.apres.postes.filter((l) => l.poste).map((l) => { const offres = toutes(e, 'prestataire').filter((v) => v.data.categorie === l.poste!.data.categorie).flatMap((v) => devisDe(e, v.id).filter((d) => d.data.statut !== 'refuse' && d.data.statut !== 'remplace').map((d) => ({ d, v }))).concat(toutes(e, 'devis').filter((d) => d.data.poste_id === l.poste!.id && d.data.statut !== 'refuse' && d.data.statut !== 'remplace').map((d) => ({ d, v: fiche(e, 'prestataire', d.data.prestataire_id)! }))).filter((y, i, t) => y.v && t.findIndex((z) => z.d.id === y.d.id) === i); const choisi = s.data.devis_retenus?.[l.poste!.id]; const cout = s.data.couts?.[l.poste!.id];
        return <div key={l.poste!.id} className="poste-scenario"><h3>{l.nom} <b className="montant">{euros(l.prevision)}</b></h3>{offres.length > 0 && <select aria-label={`Offre, ${l.nom}`} value={choisi ?? ''} onChange={(y) => changer({ [`devis_retenus.${l.poste!.id}`]: y.target.value || null })}><option value="">Comme aujourd’hui</option>{offres.map(({ d, v }) => <option key={d.id} value={d.id}>{[v.data.nom, d.data.libelle].filter(Boolean).join(', ')} ({euros(coutDevis(e, d, (m) => effectifDans(e, s, m), s.data.tarifs?.[d.id]).total)})</option>)}</select>}{choisi && fiche(e, 'devis', choisi)?.data.tarifs?.length ? <Bouton petit genre="texte" onClick={() => tarifer(choisi)}>Changer ses tarifs dans ce scénario</Bouton> : null}<Cout v={cout} onChange={(n) => changer({ [`couts.${l.poste!.id}`]: n })} />{l.notes.map((n) => <p key={n} className="discret">{n}</p>)}</div>; })}</div></Section>
      <Section titre="Notre avis"><div className="corps"><BlocChoix sujet={s.id} /></div></Section>
      <Section titre="Hypothèses"><div className="corps champs"><Champ f={s} cle="nom" /><Champ f={s} cle="notes" /></div></Section>
      {tarif && <Tarifs s={s} id={tarif} onFermer={() => tarifer(null)} />}
      {sur && <Confirmer titre="Supprimer ce scénario ?" texte="Vos offres et vos dépenses ne changent pas." oui="Supprimer" danger onOui={() => { direAvecRetour('Scénario supprimé', agir([...(actif && p ? [modifier(p, { scenario_actif: null })] : []), supprimer(s)])); aller('#/budget/scenarios', { remplacer: true }); }} onNon={() => demander(false)} />}
    </Page>
  );
}
const Cout = ({ v, onChange }: { v: number | undefined; onChange: (n: number | null) => void }) => { const [o, ouvrir] = useState(v !== undefined); return o ? <div className="cout-suppose"><ChampNeuf type="depense" cle="montant" libelle="Coût supposé" valeur={v} onChange={(x) => onChange((x as number) ?? null)} />{v !== undefined && <Bouton petit genre="texte" onClick={() => { onChange(null); ouvrir(false); }}>Retirer</Bouton>}</div> : <Bouton petit genre="texte" onClick={() => ouvrir(true)}>Supposer un coût</Bouton>; };
function Tarifs({ s, id, onFermer }: { s: Scenario; id: string; onFermer: () => void }) {
  const e = useEtat(); const d = fiche(e, 'devis', id); if (!d) return null; const l: TarifMoment[] = s.data.tarifs?.[id] ?? d.data.tarifs ?? []; const poser = (i: number, c: Partial<TarifMoment>) => agir([modifier(s, { [`tarifs.${id}`]: l.with(i, { ...l[i], ...c }) })]);
  return <Feuille titre="Tarifs de ce scénario" onFermer={onFermer} pied={<Bouton genre="texte" onClick={() => { agir([modifier(s, { [`tarifs.${id}`]: null })]); onFermer(); }}>Reprendre ceux du devis</Bouton>}><p className="discret">Le devis d’origine ne change pas.</p>{l.map((t, i) => <div key={t.moment_id} className={cx('champs')}><h3>{fiche(e, 'moment', t.moment_id)?.data.nom}</h3><div className="deux"><ChampNeuf type="menu" cle="prix" libelle="Adulte" valeur={t.adulte ?? undefined} onChange={(x) => poser(i, { adulte: (x as number) ?? null })} /><ChampNeuf type="menu" cle="prix" libelle="Enfant" valeur={t.enfant ?? undefined} onChange={(x) => poser(i, { enfant: (x as number) ?? null })} /></div></div>)}</Feuille>;
}

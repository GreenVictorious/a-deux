/** Toujours visible : enregistré, en attente, ou à régler. */
import { useState } from 'react';
import { Check, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react';
import { abandonner, maintenir, synchroniser, useEtat, useStatut, type GesteVu } from '../donnees/carnet.ts';
import { libelleChamp, lireValeur } from '../domaine/contrat.ts';
import { nomFiche } from '../domaine/decisions.ts';
import { instantCourt, pluriel } from '../domaine/format.ts';
import { Bouton, Confirmer, cx, Feuille, Note } from './base.tsx';

export function Temoin() {
  const s = useStatut(); const [ouvert, ouvrir] = useState(false);
  const [icone, mot, genre] = s.problemes.length ? [<TriangleAlert key="a" />, pluriel(s.problemes.length, 'à régler', 'à régler'), 'probleme'] as const
    : s.attente && !s.enLigne ? [<CloudOff key="b" />, s.fragile ? 'Laissez ouvert' : `${s.attente} en attente`, s.fragile ? 'probleme' : 'attente'] as const
      : s.attente ? [<RefreshCw key="c" className="tourne" />, 'Enregistrement', 'envoi'] as const
        : !s.enLigne ? [<CloudOff key="d" />, 'Hors ligne', 'attente'] as const : [<Check key="e" />, 'Enregistré', 'bon'] as const;
  return <><button type="button" className={cx('temoin', genre)} onClick={() => ouvrir(true)} aria-live="polite">{icone}<span>{mot}</span></button>{ouvert && <DetailSynchro onFermer={() => ouvrir(false)} />}</>;
}
function DetailSynchro({ onFermer }: { onFermer: () => void }) {
  const s = useStatut();
  return (
    <Feuille titre="Enregistrement" onFermer={onFermer} pied={<Bouton icone={<RefreshCw />} onClick={() => void synchroniser()}>Vérifier maintenant</Bouton>}>
      {!s.problemes.length && <p>{s.attente ? (s.enLigne ? 'Vos changements partent.' : `${pluriel(s.attente, 'changement attend', 'changements attendent')} le retour du réseau. ${s.fragile ? 'Cet appareil n’a plus de place pour les garder : laissez l’app ouverte jusqu’à « Enregistré ».' : 'Rien n’est perdu : tout est gardé sur cet appareil.'}`) : s.enLigne ? 'Tout est enregistré et partagé.' : 'Pas de réseau. Vous pouvez continuer : tout partira au retour de la connexion.'}</p>}
      {s.problemes.map((g) => <Probleme key={g.cle} g={g} />)}
      {s.derniere && <p className="note">Dernière mise à jour : {instantCourt(new Date(s.derniere).toISOString())}</p>}
    </Feuille>
  );
}
function Probleme({ g }: { g: GesteVu }) {
  const e = useEtat(); const [sur, demander] = useState(false); const champs = (g.conflits ?? []).filter((c) => c.champ);
  const f = g.conflits?.[0] ? e.fiches.get(g.conflits[0].id) : g.genre === 'lot' ? e.fiches.get(g.lot.operations[0].id) : undefined;
  return (
    <Note genre="alerte">
      <strong>{f ? nomFiche(e, f) : g.genre === 'fichier' ? 'Un fichier' : 'Un changement'}</strong>
      <p>{g.statut === 'conflit' ? (champs.length ? 'Vous avez modifié la même chose tous les deux.' : g.message) : `Le serveur a refusé : ${g.message?.toLowerCase()}`}</p>
      {champs.map((c) => <dl className="versions" key={c.champ}><dt>{libelleChamp(e, c.type ?? f?.type ?? '', c.champ!)}</dt><dd><span>Dans le carnet</span>{lireValeur(e, c.type ?? '', c.champ!, c.actuel) || 'vide'}</dd><dd><span>Votre version</span>{lireValeur(e, c.type ?? '', c.champ!, c.propose) || 'vide'}</dd></dl>)}
      <div className="actions"><Bouton petit onClick={() => (g.statut === 'conflit' ? void abandonner(g.cle) : demander(true))}>{g.statut === 'conflit' ? 'Garder celle du carnet' : 'Abandonner'}</Bouton><Bouton petit genre="plein" onClick={() => void maintenir(g)}>{g.statut === 'conflit' ? 'Mettre la mienne' : 'Réessayer'}</Bouton></div>
      {sur && <Confirmer titre="Abandonner ce changement ?" texte="Ce que vous aviez saisi sera perdu." oui="Abandonner" danger onOui={() => void abandonner(g.cle)} onNon={() => demander(false)} />}
    </Note>
  );
}

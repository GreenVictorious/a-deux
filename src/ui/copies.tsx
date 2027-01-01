/** Sauvegarder : le même bouton partout, et le rappel de l'accueil quand la dernière copie date. */
import { Download, FolderCheck } from 'lucide-react';
import { leTransport, useEtat } from '../donnees/carnet.ts';
import { copieDue, redonnerAccord, sauver, useCopies, type Faite } from '../donnees/copies.ts';
import { aujourdhui, dateRelative, joursEntre, jourParis, pluriel } from '../domaine/format.ts';
import { Bouton, Section } from './base.tsx';
import { dire } from './messages.ts';

const RAPPEL = 30;
export const derniereCopie = (le: string | null | undefined) => (le ? `Dernière copie ${dateRelative(jourParis(le))}` : 'Aucune copie pour l’instant');
export const essayer = async (f: () => Promise<Faite | null>): Promise<Faite | null> => {
  try {
    const r = await f(); if (!r) return null;
    dire(r.manquants ? `Copie faite, sans ${pluriel(r.manquants, 'fichier indisponible', 'fichiers indisponibles')}` : r.dans ? `Copie rangée dans « ${r.dans} »` : 'Copie enregistrée dans vos téléchargements', r.manquants ? { genre: 'erreur' } : {}); return r;
  } catch (x) { dire((x as Error).message || 'La copie n’a pas pu se faire', { genre: 'erreur' }); return null; }
};
export function BoutonSauver({ children = 'Sauvegarder maintenant', petit, onFaite }: { children?: string; petit?: boolean; onFaite?: (f: Faite) => void }) {
  const { enCours } = useCopies();
  return <Bouton genre="plein" petit={petit} icone={<Download />} disabled={!!enCours} onClick={() => void essayer(sauver).then((f) => { if (f) onFaite?.(f); })}>{enCours ?? children}</Bouton>;
}
/** N'apparaît que si c'est utile : jamais de copie, plus de trente jours, ou un dossier qui attend l'accord du navigateur. */
export function RappelCopie() {
  const e = useEtat(); const c = useCopies(); const le = e.espace.sauvegarde_le; if (leTransport().genre === 'demo') return null;
  const attend = !!c.dossier && !c.accord && copieDue(); const vieux = le ? joursEntre(jourParis(le), aujourdhui()) > RAPPEL : [...e.fiches.values()].filter((f) => !f.supprime_le && f.type !== 'projet' && f.type !== 'moment').length >= 5;
  if (!attend && !vieux) return null;
  return <Section titre="Garder une copie"><div className="corps champs rappel-copie"><p>{attend ? <>La copie automatique attend votre accord pour écrire dans « {c.dossier} ».</> : <>{derniereCopie(le)}. Un geste suffit, pour ne jamais rien perdre.</>}</p><div className="actions">{attend ? <Bouton genre="plein" petit icone={<FolderCheck />} disabled={!!c.enCours} onClick={() => void essayer(redonnerAccord)}>{c.enCours ?? 'Autoriser'}</Bouton> : <BoutonSauver petit>Sauvegarder</BoutonSauver>}<a className="bouton texte petit" href="#/sauvegarde">En savoir plus</a></div></div></Section>;
}

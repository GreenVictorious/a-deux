/** Trouver : quelques lettres, et l'on est sur la bonne page. Ctrl K ou / à l'ordinateur, page Plus au téléphone. */
import { useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { useEtat } from '../donnees/carnet.ts';
import { trouver, type Trouvaille } from '../domaine/trouver.ts';
import { cx, Feuille, useLarge } from './base.tsx';
import { aller } from './route.ts';

const DEMANDE = 'a-deux:trouver';
export const demanderTrouver = () => dispatchEvent(new Event(DEMANDE));
export const surDemande = (f: () => void) => { addEventListener(DEMANDE, f); return () => removeEventListener(DEMANDE, f); };
export const TOUCHE = /mac|iphone|ipad/i.test(navigator.platform) ? '⌘ K' : 'Ctrl K';

export function Trouver({ pages, onFermer }: { pages: Trouvaille[]; onFermer: () => void }) {
  const e = useEtat(); const [q, chercher] = useState(''); const [n, viser] = useState(0); const l = trouver(e, q, pages); const i = Math.min(n, Math.max(0, l.length - 1)); const large = useLarge();
  const ouvrir = (t: Trouvaille | undefined) => { if (!t) return; onFermer(); aller(t.lien); };
  return (
    <Feuille titre="Trouver" onFermer={onFermer}>
      <div className="recherche trouver"><Search aria-hidden /><input type="search" data-depart="toujours" autoComplete="off" value={q} placeholder="Un nom, une tâche, une page…" aria-label="Trouver dans le carnet" role="combobox" aria-expanded={l.length > 0} aria-controls="trouvailles" aria-activedescendant={l.length ? `trouvaille-${i}` : undefined}
        onChange={(x) => { chercher(x.target.value); viser(0); }} onKeyDown={(x) => { if (x.key === 'ArrowDown' || x.key === 'ArrowUp') { x.preventDefault(); viser((i + (x.key === 'ArrowDown' ? 1 : l.length - 1)) % Math.max(1, l.length)); } else if (x.key === 'Enter') { x.preventDefault(); ouvrir(l[i]); } else if (x.key === 'Escape') { x.preventDefault(); onFermer(); } }} /></div>
      {l.length > 0 && <ul className="trouvailles" id="trouvailles" role="listbox" aria-label="Résultats">{l.map((t, k) => <li key={t.cle} id={`trouvaille-${k}`} role="option" aria-selected={k === i} className={cx(k === i && 'visee')} onPointerMove={() => viser(k)} onClick={() => ouvrir(t)}><span>{t.titre}</span><small>{t.detail}</small>{k === i && large && <CornerDownLeft aria-hidden />}</li>)}</ul>}
      {q.trim() && !l.length && <p className="discret">Rien à ce nom dans le carnet.</p>}
      {!q.trim() && <p className="discret">Prestataires, invités, tâches, dépenses, documents : deux ou trois lettres suffisent.</p>}
      {large && <p className="touches"><span><kbd>{TOUCHE}</kbd> trouver</span><span><kbd>N</kbd> ajouter</span><span><kbd>Échap</kbd> fermer</span></p>}
    </Feuille>
  );
}

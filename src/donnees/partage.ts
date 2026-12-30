/** Un partage du téléphone (une épingle, une page) attend dans le « + », même s'il faut d'abord se connecter. À lire avant le routeur. */
import { garderBrouillon, lireBrouillon } from './brouillons.ts';

const partage = new URLSearchParams(location.search);
if ([...partage.keys()].some((k) => k.startsWith('partage_'))) {
  const recu = [...new Set(['titre', 'texte', 'lien'].map((k) => partage.get(`partage_${k}`)?.trim()).filter((x): x is string => !!x))]; const avant = lireBrouillon<{ t: string }>('note')?.t; const t = [avant, ...recu.filter((x) => !avant?.includes(x))].filter(Boolean).join('\n').slice(0, 4000);
  if (t) garderBrouillon('note', { t }); history.replaceState(null, '', `${location.pathname}#/${t ? '?ajouter=1' : ''}`);
}

/** Les mots en bas de l'écran : aucun ne doit en faire disparaître un autre qui compte. */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { annoncer, dire, lu, taire } from '../../src/ui/messages.ts';
beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { taire(); taire(); vi.useRealTimers(); });
const rien = { libelle: 'Voir', faire: () => undefined };
it('une nouvelle attend qu’un « Annuler » ait fini, puis s’affiche', () => {
  dire('Tâche ajoutée', { action: { libelle: 'Annuler', faire: () => undefined } }); annoncer('Rebecca a ajouté « Le Moulin »', rien); expect(lu()).toBe('Tâche ajoutée');
  vi.advanceTimersByTime(7000); expect(lu()).toBe('Rebecca a ajouté « Le Moulin »'); vi.advanceTimersByTime(7000); expect(lu()).toBeUndefined();
});
it('« Une nouvelle version est prête » cède la place, puis revient', () => {
  dire('Une nouvelle version est prête', { duree: 600000, action: rien }); annoncer('Rebecca a ajouté « Le Moulin »', rien); expect(lu()).toBe('Rebecca a ajouté « Le Moulin »');
  annoncer('Rebecca a ajouté « Le Clos »', rien); vi.advanceTimersByTime(14000); expect(lu()).toBe('Une nouvelle version est prête');
});

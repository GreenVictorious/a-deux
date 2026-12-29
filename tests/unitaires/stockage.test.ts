/** Un téléphone qui refuse d'écrire (stockage plein, navigation privée) ne bloque ni ne perd rien. */
import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import * as idb from '../../src/donnees/idb.ts';

afterEach(() => { vi.restoreAllMocks(); });
it('garde en mémoire ce que le téléphone refuse, le signale, puis le retire une fois parti', async () => {
  idb.choisirBase('essai-1'); await idb.ecrire('file', 'a', { cle: 'a' }); expect(idb.fragile()).toBe(false);
  const plein = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('plein', 'QuotaExceededError'); });
  await idb.ecrire('file', 'b', { cle: 'b' }); expect(idb.fragile()).toBe(true); expect(await idb.lire('file', 'b')).toEqual({ cle: 'b' }); expect((await idb.lireTout<{ cle: string }>('file')).map((x) => x.cle)).toEqual(['a', 'b']);
  plein.mockRestore(); await idb.ecrire('file', 'b', { cle: 'b' }); expect(idb.fragile()).toBe(false); expect(await idb.lireTout('file')).toHaveLength(2); await idb.effacer('file', 'b'); expect(await idb.lireTout('file')).toHaveLength(1);
});
it('sans aucun stockage : écrit et relit en mémoire, et distingue « absent » d’« illisible »', async () => {
  idb.choisirBase('essai-2'); vi.spyOn(indexedDB, 'open').mockImplementation(() => { throw new DOMException('refusé', 'SecurityError'); });
  await idb.ecrire('file', 'c', 1); expect(await idb.lire('file', 'c')).toBe(1); await expect(idb.lire('file', 'd')).rejects.toThrow(); await idb.effacer('file', 'c'); expect(idb.fragile()).toBe(false); await expect(idb.lireTout('file')).rejects.toThrow();
});

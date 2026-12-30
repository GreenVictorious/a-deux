/**
 * Petit accès à IndexedDB : le carnet reste lisible et modifiable sans réseau.
 * Quand le téléphone refuse d'écrire (stockage plein, navigation privée), la donnée est gardée en mémoire le temps de partir.
 */
export type Magasin = 'cache' | 'file' | 'fichiers';
const memoire: Record<Magasin, Map<string, unknown>> = { cache: new Map(), file: new Map(), fichiers: new Map() };
/** Vrai si des changements non envoyés ne tiennent qu'en mémoire : fermer l'app les perdrait. */
export const fragile = () => memoire.file.size > 0;
let nomBase = 'a-deux';
let ouverte: Promise<IDBDatabase> | null = null;
export const choisirBase = (nom: string) => { if (nom !== nomBase) { nomBase = nom; ouverte = null; } for (const m of Object.values(memoire)) m.clear(); };

function ouvrir(): Promise<IDBDatabase> {
  ouverte ??= new Promise((ok, ko) => {
    const r = indexedDB.open(nomBase, 1);
    r.onupgradeneeded = () => { for (const m of ['cache', 'file', 'fichiers']) r.result.createObjectStore(m); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); ouverte = null; }; ok(r.result); };
    r.onerror = () => { ouverte = null; ko(r.error); };
  });
  return ouverte;
}
async function faire<T>(m: Magasin, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await ouvrir();
  return new Promise((ok, ko) => {
    const t = db.transaction(m, mode); const r = f(t.objectStore(m));
    t.oncomplete = () => ok((r as IDBRequest<T> | undefined)?.result as T); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error);
  });
}
export const lire = async <T>(m: Magasin, cle: string) => (memoire[m].has(cle) ? memoire[m].get(cle) as T : faire<T | undefined>(m, 'readonly', (s) => s.get(cle)));
export async function lireTout<T>(m: Magasin) {
  const autres = [...memoire[m].values()] as T[];
  try { const l = await faire<T[]>(m, 'readonly', (s) => s.getAll()); return autres.length ? [...l, ...autres] : l; } catch (x) { if (autres.length) return autres; throw x; }
}
/** N'échoue jamais : ce que le téléphone refuse de garder reste en mémoire. */
export async function ecrire(m: Magasin, cle: string, v: unknown): Promise<void> {
  try { await faire(m, 'readwrite', (s) => { s.put(v, cle); }); memoire[m].delete(cle); } catch { if (m !== 'cache') memoire[m].set(cle, v); }
}
export async function effacer(m: Magasin, cle: string): Promise<void> { memoire[m].delete(cle); await faire(m, 'readwrite', (s) => { s.delete(cle); }).catch(() => undefined); }
export async function toutEffacer() { for (const m of ['cache', 'file', 'fichiers'] as const) { memoire[m].clear(); await faire(m, 'readwrite', (s) => { s.clear(); }); } }
/** Le carnet gardé ici pour l'autre profil, quand il quitte cet ordinateur. */
export const effacerBase = (nom: string) => new Promise<void>((ok) => { try { const r = indexedDB.deleteDatabase(nom); r.onsuccess = r.onerror = r.onblocked = () => ok(); } catch { ok(); } });

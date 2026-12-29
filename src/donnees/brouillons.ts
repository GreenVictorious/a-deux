/** Une saisie commencée n'est jamais perdue : elle attend sur l'appareil jusqu'à l'enregistrement. */
import { useCallback, useState } from 'react';
const cleDe = (k: string) => `a-deux:brouillon:${k}`;
export const lireBrouillon = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(cleDe(k)) ?? 'null') as T | null; } catch { return null; } };
export const garderBrouillon = (k: string, v: unknown) => { try { localStorage.setItem(cleDe(k), JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } };
export const jeterBrouillon = (k: string) => { try { localStorage.removeItem(cleDe(k)); } catch { /* rien */ } };
export function useBrouillon<T extends object>(cle: string, depart: T) {
  const [v, poser] = useState<T>(() => ({ ...depart, ...(lireBrouillon<T>(cle) ?? {}) }));
  const [repris] = useState(() => lireBrouillon(cle) !== null);
  const changer = useCallback((p: Partial<T>) => poser((x) => { const y = { ...x, ...p }; garderBrouillon(cle, y); return y; }), [cle]);
  const vider = useCallback(() => { jeterBrouillon(cle); poser(depart); }, [cle]); // eslint-disable-line
  return { v, changer, vider, repris };
}

/** Petites mémoires propres à cet appareil. Certains navigateurs refusent : on s'en passe sans bruit. */
export const seSouvenir = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* rien */ } };
export const souvenir = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const oublierBrouillons = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('a-deux:brouillon:')) localStorage.removeItem(k); } catch { /* rien */ } };

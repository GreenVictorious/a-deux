/** La copie qui se fait toute seule. Le dossier est un vrai dossier du navigateur, sans la fenêtre de choix du système. */
import { expect, test, type Page } from '@playwright/test';

const va = async (p: Page, h: string) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(250); };
const dossier = (p: Page) => p.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('À deux', { create: true }); const l: { nom: string; octets: number }[] = []; for await (const f of (d as unknown as { values(): AsyncIterable<FileSystemFileHandle> }).values()) l.push({ nom: f.name, octets: (await f.getFile()).size }); return l.sort((a, b) => a.nom.localeCompare(b.nom)); });
/** Recule la dernière copie d'autant de jours, comme si le temps avait passé. */
const vieillir = (p: Page, jours: number) => p.evaluate((n) => new Promise<void>((ok, ko) => { const r = indexedDB.open('a-deux-demonstration'); r.onerror = () => ko(r.error); r.onsuccess = () => { const t = r.result.transaction('cache', 'readwrite'); const s = t.objectStore('cache'); const g = s.get('copies'); g.onsuccess = () => { s.put({ ...g.result, le: new Date(Date.now() - n * 864e5).toISOString(), essai: undefined }, 'copies'); }; t.oncomplete = () => { r.result.close(); ok(); }; }; }), jours);
const jour = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).showDirectoryPicker = async () => { if (localStorage.getItem('essai:refuse')) throw new DOMException('non', 'AbortError'); return (await navigator.storage.getDirectory()).getDirectoryHandle('À deux', { create: true }); };
    const vrai = (FileSystemHandle.prototype as any).queryPermission; (FileSystemHandle.prototype as any).queryPermission = function (o: object) { return localStorage.getItem('essai:accord') === 'redemander' ? Promise.resolve('prompt') : vrai.call(this, o); };
    (FileSystemHandle.prototype as any).requestPermission = async () => { localStorage.removeItem('essai:accord'); return 'granted'; };
  });
  await page.goto('/?demo'); await expect(page.locator('.navigation')).toBeVisible();
});

test('un dossier choisi une fois, puis une copie chaque semaine, et seulement les quatre dernières', async ({ page }) => {
  const nom = `a-deux-exemple-auto-${jour()}.zip`; await va(page, '#/sauvegarde');
  await page.evaluate(() => localStorage.setItem('essai:refuse', '1')); await page.getByRole('button', { name: 'Choisir un dossier' }).click(); await page.waitForTimeout(300); await expect(page.getByRole('button', { name: 'Choisir un dossier' })).toBeEnabled(); expect(await dossier(page)).toEqual([]);
  await page.evaluate(() => localStorage.removeItem('essai:refuse')); await page.getByRole('button', { name: 'Choisir un dossier' }).click(); await expect(page.getByText('Une copie chaque semaine dans « À deux »')).toBeVisible(); await expect(page.getByText('Dernière copie aujourd’hui')).toBeVisible();
  const premier = await dossier(page); expect(premier.map((f) => f.nom)).toEqual([nom]); expect(premier[0].octets).toBeGreaterThan(2000);
  // Des copies plus anciennes, et un fichier à eux : il ne doit jamais être touché.
  await page.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('À deux'); for (const n of ['a-deux-exemple-auto-2026-01-01.zip', 'a-deux-exemple-auto-2026-02-01.zip', 'a-deux-exemple-auto-2026-03-01.zip', 'a-deux-exemple-auto-2026-04-01.zip', 'contrat du lieu.zip']) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write('ancien'); await w.close(); } });
  // Trop tôt : rien ne se passe. Une semaine plus tard, à l'ouverture, la copie se fait sans un geste.
  await vieillir(page, 3); await page.reload(); await page.waitForTimeout(7500); expect(await dossier(page)).toHaveLength(6);
  await vieillir(page, 8); await page.reload(); await expect.poll(async () => (await dossier(page)).map((f) => f.nom), { timeout: 12_000 }).toEqual(['a-deux-exemple-auto-2026-02-01.zip', 'a-deux-exemple-auto-2026-03-01.zip', 'a-deux-exemple-auto-2026-04-01.zip', nom, 'contrat du lieu.zip'].sort((a, b) => a.localeCompare(b)));
});

test('le navigateur redemande l’accord, le dossier disparaît, puis on arrête', async ({ page }) => {
  await va(page, '#/sauvegarde'); await page.getByRole('button', { name: 'Choisir un dossier' }).click(); await expect(page.getByText('Une copie chaque semaine dans « À deux »')).toBeVisible();
  await vieillir(page, 8); await page.evaluate(() => localStorage.setItem('essai:accord', 'redemander')); await page.reload(); await va(page, '#/sauvegarde'); await expect(page.getByText('Le navigateur redemande votre accord')).toBeVisible();
  await page.getByRole('button', { name: 'Autoriser' }).click(); await expect(page.getByText('La dernière : aujourd’hui.')).toBeVisible();
  // Dossier supprimé : la copie demandée n'est pas perdue, elle arrive dans les téléchargements, et l'on est prévenu.
  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('À deux', { recursive: true })); const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sauvegarder maintenant' }).click()]); expect(d.suggestedFilename()).toBe(`a-deux-exemple-${jour()}.zip`);
  await expect(page.getByText('n’est plus accessible')).toBeVisible(); await page.getByRole('button', { name: 'Arrêter' }).click(); await expect(page.getByRole('button', { name: 'Choisir un dossier' })).toBeVisible();
});

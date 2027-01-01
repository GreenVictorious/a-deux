/** Tout ce qui sort de l'app : PDF, tableaux, calendrier, sauvegarde. Sur les données d'exemple. */
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

mkdirSync('test-results/sorties', { recursive: true });
const va = async (p: Page, h: string) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(300); };
const fermer = async (p: Page) => { await p.keyboard.press('Escape'); await expect(p.getByRole('dialog')).toHaveCount(0); await p.waitForTimeout(250); };
const recevoir = async (p: Page, clic: () => Promise<unknown>) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15_000 }), clic()]); const f = `test-results/sorties/${d.suggestedFilename()}`; await d.saveAs(f); return f; };
const pdf = async (p: Page) => { const f = await recevoir(p, () => p.getByRole('dialog').getByRole('button', { name: 'Enregistrer le PDF' }).click()); return { f, t: execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }).replace(/[\u00a0\u202f]/g, ' ') }; };
test.beforeEach(async ({ page }) => { await page.goto('/?demo'); await expect(page.locator('.navigation')).toBeVisible(); });

test('jour J : la version des témoins ne montre ni budget ni notes privées', async ({ page }) => {
  await va(page, '#/jour-j'); await page.getByRole('button', { name: 'Obtenir le PDF' }).click();
  const a = page.getByRole('dialog'); await a.getByRole('radio', { name: /témoins/i }).click(); const t = await pdf(page); expect(t.t).toContain('Installation des tables'); expect(t.t).not.toMatch(/€/); expect(t.t).not.toMatch(/Respirer|Solde/);
  await a.getByRole('radio', { name: /nous/i }).click(); const n = await pdf(page); expect(n.t).toContain('Installation des tables'); expect(n.t).toMatch(/Respirer/); expect(n.t).toMatch(/Solde du traiteur/);
});
test('planche de style : pas de commentaire sans l’avoir demandé', async ({ page }) => {
  await va(page, '#/style'); await page.locator('.planches a').first().click(); await page.getByRole('button', { name: 'Envoyer la planche en PDF' }).click(); const x = await pdf(page); expect(x.t).toContain('Dîner aux chandelles'); expect(x.t).not.toMatch(/Laurent j’adore|Rebecca j’adore/);
});
test('budget, traiteur et placement', async ({ page }) => {
  await va(page, '#/budget'); await page.getByRole('button', { name: 'Exporter' }).click(); expect((await pdf(page)).t).toMatch(/26 000/); await fermer(page);
  await va(page, '#/invites/repas'); await page.getByRole('button', { name: 'Traiteur' }).click(); const t = await pdf(page); expect(t.t).toMatch(/repas|couverts/i); expect(t.t, 'aucun nom par défaut').not.toMatch(/Kowalski|Aubertin|Okafor/); await fermer(page);
  await va(page, '#/invites/tables'); await page.getByRole('button', { name: 'Placement' }).click(); const p = await pdf(page); expect(p.t).toMatch(/Plan de table/); expect(p.t).toContain('Les Tilleuls'); expect(p.t, 'le plan de table ne dit rien des allergies').not.toMatch(/allergi|coque|gluten/i);
  const csv = readFileSync(await recevoir(page, () => page.getByRole('dialog').getByRole('button', { name: 'Tableau CSV' }).click()), 'utf8'); expect(csv.startsWith('\ufeff')).toBe(true); expect(csv).not.toMatch(/allergi|coque/i);
});
test('sauvegarde complète, puis restauration', async ({ page }) => {
  await va(page, '#/sauvegarde'); await expect(page.getByText('Aucune copie pour l’instant')).toBeVisible(); const f = await recevoir(page, () => page.getByRole('button', { name: 'Sauvegarder maintenant' }).click()); await expect(page.getByText('Dernière copie aujourd’hui')).toBeVisible(); await expect(page.getByText(/fiches copiées et relues/)).toBeVisible(); const l = execFileSync('unzip', ['-l', f], { encoding: 'utf8' }); for (const x of ['LISEZ-MOI.txt', 'carnet.json', 'tableaux/', 'calendrier.ics']) expect(l).toContain(x);
  await va(page, '#/a-classer'); await page.getByText('Photomaton dans la remise').click(); await page.waitForTimeout(300); await va(page, '#/sauvegarde'); await page.locator('input[data-restaurer]').setInputFiles(f); await expect(page.getByRole('dialog')).toContainText(/restaur|sauvegarde/i);
});

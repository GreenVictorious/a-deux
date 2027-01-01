import { expect, test } from '@playwright/test';

/** Chaque écran, avec les données d'exemple : pas de débordement, pas d'erreur, des cibles assez grandes et nommées. */
const ECRANS = ['', 'decider', 'invites', 'invites/repas', 'invites/tables', 'budget', 'budget/scenarios', 'prestataires', 'rechercher', 'rechercher?cat=traiteur', 'taches', 'style', 'style/finalistes', 'style/revelation', 'a-classer', 'documents', 'jour-j', 'semaine', 'assistants', 'assistants/importer', 'assistants/relier', 'historique', 'sauvegarde', 'reglages', 'plus'];
for (const lot of [ECRANS.slice(0, 12), ECRANS.slice(12)]) test(`écrans : ${lot[0] || 'accueil'} à ${lot.at(-1)}`, async ({ page }) => {
  const erreurs: string[] = []; page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto('/?demo'); await expect(page.locator('.navigation')).toBeVisible();
  for (const e of lot) await test.step(e || 'accueil', async () => {
    await page.evaluate((x) => { location.hash = `#/${x}`; }, e); await expect(page.locator('main h1, main .ouverture-page').first()).toBeVisible(); await page.waitForTimeout(150);
    const d = await page.evaluate(() => {
      const visibles = [...document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [role=radio]')].filter((x) => x.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && x.getBoundingClientRect().width > 1);
      const nom = (x: HTMLElement) => x.getAttribute('aria-label') || x.innerText?.trim() || x.getAttribute('title') || (x as HTMLInputElement).labels?.[0]?.innerText || (x.getAttribute('aria-labelledby') && 'ok') || x.getAttribute('placeholder') || '';
      return { deborde: document.documentElement.scrollWidth - innerWidth, anonymes: visibles.filter((x) => !nom(x)).map((x) => x.outerHTML.slice(0, 140)), petites: innerWidth > 900 ? [] : visibles.filter((x) => /BUTTON/.test(x.tagName) && x.getBoundingClientRect().height < 32).map((x) => `${Math.round(x.getBoundingClientRect().height)} ${x.innerText || x.outerHTML.slice(0, 100)}`) };
    });
    expect.soft(d.deborde, `débordement sur « ${e} »`).toBeLessThanOrEqual(0); expect.soft(d.anonymes, `sans nom sur « ${e} »`).toEqual([]); expect.soft(d.petites, `trop petites sur « ${e} »`).toEqual([]);
  });
  expect(erreurs).toEqual([]);
});

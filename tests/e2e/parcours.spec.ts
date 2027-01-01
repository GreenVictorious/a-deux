/** Laurent et Rebecca, deux téléphones, la vraie base locale. Les étapes se suivent : chacune part de ce que la précédente a laissé. */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { randomBytes, createHash } from 'node:crypto';
import { MCP, MDP, outil, post, sql, URL_SB, vider } from '../integration/aide.ts';

test.describe.configure({ mode: 'serial' });
let L: Page; let R: Page; let cl: BrowserContext; let cr: BrowserContext; let lien = '';
const erreurs: string[] = [];
const va = async (p: Page, h: string) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(250); };
const veiller = (p: Page, qui: string) => p.on('pageerror', (e) => erreurs.push(`${qui} : ${e.message}`));
const ajouter = async (p: Page, quoi: string) => { await p.getByRole('button', { name: 'Ajouter', exact: true }).first().click(); await p.locator('.tuiles button', { hasText: quoi }).click(); };
const temoin = (p: Page, t: string) => p.locator('.temoin:visible', { hasText: t });
const image = (p: Page, nom: string) => p.screenshot({ path: `test-results/images/${nom}.png`, fullPage: true });

test.beforeAll(async ({ browser }, info) => {
  vider(); const o = { ...info.project.use, permissions: ['clipboard-read', 'clipboard-write'] } as object;
  cl = await browser.newContext(o); cr = await browser.newContext(o); L = await cl.newPage(); R = await cr.newPage(); veiller(L, 'Laurent'); veiller(R, 'Rebecca');
});
test.afterAll(async () => { await cl?.close(); await cr?.close(); });
test.afterEach(() => { expect(erreurs).toEqual([]); });

test('Laurent ouvre le carnet et invite Rebecca, qui arrive sur le même', async () => {
  await L.goto('/'); await L.getByRole('button', { name: 'J’ai un code' }).click(); await L.getByLabel('Code').fill('code-local-de-test'); await L.getByRole('radio', { name: 'Laurent' }).click();
  await L.getByLabel('Adresse électronique').fill('laurent@essai.test'); await L.getByLabel('Mot de passe').fill(MDP); await L.getByRole('button', { name: 'Ouvrir le carnet' }).click();
  await L.getByRole('button', { name: 'Commencer' }).click(); await L.getByLabel('Ou une date déjà choisie').fill('2028-09-16'); await L.getByRole('button', { name: 'Continuer' }).click(); await L.getByRole('button', { name: 'Continuer' }).click();
  await L.getByLabel('Au moins').fill('80'); await L.getByLabel('Au plus').fill('110'); await L.getByRole('button', { name: 'Continuer' }).click(); await L.getByLabel(/Plafond/).fill('25 000'); await L.getByRole('button', { name: 'Continuer' }).click(); await L.getByRole('button', { name: 'Ouvrir le carnet' }).click();
  await expect(L.getByText('16 septembre 2028')).toBeVisible();
  await va(L, '#/reglages'); await L.getByRole('button', { name: 'Inviter Rebecca' }).click(); lien = (await L.locator('.adresse code').innerText()).trim(); expect(lien).toContain('#/rejoindre?code='); await L.keyboard.press('Escape');
  await R.goto(lien); await R.getByLabel('Adresse électronique').fill('rebecca@essai.test'); await R.getByLabel('Mot de passe').fill(MDP); await R.getByRole('button', { name: 'Ouvrir le carnet' }).click();
  await expect(R.getByText('16 septembre 2028')).toBeVisible(); await va(R, '#/budget'); await expect(R.getByText(/Plafond 25.000/)).toBeVisible();
});

test('ce que l’un ajoute apparaît chez l’autre sans recharger', async () => {
  test.setTimeout(45_000);
  await va(R, '#/taches'); await va(L, '#/'); await ajouter(L, 'Tâche'); await L.getByLabel(/^Titre/).fill('Visiter la grange'); await L.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  await expect(R.getByText('Visiter la grange')).toBeVisible();
  // Rebecca est ailleurs dans le carnet : un mot l'annonce, et la nouvelle n'est « vue » qu'une fois Aujourd'hui ouvert.
  await va(R, '#/a-classer'); await va(L, '#/'); await ajouter(L, 'Tâche'); await L.getByLabel(/^Titre/).fill('Goûter les vins'); await L.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  const mot = R.locator('.mot'); await expect(mot).toContainText('Laurent a ajouté « Goûter les vins »'); await image(R, 'annonce'); await R.waitForTimeout(8500); await R.reload(); await va(R, '#/'); await expect(R.getByText('Laurent a ajouté « Goûter les vins »')).toBeVisible();
  await va(R, '#/a-classer'); await va(L, `#/taches/${sql("select id from fiches where data->>'titre'='Goûter les vins'")}`); await L.getByLabel('Notes').fill('Samedi'); await L.getByLabel('Notes').blur(); await expect(mot).toContainText('Laurent a modifié « Goûter les vins »'); await mot.getByRole('button', { name: 'Voir' }).click(); await expect(R.getByLabel('Notes')).toHaveValue('Samedi');
  await L.getByRole('button', { name: 'Supprimer la tâche' }).click(); await expect(R.getByText('Goûter les vins')).toHaveCount(0);
  await va(R, '#/invites'); await ajouter(R, 'Invités'); await R.getByLabel(/^Prénoms/).fill('Hélène, Marc, Lou (enfant)'); await R.getByLabel('Nom de famille').fill('Bellanger'); await R.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  await va(L, '#/invites'); await expect(L.getByRole('heading', { name: 'Hélène, Marc et Lou Bellanger' })).toBeVisible(); await expect(L.getByRole('link', { name: 'Lou Bellanger' })).toBeVisible();
});

test('hors réseau : tout reste lisible, la saisie attend, puis part', async () => {
  await L.evaluate(async () => { await navigator.serviceWorker.ready; }); await L.reload(); await expect(L.locator('.navigation')).toBeVisible();
  await cl.setOffline(true); await L.reload(); await expect(L.locator('.navigation')).toBeVisible(); await va(L, '#/invites'); await expect(L.getByText('Hélène').first()).toBeVisible();
  await va(L, '#/'); await L.getByRole('button', { name: 'Ajouter', exact: true }).first().click(); await L.getByLabel('Note rapide').fill('Demander un devis pour la tente'); await L.getByRole('button', { name: 'Garder', exact: true }).click();
  await expect(temoin(L, '1 en attente')).toBeVisible(); await image(L, 'hors-reseau'); await L.reload(); await expect(temoin(L, '1 en attente')).toBeVisible();
  // En vadrouille depuis plus d'une heure : le jeton est périmé et le réseau absent. Le carnet s'ouvre quand même, rien ne se perd.
  await L.evaluate(() => { const s = JSON.parse(localStorage['a-deux-session']); s.expires_at = Math.floor(Date.now() / 1000) - 7200; localStorage['a-deux-session'] = JSON.stringify(s); }); await L.reload(); await expect(L.locator('.navigation')).toBeVisible({ timeout: 3000 }); await expect(temoin(L, '1 en attente')).toBeVisible(); await L.waitForTimeout(2000); await expect(L.locator('.navigation')).toBeVisible();
  await cl.setOffline(false); await expect(temoin(L, 'Enregistré')).toBeVisible({ timeout: 20_000 });
  await va(R, '#/a-classer'); await expect(R.getByText('Demander un devis pour la tente')).toBeVisible();
});

test('même champ modifié des deux côtés : personne n’est écrasé en silence', async () => {
  const id = sql("select id from fiches where type='tache' and supprime_le is null"); await va(L, `#/taches/${id}`); await va(R, `#/taches/${id}`); const notes = (p: Page) => p.getByLabel('Notes');
  await expect(notes(L)).toBeVisible(); await expect(notes(R)).toBeVisible(); await cl.setOffline(true);
  await notes(L).fill('Samedi matin'); await notes(L).blur(); await notes(R).fill('Dimanche après-midi'); await notes(R).blur(); await expect.poll(() => sql(`select data->>'notes' from fiches where id='${id}'`)).toBe('Dimanche après-midi');
  await cl.setOffline(false); await va(L, '#/'); await expect(temoin(L, '1 à régler')).toBeVisible({ timeout: 20_000 }); await temoin(L, '1 à régler').click();
  await expect(L.getByText('Vous avez modifié la même chose tous les deux.')).toBeVisible(); await expect(L.getByText('Dimanche après-midi')).toBeVisible(); await image(L, 'conflit'); await L.getByRole('button', { name: 'Garder celle du carnet' }).click();
  await expect(L.getByText('Tout est enregistré et partagé.')).toBeVisible(); await L.keyboard.press('Escape'); expect(sql(`select data->>'notes' from fiches where id='${id}'`)).toBe('Dimanche après-midi');
});

test('devis, avis, accord à deux, signature, budget', async () => {
  await va(L, '#/'); await ajouter(L, 'Devis'); await L.getByLabel(/^Son nom/).fill('Domaine des Saules'); await L.getByLabel(/^Catégorie/).fill('lieu'); await L.getByLabel(/^Montant/).fill('4 800,50'); await L.getByRole('radio', { name: 'TTC' }).click(); await L.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click();
  await expect(L.getByRole('heading', { name: 'Domaine des Saules' })).toBeVisible(); const v = sql("select id from fiches where type='prestataire'"); const d = sql("select id from fiches where type='devis'"); expect(sql(`select data->>'montant' from fiches where id='${d}'`)).toBe('480050');
  await L.getByRole('radio', { name: 'J’adore' }).click(); await va(R, `#/prestataires/${v}`); await expect(R.getByText('j’adore').first()).toBeVisible();
  await R.getByRole('button', { name: 'Je suis d’accord' }).click(); await expect(R.getByText('Il manque l’accord de Laurent.')).toBeVisible();
  await va(L, `#/prestataires/${v}`); await expect(L.getByText('Rebecca est d’accord. Il ne manque que vous.')).toBeVisible(); await L.getByRole('button', { name: 'Je suis d’accord' }).click(); await expect(R.getByText('Vous êtes d’accord tous les deux.')).toBeVisible(); await image(R, 'accord');
  await va(L, `#/prestataires/${v}/devis/${d}`); await L.getByRole('button', { name: 'C’est signé' }).click(); await L.getByRole('button', { name: 'Noter comme signé' }).click(); await expect(L.getByText(/^Signé\./)).toBeVisible();
  await va(R, '#/budget'); await expect(R.getByText(/4.801|4.800,50/).first()).toBeVisible(); await image(R, 'budget');
});

test('la visite : trois photos et un avis de Rebecca, Laurent les voit et ajoute sa question', async () => {
  const v = sql("select id from fiches where type='prestataire'"); await va(R, `#/prestataires/${v}`); const png = (await import('node:fs')).readFileSync('public/icones/192.png');
  await R.locator('main input[data-fichier]').last().setInputFiles(['cour', 'salle', 'jardin'].map((n) => ({ name: `${n}.png`, mimeType: 'image/png', buffer: png }))); await expect.poll(() => sql("select count(*) from fiches where type='document'"), { timeout: 15_000 }).toBe('3');
  await expect(temoin(R, 'Enregistré').or(R.locator('main h1')).first()).toBeVisible(); await expect.poll(() => sql("select count(*) from storage.objects where bucket_id='documents' and name like (select id::text from espaces limit 1) || '/%'"), { timeout: 15_000 }).toBe('3');
  await R.getByRole('button', { name: 'Ajouter un mot' }).click(); await R.locator('.mon-mot textarea').fill('La cour est superbe au couchant.'); await R.locator('.mon-mot').getByRole('button').last().click();
  await va(L, `#/prestataires/${v}`); await expect(L.getByText('La cour est superbe au couchant.')).toBeVisible(); await expect.poll(() => L.locator('main img').evaluateAll((l) => l.filter((x) => (x as HTMLImageElement).naturalWidth > 10).length)).toBeGreaterThanOrEqual(3);
  await L.getByPlaceholder('Une question à ne pas oublier').fill('À quelle heure faut-il rendre les clés ?'); await L.getByPlaceholder('Une question à ne pas oublier').press('Enter'); await expect(R.getByText('À quelle heure faut-il rendre les clés ?')).toBeVisible(); await image(L, 'visite');
});

test('le menu de Rebecca et la table de Laurent, au même instant, sur le même invité', async () => {
  const etat = () => sql("select concat_ws('|', (select count(*) from jsonb_object_keys(coalesce(data->'menus','{}'))), (select count(*) from jsonb_object_keys(coalesce(data->'tables','{}')))) from fiches where type='invite' and data->>'prenom'='Hélène'");
  await va(R, `#/invites/${sql("select id from fiches where type='invite' and data->>'prenom'='Hélène'")}`); await R.locator('.ligne', { hasText: 'Dîner' }).locator('select').selectOption({ label: 'Présent' }); await R.waitForTimeout(300);
  await va(R, '#/invites/repas'); await R.getByRole('button', { name: 'Menu adulte' }).click(); await expect(R.getByRole('dialog')).toBeVisible(); await R.waitForTimeout(400); await R.keyboard.press('Escape'); await expect(R.getByRole('dialog')).toHaveCount(0);
  await va(L, '#/invites/tables'); await L.getByRole('button', { name: 'Ajouter une table' }).click(); await L.waitForTimeout(400); if (await L.getByRole('dialog').count()) { await L.keyboard.press('Escape'); await L.waitForTimeout(300); }
  await expect(temoin(L, 'à régler')).toHaveCount(0); await expect.poll(() => sql("select count(*) from fiches where type in ('menu','table')")).toBe('2'); await expect(R.getByRole('button', { name: /aux adultes$/ })).toBeVisible();
  await cl.setOffline(true); await cr.setOffline(true);
  await R.getByRole('button', { name: /aux adultes$/ }).click(); await L.getByRole('button', { name: /Hélène/ }).first().click(); await L.getByRole('button', { name: /^Placer la sélection/ }).click(); expect(etat()).toBe('0|0');
  await cr.setOffline(false); await cl.setOffline(false); await expect.poll(etat, { timeout: 20_000 }).toBe('1|1');
  await L.reload(); await R.reload(); await va(L, '#/invites/tables'); await expect(L.locator('.table').getByRole('button', { name: /Hélène/ })).toBeVisible(); await va(R, '#/invites/tables'); await expect(R.locator('.table').getByRole('button', { name: /Hélène/ })).toBeVisible(); await va(L, '#/invites/repas'); await expect(L.getByRole('button', { name: /aux adultes$/ })).toHaveCount(0); await image(L, 'repas');
});

test('style chacun de son côté : rien ne se voit avant la fin des deux', async () => {
  const tour = async (p: Page, votes: string[]) => { await va(p, '#/style/explorer'); for (const x of votes) { await p.locator('.explorer, main').getByRole('radio', { name: x }).first().click(); await p.waitForTimeout(450); } await p.getByRole('button', { name: /J’ai terminé|Découvrir/ }).click(); };
  await tour(L, ['J’adore', 'Sans moi', 'Pourquoi pas']); await va(R, '#/style'); await expect(R.getByText('Commencer')).toBeVisible(); expect(await R.content()).not.toContain('Laurent adore');
  const secrets = await R.evaluate(async () => { const n = (await indexedDB.databases()).map((x) => x.name!).filter(Boolean); const t: unknown[] = []; for (const nom of n) await new Promise<void>((ok) => { const o = indexedDB.open(nom); o.onsuccess = () => { const b = o.result; const s = [...b.objectStoreNames]; if (!s.length) { b.close(); ok(); return; } const tx = b.transaction(s); s.forEach((x) => { const q = tx.objectStore(x).getAll(); q.onsuccess = () => t.push(q.result); }); tx.oncomplete = () => { b.close(); ok(); }; }; }); return JSON.stringify(t); });
  expect(secrets.includes('"sans_moi"')).toBe(false);
  await tour(R, ['J’adore', 'J’adore', 'Sans moi']); await va(R, '#/style/revelation'); await expect(R.getByRole('heading', { name: 'Dîner aux chandelles' }).first()).toBeVisible(); await image(R, 'revelation');
  await va(L, '#/style/revelation'); await expect(L.getByRole('heading', { name: 'Dîner aux chandelles' }).first()).toBeVisible();
});

test('des épingles : collées dans une planche, partagées depuis le téléphone, vues par l’autre', async () => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'); const demandes: string[][] = [];
  for (const c of [cl, cr]) {
    await c.route('**/functions/v1/api/v1/epingles', async (r) => { const { liens } = r.request().postDataJSON() as { liens: string[] }; demandes.push(liens); await r.fulfill({ json: { epingles: liens.map((l) => { const id = l.includes('pin.it') ? '99360735500167749' : /(\d+)/.exec(l)![1]; return id === '55555555' ? { id, url: `https://www.pinterest.com/pin/${id}/` } : { id, url: `https://www.pinterest.com/pin/${id}/`, titre: `Trouvaille ${id.slice(-3)}`, auteur: 'Une fleuriste', vignette: `https://i.pinimg.com/236x/${id}.png`, largeur: 236, hauteur: 300 }; }) } }); });
    await c.route('https://i.pinimg.com/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG })); await c.route('https://assets.pinterest.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>Affichage officiel</p>' }));
  }
  await va(L, '#/style'); await L.locator('.planches a').first().click(); await L.getByRole('button', { name: 'Pinterest', exact: true }).click(); await L.getByLabel('Les liens des épingles').fill('Regarde ! https://pin.it/3AbCd9\nhttps://www.pinterest.fr/pin/55555555/?sender=42\nhttps://www.pinterest.fr/pin/77777777/');
  await expect(L.locator('.epingles li')).toHaveCount(3); await expect(L.locator('.epingles img.epingle')).toHaveCount(2); await L.locator('.epingles li', { hasText: 'Trouvaille 777' }).getByRole('button').click(); await image(L, 'epingles-ajout'); await L.getByRole('button', { name: 'Ajouter 2 épingles' }).click(); await expect(L.locator('.mots', { hasText: '2 épingles rangées' })).toBeVisible();
  await expect(L.locator('.mosaique img.epingle[alt="Trouvaille 749"]')).toBeVisible(); await expect(L.locator('.mosaique .carte-epingle')).toBeVisible(); await expect.poll(() => sql(`select string_agg(data->>'source_url', ' ' order by data->>'source_url') from fiches where type = 'inspiration' and data->>'source_url' like '%pinterest%'`)).toContain('https://www.pinterest.com/pin/55555555/ https://www.pinterest.com/pin/99360735500167749/');
  expect(sql(`select count(*) from fiches where data::text ~ 'Trouvaille|pinimg|fleuriste'`)).toBe('0'); await L.locator('.mosaique .carte-epingle').click(); await expect(L.frameLocator('.epingle-officielle').getByText('Affichage officiel')).toBeVisible(); await L.keyboard.press('Escape'); await expect(L.getByRole('dialog')).toHaveCount(0);
  await L.locator('.mosaique button', { hasText: 'Trouvaille 749' }).click(); await expect(L.getByText('Épinglé par Une fleuriste')).toBeVisible(); await expect(L.getByRole('link', { name: 'Ouvrir dans Pinterest' })).toHaveAttribute('href', 'https://www.pinterest.com/pin/99360735500167749/'); await L.keyboard.press('Escape');
  const ici = await L.evaluate(() => location.hash); await va(R, ici); await expect(R.locator('.mosaique img.epingle[alt="Trouvaille 749"]')).toBeVisible();
  // Rebecca partage depuis l'application Pinterest : le carnet s'ouvre sur l'épingle, déjà prête à ranger.
  await R.goto('/?partage_titre=&partage_texte=' + encodeURIComponent('J’ai trouvé ça ! https://pin.it/3AbCd9 https://www.pinterest.fr/pin/88888888/') + '&partage_lien='); await expect(R.locator('.epingles img.epingle')).toHaveCount(2); expect(new URL(R.url()).search).toBe(''); await expect(R.locator('.epingles')).toContainText('Déjà dans');
  await R.getByRole('radio', { name: 'Plus tard' }).click(); await R.getByRole('button', { name: 'Ajouter 2 épingles' }).click(); await expect(R.locator('.mots', { hasText: /1 épingle rangée dans «.À classer.»/ })).toBeVisible(); await va(L, '#/a-classer'); await L.getByText('Épingle Pinterest').click(); await expect(L.getByRole('dialog').locator('img.epingle')).toBeVisible(); await L.keyboard.press('Escape'); expect(demandes.every((x) => x.length <= 12)).toBe(true);
});

test('importer le bloc du cahier des charges, deux fois, sans doublon', async () => {
  const bloc = 'Voici :\n```json\n{ "schema": "mariage.v1", "operations": [ { "id": "visite-test-01", "type": "task.create", "data": { "title": "Demander si le ménage est inclus dans la location", "assignee": "Laurent" } } ] }\n```';
  const lire = async () => { await va(R, '#/assistants/importer'); await R.getByLabel('La réponse de l’assistant').fill(bloc); await R.getByRole('button', { name: 'Lire les propositions' }).click(); };
  await lire(); await expect(R.getByText('Ajouter la tâche « Demander si le ménage est inclus dans la location » pour Laurent')).toBeVisible(); expect(sql("select count(*) from fiches where data->>'titre' like 'Demander si le ménage%'")).toBe('0');
  await R.getByRole('button', { name: /^Appliquer/ }).click(); await expect.poll(() => sql("select count(*) from fiches where data->>'titre' like 'Demander si le ménage%'")).toBe('1');
  await va(R, '#/'); await lire(); await expect(R.getByText('Cette proposition a déjà été appliquée une fois.', { exact: false })).toBeVisible(); expect(sql("select count(*) from fiches where data->>'titre' like 'Demander si le ménage%'")).toBe('1');
});

test('un assistant demande l’accès, ajoute, propose, puis l’accès est coupé', async () => {
  const retour = 'http://127.0.0.1:4173/icones/icone.svg'; const meta = await (await fetch(`${URL_SB}/auth/v1/.well-known/oauth-authorization-server`)).json();
  const client = (await post(meta.registration_endpoint, { client_name: 'Assistant d’essai', redirect_uris: [retour], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' })).corps.client_id as string;
  const verif = randomBytes(32).toString('base64url'); const p = await cl.newPage(); veiller(p, 'consentement');
  await p.goto(`${meta.authorization_endpoint}?${new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: retour, code_challenge: createHash('sha256').update(verif).digest('base64url'), code_challenge_method: 'S256', state: 's', scope: 'openid', resource: MCP })}`);
  await expect(p.getByRole('heading', { name: 'Assistant d’essai demande un accès' })).toBeVisible(); await image(p, 'consentement'); await p.getByRole('button', { name: 'Autoriser' }).click(); await p.waitForURL(/code=/);
  const code = new URL(p.url()).searchParams.get('code')!; await p.close();
  const jeton = (await (await fetch(meta.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: retour, client_id: client, code_verifier: verif }) })).json()).access_token as string; expect(jeton).toBeTruthy();
  const outils = sql("select 1") && await (await fetch(MCP, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${jeton}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) })).text(); expect(outils).toContain('ajouter_tache');
  await va(R, '#/taches'); const r = await outil(jeton, 'ajouter_tache', { operation_id: 'essai-1', title: 'Goûter les vins', assignee: 'Ensemble' }); expect(r.erreur, JSON.stringify(r)).toBeUndefined(); await expect(R.getByText('Goûter les vins')).toBeVisible();
  await va(L, '#/assistants/relier'); await L.getByRole('button', { name: /^Couper/ }).click(); await L.getByRole('dialog').getByRole('button', { name: 'Couper l’accès' }).click(); await expect(L.getByText('Aucun assistant n’a accès au carnet.')).toBeVisible();
  const apres = await fetch(MCP, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${jeton}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'ajouter_tache', arguments: { operation_id: 'essai-2', title: 'Interdit' } } }) }); expect(apres.ok && !/refus|coup|autoris|isError/i.test(await apres.text())).toBe(false);
  expect(sql("select count(*) from fiches where data->>'titre'='Interdit'")).toBe('0');
});

test('le lien d’invitation ne sert plus, et un tiers connecté ne voit rien', async ({ browser }) => {
  const c = await browser.newContext(); const p = await c.newPage(); await p.goto(lien); await p.getByLabel('Adresse électronique').fill('curieux@essai.test'); await p.getByLabel('Mot de passe').fill(MDP); await p.getByRole('button', { name: 'Ouvrir le carnet' }).click(); await expect(p.getByRole('button', { name: 'Ouvrir le carnet' })).toBeVisible(); await expect(p.locator('.note.alerte, .note-alerte, .alerte').first()).toBeVisible();
  const secret = (await import('node:fs')).readFileSync('.env.local', 'utf8').match(/TEST_SECRET=(.*)/)![1]; await fetch(`${URL_SB}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: secret, authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'tiers@essai.test', password: MDP, email_confirm: true }) });
  await p.goto('/'); await p.getByLabel('Adresse électronique').fill('tiers@essai.test'); await p.getByLabel('Mot de passe').fill(MDP); await p.getByRole('button', { name: 'Se connecter' }).click(); await expect(p.getByRole('button', { name: 'Se déconnecter' })).toBeVisible(); await image(p, 'tiers'); expect(await p.content()).not.toMatch(/Saules|Bellanger|2028/); await c.close();
});

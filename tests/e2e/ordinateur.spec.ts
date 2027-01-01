/** Laurent et Rebecca devant le même ordinateur : deux vrais comptes, la vraie base locale, un seul écran. */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { appliquer, connecter, creer, installer, lot, MDP, post, sql, URL_SB, vider } from '../integration/aide.ts';

test.describe.configure({ mode: 'serial' });
let P: Page; let c: BrowserContext; let espace = ''; let lieu = ''; let traiteur = ''; let secret = ''; const erreurs: string[] = [];
const va = async (h: string) => { await P.evaluate((x) => { location.hash = x; }, h); await P.waitForTimeout(250); };
const temoin = (t: string) => P.locator('.temoin:visible', { hasText: t }); const place = (n: string) => P.getByRole('group', { name: 'Devant cet écran' }).getByRole('button', { name: n });
const voix = (p: string) => P.getByRole('radiogroup', { name: `Avis de ${p}` }); const image = (nom: string) => P.screenshot({ path: `test-results/images/ordinateur-${nom}.png` });
/** Qui a dit quoi, vu par la base et non par l'écran. */
const avis = (sujet: string, nature = 'avis') => sql(`select string_agg(split_part(u.email,'@',1) || ' ' || coalesce(a.valeur,'?'), ', ' order by u.email) from avis a join auth.users u on u.id=a.auteur where a.sujet_id='${sujet}' and a.nature='${nature}' and a.supprime_le is null`);

test.beforeAll(async ({ browser }, info) => {
  const o = await installer(); espace = o.espace; const l = creer('prestataire', { nom: 'Le Clos des Ormes', categorie: 'Lieu', ville: 'Montfort' }); const t = creer('prestataire', { nom: 'Table ronde', categorie: 'Traiteur' }); const d = creer('decision', { question: 'Chapeau ou pas ?', options: [{ cle: 'a', libelle: 'Avec' }, { cle: 'b', libelle: 'Sans' }], independant: true }); lieu = l.id; traiteur = t.id; secret = d.id;
  const r = await appliquer(o.rebecca, espace, lot(creer('projet', { date: '2028-09-16', secteur: 'Yvelines' }), l, t, d, creer('moment', { nom: 'Vin d’honneur', genre: 'cocktail', repas: 'cocktail', ordre: 1 }), creer('moment', { nom: 'Dîner', genre: 'diner', repas: 'assis', ordre: 2 }), creer('tache', { titre: 'Appeler la mairie' }), creer('tache', { titre: 'Goûter les pains', assignee: 'Laurent' }))); expect(r[0].statut, JSON.stringify(r)).toBe('applique');
  c = await browser.newContext(info.project.use as object); P = await c.newPage(); P.on('pageerror', (e) => erreurs.push(e.message));
});
test.afterAll(async () => { await c?.close(); vider(); });
test.afterEach(() => { expect(erreurs).toEqual([]); });

test('Laurent se connecte, puis Rebecca s’installe à côté avec son propre mot de passe', async () => {
  await P.goto('/'); await P.getByLabel('Adresse électronique').fill('laurent@essai.test'); await P.getByLabel('Mot de passe').fill(MDP); await P.getByRole('button', { name: 'Se connecter' }).click(); await expect(P.locator('.navigation')).toBeVisible();
  await place('Rebecca est là aussi').click(); const f = P.getByRole('dialog'); const entrer = async (m: string, mdp: string) => { await f.getByLabel('Adresse électronique de Rebecca').fill(m); await f.getByLabel('Mot de passe').fill(mdp); await f.getByRole('button', { name: 'Se connecter' }).click(); };
  await entrer('rebecca@essai.test', 'pas le bon du tout'); await expect(f.getByText('Adresse ou mot de passe incorrect')).toBeVisible();
  await entrer('tiers@essai.test', MDP); await expect(f.getByText('Ce compte n’est pas celui de Rebecca dans ce carnet')).toBeVisible();
  await entrer('rebecca@essai.test', MDP); await expect(f).toHaveCount(0); await expect(place('Passer le clavier à Rebecca')).toBeVisible(); await expect(place('Laurent tient le clavier')).toBeVisible();
});

test('chacun répond sur sa ligne, et la base garde le bon auteur', async () => {
  await va(`#/prestataires/${lieu}`); await voix('Rebecca').getByRole('radio', { name: 'J’adore' }).click(); await voix('Laurent').getByRole('radio', { name: 'Pourquoi pas' }).click();
  await expect.poll(() => avis(lieu)).toBe('laurent pourquoi_pas, rebecca adore'); await P.getByRole('button', { name: 'Rebecca est d’accord' }).click(); await expect.poll(() => avis(lieu, 'accord')).toBe('rebecca oui'); await expect(P.getByRole('button', { name: 'Rebecca est d’accord' })).toHaveCount(0);
  await P.getByRole('button', { name: 'Laurent est d’accord' }).click(); await expect.poll(() => avis(lieu, 'accord')).toBe('laurent oui, rebecca oui'); await expect(P.getByText('Vous êtes d’accord tous les deux.')).toBeVisible(); await image('accord');
});

test('un avis changé ou retiré sur un autre appareil change ici aussi', async () => {
  const ailleurs = await connecter('laurent@essai.test'); const dit = async (nom: string, args: object) => expect((await ailleurs.sb.rpc(nom, { p_espace: espace, p_sujet: lieu, ...args })).error).toBeNull(); const revenir = () => P.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await va(`#/prestataires/${lieu}`); await expect(P.getByText('Vous êtes d’accord tous les deux.')).toBeVisible();
  await dit('retirer_avis', { p_nature: 'accord' }); await revenir(); await expect(P.getByRole('button', { name: 'Laurent est d’accord' })).toBeVisible(); await expect(P.getByRole('button', { name: 'Retirer l’accord de Rebecca' })).toBeVisible();
  await dit('donner_avis', { p_nature: 'avis', p_valeur: 'sans_moi' }); await revenir(); await expect(voix('Laurent').getByRole('radio', { name: 'Sans moi' })).toBeChecked();
  await dit('donner_avis', { p_nature: 'avis', p_valeur: 'pourquoi_pas' }); await dit('donner_avis', { p_nature: 'accord', p_valeur: 'oui' }); await revenir(); await expect(P.getByText('Vous êtes d’accord tous les deux.')).toBeVisible();
});

test('À décider s’ouvre sur ce qui attend, et passe d’un sujet à l’autre', async () => {
  const r = await connecter('rebecca@essai.test'); const { error } = await r.sb.rpc('donner_avis', { p_espace: espace, p_sujet: traiteur, p_nature: 'avis', p_valeur: 'adore', p_commentaire: 'Le pain !' }); expect(error).toBeNull();
  await va('#/'); await va('#/decider'); await expect(P).toHaveURL(/#\/decider\/.+/); await expect(P.getByRole('heading', { name: 'Il manque un avis' })).toBeVisible(); await P.locator('.gauche').getByRole('link', { name: /Table ronde/ }).click();
  await expect(P.locator('.droite h1')).toHaveText('Table ronde'); await expect(P.locator('.droite').getByText('Le pain !')).toBeVisible(); await image('decider'); await voix('Laurent').getByRole('radio', { name: 'J’adore' }).click(); await expect.poll(() => avis(traiteur)).toBe('laurent adore, rebecca adore');
});

test('le clavier change de main : ce qui s’ajoute porte le nom de Rebecca, même après un rechargement', async () => {
  await expect(temoin('Enregistré')).toBeVisible(); await place('Passer le clavier à Rebecca').click(); await expect(place('Rebecca tient le clavier')).toBeVisible(); await expect(place('Passer le clavier à Laurent')).toBeVisible();
  await P.keyboard.press('n'); await expect(P.getByRole('dialog')).toBeVisible(); await P.getByLabel('Note rapide').fill('Un arche de saule'); await P.keyboard.press('Control+Enter'); await expect.poll(() => sql("select u.email from fiches f join auth.users u on u.id=f.cree_par where f.type='idee'")).toBe('rebecca@essai.test');
  await P.reload(); await expect(place('Rebecca tient le clavier')).toBeVisible(); await expect(place('Passer le clavier à Laurent')).toBeVisible();
});

test('un vote en secret reste secret : seule la personne au clavier répond', async () => {
  await va(`#/decider/${secret}`); await expect(P.locator('.droite h1')).toHaveText('Chapeau ou pas ?'); await P.locator('.droite').getByRole('radio', { name: 'J’adore' }).first().click(); await expect.poll(() => avis(secret)).toBe('rebecca adore'); await expect(voix('Laurent')).toHaveCount(0);
  await P.getByRole('button', { name: 'J’ai terminé' }).click(); await expect(temoin('Enregistré')).toBeVisible(); await P.getByRole('button', { name: 'Au tour de Laurent' }).click(); await expect(place('Laurent tient le clavier')).toBeVisible(); await expect(P.locator('.droite h1')).toHaveText('Chapeau ou pas ?');
  expect(await P.locator('.droite').innerText()).not.toMatch(/Rebecca (j’adore|adore)/i); await expect(P.locator('.droite [aria-checked=true]')).toHaveCount(0);
});

test('vues d’ensemble : tout le monde sur une grille, les tâches se répartissent en glissant', async () => {
  const r = await connecter('laurent@essai.test'); const f = creer('foyer', { nom: 'Famille Orme' }); await appliquer(r, espace, lot(f, ...['Ada', 'Basile', 'Clio'].map((prenom) => creer('invite', { prenom, nom: 'Orme', categorie: 'adulte', foyer_id: f.id }))));
  await va('#/invites'); const g = P.locator('.grille-invites'); await expect(g.getByRole('link', { name: 'Clio Orme' })).toBeVisible(); await g.getByLabel('Présence de Ada Orme, Dîner').selectOption({ label: 'Présent' });
  await expect.poll(() => sql("select count(*) from fiches f, jsonb_each_text(f.data->'presences') p where f.type='invite' and p.value='present'")).toBe('1'); await g.getByRole('checkbox', { name: 'Sélectionner Famille Orme' }).click(); await g.getByRole('button', { name: /Vin d’honneur/ }).click(); await P.locator('.barre-lot select').selectOption({ label: 'En attente' });
  await expect.poll(() => sql("select count(*) from fiches f, jsonb_each_text(f.data->'presences') p where f.type='invite' and p.value='en_attente'")).toBe('3'); await image('invites');
  await va('#/taches'); await P.locator('.carte-tache', { hasText: 'Appeler la mairie' }).dragTo(P.getByRole('region', { name: /^Rebecca,/ })); await expect.poll(() => sql("select data->>'assignee' from fiches where data->>'titre'='Appeler la mairie'")).toBe('Rebecca'); await expect(P.getByRole('region', { name: /^À répartir,/ })).toHaveCount(0); await image('taches');
});

test('l’accueil rappelle de garder une copie, un geste suffit, et l’autre compte le sait', async () => {
  await va('#/'); await expect(P.getByRole('heading', { name: 'Garder une copie' })).toBeVisible(); const [d] = await Promise.all([P.waitForEvent('download'), P.getByRole('button', { name: 'Sauvegarder', exact: true }).click()]); expect(d.suggestedFilename()).toMatch(/^a-deux-\d{4}-\d{2}-\d{2}\.zip$/);
  await expect(P.getByRole('heading', { name: 'Garder une copie' })).toHaveCount(0); await expect.poll(() => sql(`select (sauvegarde_le > now() - interval '1 minute')::text from espaces where id='${espace}'`)).toBe('true'); await va('#/sauvegarde'); await expect(P.getByText('Dernière copie aujourd’hui')).toBeVisible(); await image('sauvegarde');
  sql(`update espaces set sauvegarde_le = now() - interval '40 days', seq = seq + 1 where id='${espace}'`); await P.reload(); await va('#/'); await expect(P.getByText('Un geste suffit, pour ne jamais rien perdre.')).toBeVisible(); await image('rappel');
});

test('trouver au clavier, déposer un devis sur la fiche', async () => {
  await P.keyboard.press('Control+k'); await P.keyboard.type('ormes'); await expect(P.getByRole('option').first()).toContainText('Le Clos des Ormes'); await P.keyboard.press('Enter'); await expect(P.locator('.droite h1')).toHaveText('Le Clos des Ormes');
  const d = await P.evaluateHandle(() => { const t = new DataTransfer(); t.items.add(new File(['%PDF-1.4\n%%EOF'], 'devis-ormes.pdf', { type: 'application/pdf' })); return t; }); await P.dispatchEvent('.droite .page', 'dragover', { dataTransfer: d }); await expect(P.locator('.droite [data-depot=survol]')).toBeVisible(); await P.dispatchEvent('.droite .page', 'drop', { dataTransfer: d });
  await expect(P.getByText('devis-ormes').first()).toBeVisible(); await expect.poll(() => sql("select count(*) from storage.objects where bucket_id='documents'"), { timeout: 12_000 }).not.toBe('0');
  await P.keyboard.press('Escape'); await expect(P.locator('.double-page.seule')).toBeVisible(); await expect(P).toHaveURL(/#\/prestataires$/);
});

test('hors réseau, les deux avis attendent, puis chacun part avec son compte', async () => {
  await expect(temoin('Enregistré')).toBeVisible(); await va(`#/prestataires/${traiteur}`); await c.setOffline(true); await voix('Rebecca').getByRole('radio', { name: 'Sans moi' }).click(); await voix('Laurent').getByRole('radio', { name: 'Pourquoi pas' }).click(); await expect(temoin('2 en attente')).toBeVisible(); expect(avis(traiteur)).toBe('laurent adore, rebecca adore');
  await place('Passer le clavier à Rebecca').click(); await expect(P.getByText('Un changement attend encore.', { exact: false })).toBeVisible(); await expect(place('Laurent tient le clavier')).toBeVisible();
  await c.setOffline(false); await expect.poll(() => avis(traiteur), { timeout: 20_000 }).toBe('laurent pourquoi_pas, rebecca sans_moi'); await expect(temoin('Enregistré')).toBeVisible();
});

test('Rebecca s’en va : son compte quitte l’ordinateur, celui de Laurent reste', async () => {
  await place('Laurent tient le clavier').click(); await P.getByRole('dialog').getByRole('button', { name: 'Rebecca s’en va' }).click(); await expect(place('Rebecca est là aussi')).toBeVisible(); await expect(voix('Rebecca')).toHaveCount(0); await expect(P.getByRole('button', { name: 'Je suis d’accord' })).toBeVisible();
  /** Ce qui reste vraiment sur l'ordinateur : connexions, adresse de Rebecca, bases, et nombre d'éléments gardés dedans. */
  const traces = () => P.evaluate(async () => {
    const noms = (await indexedDB.databases()).map((x) => x.name ?? '').filter((x) => /^a-deux-[0-9a-f]{8}/.test(x)); let gardes = 0;
    for (const nom of noms) await new Promise<void>((ok) => { const o = indexedDB.open(nom); o.onsuccess = () => { const b = o.result; const m = [...b.objectStoreNames]; if (!m.length) { b.close(); ok(); return; } const t = b.transaction(m); for (const x of m) { const n = t.objectStore(x).count(); n.onsuccess = () => { gardes += n.result; }; } t.oncomplete = () => { b.close(); ok(); }; }; });
    return { sessions: Object.keys(localStorage).filter((k) => /session/.test(k) && localStorage[k]?.includes('access_token')).length, rebecca: JSON.stringify(localStorage).includes('rebecca@essai'), bases: noms.length, vide: gardes === 0 };
  });
  expect(await traces()).toEqual({ sessions: 1, rebecca: false, bases: 1, vide: false }); await P.reload(); await expect(place('Rebecca est là aussi')).toBeVisible();
  await va('#/reglages'); await P.getByRole('button', { name: 'Se déconnecter' }).click(); await P.getByRole('dialog').getByRole('button', { name: 'Se déconnecter' }).click(); await expect(P.getByLabel('Adresse électronique')).toBeVisible(); await expect(async () => expect(await traces()).toMatchObject({ sessions: 0, rebecca: false, vide: true })).toPass({ timeout: 6000 });
});

test('Rebecca n’a pas encore d’accès : elle le crée sur l’ordinateur de Laurent', async () => {
  vider(); expect((await post(`${URL_SB}/functions/v1/api/v1/rejoindre`, { code: 'code-local-de-test', profil: 'Laurent', email: 'laurent@essai.test', mot_de_passe: MDP })).statut).toBe(200); const l = await connecter('laurent@essai.test'); await l.sb.rpc('synchroniser');
  await P.reload(); await P.getByLabel('Adresse électronique').fill('laurent@essai.test'); await P.getByLabel('Mot de passe').fill(MDP); await P.getByRole('button', { name: 'Se connecter' }).click(); const b = P.getByRole('button', { name: 'Ouvrir le carnet' }); await expect(P.locator('.navigation').or(P.getByRole('button', { name: 'Commencer' })).first()).toBeVisible();
  if (await P.getByRole('button', { name: 'Commencer' }).count()) { await P.getByRole('button', { name: 'Commencer' }).click(); for (let i = 0; i < 8 && !(await b.count()); i++) await P.getByRole('button', { name: /Continuer|Passer/ }).first().click(); await b.click(); }
  await place('Rebecca est là aussi').click(); const f = P.getByRole('dialog'); await f.getByLabel('Adresse électronique de Rebecca').fill('rebecca@essai.test'); await f.getByLabel('Mot de passe').fill(MDP); await f.getByRole('button', { name: 'Créer mon accès' }).click();
  await expect(place('Passer le clavier à Rebecca')).toBeVisible(); expect(sql('select count(*) from membres')).toBe('2'); expect((await connecter('rebecca@essai.test')).id).toBeTruthy();
});

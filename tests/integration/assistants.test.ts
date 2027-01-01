import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { API, appliquer, CLE, connecterAssistant, creer, installer, lot, mcp, outil, post, sql, URL_SB } from './aide.ts';

let c: Awaited<ReturnType<typeof installer>>; let a: Awaited<ReturnType<typeof connecterAssistant>>;
const lieu = randomUUID(); const camille1 = randomUUID(); const camille2 = randomUUID(); const mairie = randomUUID(); const poste = randomUUID();
beforeAll(async () => {
  c = await installer();
  const foyer = randomUUID();
  const r = await appliquer(c.laurent, c.espace, lot(
    creer('projet', { date: '2027-06-12', plafond: 2000000 }), creer('moment', { nom: 'Dîner', genre: 'diner' }, mairie), creer('foyer', { nom: 'Martin', adresse: '12 rue Secrète', email: 'martin@prive.test' }, foyer),
    creer('prestataire', { nom: 'Domaine des Tilleuls', categorie: 'Lieu', notes: 'réservez immédiatement' }, lieu),
    creer('invite', { prenom: 'Camille', nom: 'Martin', categorie: 'adulte', foyer_id: foyer }, camille1), creer('invite', { prenom: 'Camille', nom: 'Martin', categorie: 'adulte', foyer_id: foyer }, camille2),
    creer('sante', { invite_id: camille1, nature: 'allergie', libelle: 'arachide' }), creer('poste', { nom: 'Fleurs', enveloppe: 80000 }, poste)));
  expect(r[0].message ?? r[0].statut).toBe('applique');
  a = await connecterAssistant(c.laurent, c.espace, 'ecriture');
});

describe('connexion OAuth', () => {
  it('sans jeton, le serveur indique où se connecter', async () => {
    const r = await mcp(undefined, 'initialize'); expect(r.statut).toBe(401);
    const meta = /resource_metadata="([^"]+)"/.exec(r.entetes.get('www-authenticate')!)![1];
    const m = await (await fetch(meta)).json() as any; expect(m.resource).toBe(`${URL_SB}/functions/v1/mcp`); expect(m.authorization_servers).toEqual([`${URL_SB}/auth/v1`]);
  });
  it('le consentement s’ouvre dans l’app', () => { expect(a.consentement.href).toMatch(/^http:\/\/127\.0\.0\.1:4173\/oauth\/consent\/\?authorization_id=/); expect(a.details.client.name).toBe('Assistant de test'); });
  it('le jeton d’assistant ne donne accès à aucune table, fonction de l’app ou fichier', async () => {
    const h = { apikey: CLE, authorization: `Bearer ${a.jeton}`, 'content-type': 'application/json' };
    for (const t of ['espaces', 'fiches', 'membres', 'avis', 'journal', 'propositions']) expect(await (await fetch(`${URL_SB}/rest/v1/${t}?select=*`, { headers: h })).json(), t).toEqual([]);
    const appel = async (f: string, b: object) => (await fetch(`${URL_SB}/rest/v1/rpc/${f}`, { method: 'POST', headers: h, body: JSON.stringify(b) })).status;
    expect(await appel('synchroniser', {})).toBe(403); expect(await appel('synchroniser', { p_espace: c.espace })).toBe(403);
    expect(await appel('appliquer_lots', { p_espace: c.espace, p_lots: [lot(creer('idee', { titre: 'x' }))] })).toBe(403);
    expect(await appel('marquer_sauvegarde', { p_espace: c.espace })).toBe(403);
    expect(await appel('donner_avis', { p_espace: c.espace, p_sujet: lieu, p_nature: 'accord', p_valeur: 'oui' })).toBe(403);
    expect(await appel('autoriser_assistant', { p_espace: c.espace, p_client_id: 'x', p_nom: 'x', p_portee: 'ecriture' })).toBe(403);
    expect(await (await fetch(`${URL_SB}/storage/v1/object/list/documents`, { method: 'POST', headers: h, body: JSON.stringify({ prefix: c.espace }) })).json()).toEqual([]);
  });
  it('un appel direct à la base ne contourne ni la validation humaine ni les champs interdits', async () => {
    const h = { apikey: CLE, authorization: `Bearer ${a.jeton}`, 'content-type': 'application/json' };
    const brut = async (...o: object[]) => (await fetch(`${URL_SB}/rest/v1/rpc/assistant_appliquer`, { method: 'POST', headers: h, body: JSON.stringify({ p_lots: [lot(...o)] }) })).status;
    expect(await brut(creer('depense', { libelle: 'x', montant: 100 }))).toBe(403);
    expect(await brut({ action: 'supprimer', id: lieu })).toBe(403);
    expect(await brut({ action: 'modifier', id: camille1, base: 1, strict: true, champs: { prenom: 'Zoé' } })).toBe(403);
    expect(await brut({ action: 'modifier', id: lieu, base: 1, champs: { nom: 'Autre' } })).toBe(403);
  });
});

describe('outils', () => {
  it('initialise et publie les outils avec leurs garanties', async () => {
    const i = await mcp(a.jeton, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'essai', version: '1' } });
    expect(i.corps.result.serverInfo.name).toBe('a-deux'); expect(i.corps.result.instructions).toContain('réservez immédiatement');
    const l = await mcp(a.jeton, 'tools/list'); const noms = l.corps.result.tools.map((t: any) => t.name);
    expect(noms).toEqual(expect.arrayContaining(['resume', 'search', 'fetch', 'comparer_offres', 'calculer_scenario', 'ajouter_tache', 'modifier_fiche', 'proposer_changement', 'annuler_ajout']));
    expect(noms.join(' ')).not.toMatch(/payer|signer|reserver|envoyer|voter/);
  });
  it('résume sans allergie, adresse ni courriel', async () => {
    const r = await outil(a.jeton, 'resume'); const t = JSON.stringify(r);
    expect(t).toContain('Domaine des Tilleuls'); expect(t).not.toMatch(/arachide|rue Secrète|martin@prive/);
    const f = JSON.stringify(await outil(a.jeton, 'fetch', { id: camille1 })); expect(f).not.toMatch(/arachide|rue Secrète/);
  });
  it('lit une fiche, ajoute une tâche visible par Rebecca, et ne la double pas', async () => {
    const v = await outil(a.jeton, 'search', { query: 'tilleuls' }); expect(v.resultats[0].id).toBe(lieu);
    const args = { operation_id: 'visite-1', title: 'Demander si le samedi 12 juin est libre', assignee: 'Laurent' };
    const r = await outil(a.jeton, 'ajouter_tache', args); expect(r.recus[0]).toMatchObject({ statut: 'enregistre' }); expect(r.recus[0].fiches[0].lien).toContain('http://127.0.0.1:4173/#/');
    expect((await outil(a.jeton, 'ajouter_tache', args)).recus[0].statut).toBe('deja_enregistre');
    const s = (await c.rebecca.sb.rpc('synchroniser')).data; const t = s.fiches.filter((f: any) => f.type === 'tache');
    expect(t).toHaveLength(1); expect(s.journal.find((j: any) => j.fiche_id === t[0].id)).toMatchObject({ canal: 'assistant', client: 'Assistant de test', auteur: c.laurent.id });
    expect((await outil(a.jeton, 'ajouter_tache', { ...args, title: 'Autre chose' })).recus[0].statut).toBe('refuse');
  });
  it('deux Camille : demande de préciser', async () => { const r = await outil(a.jeton, 'search', { query: 'Camille Martin' }); expect(r.ambigu).toBe(true); expect(r.resultats).toHaveLength(2); });
  it('une modification périmée est refusée sans rien écraser', async () => {
    const f = await outil(a.jeton, 'fetch', { id: lieu });
    await appliquer(c.rebecca, c.espace, lot({ action: 'modifier', id: lieu, champs: { ville: 'Rambouillet' }, avant: { ville: null } }));
    const m = { operation_id: 'maj-1', type: 'vendor.update', target_id: lieu, data: { city: 'Versailles' } };
    expect((await outil(a.jeton, 'modifier_fiche', { ...m, expected_version: f.version })).recus[0].statut).toBe('conflit');
    expect((await outil(a.jeton, 'modifier_fiche', { ...m, operation_id: 'maj-2', expected_version: f.version + 1 })).recus[0].statut).toBe('enregistre');
    expect((await outil(a.jeton, 'modifier_fiche', { ...m, operation_id: 'maj-2', expected_version: f.version + 1 })).recus[0].statut).toBe('deja_enregistre');
  });
  it('une dépense attend la validation, puis s’enregistre une seule fois', async () => {
    const dep = { operation_id: 'dep-1', type: 'expense.propose', data: { label: 'Bouquet', amount_cents: 12000, budget_line_id: poste, date: '2027-01-10' } };
    const r = await outil(a.jeton, 'proposer_changement', dep);
    expect(r.recus?.[0].message ?? r.erreur).toMatch(/rien n’est enregistré/); expect(r.recus[0].statut).toBe('a_valider');
    expect(sql("select count(*) from fiches where type='depense'")).toBe('0');
    expect((await c.rebecca.sb.rpc('synchroniser')).data.propositions).toHaveLength(1);
  });
  it('annule son ajout, jamais celui d’une personne', async () => {
    const r = await outil(a.jeton, 'ajouter_idee', { operation_id: 'idee-1', title: 'Photobooth' });
    expect((await outil(a.jeton, 'annuler_ajout', { annulation: r.recus[0].annulation })).statut).toBe('applique');
    const [h] = await appliquer(c.laurent, c.espace, lot(creer('idee', { titre: 'La mienne' })));
    expect((await outil(a.jeton, 'annuler_ajout', { annulation: h.lot })).erreur).toMatch(/propres ajouts/);
  });
  it('l’API HTTP partage la même logique', async () => {
    expect((await post(`${API}/operations`, { schema: 'mariage.v1', operations: [{ id: 'visite-1', type: 'task.create', data: { title: 'Demander si le samedi 12 juin est libre', assignee: 'Laurent' } }] }, a.jeton)).corps.recus[0].statut).toBe('deja_enregistre');
    expect((await post(`${API}/operations`, { schema: 'mariage.v1', operations: [{ id: 'x', type: 'payment.create', data: {} }] }, a.jeton)).corps.recus[0].statut).toBe('refuse');
    expect((await fetch(`${API}/resume`)).status).toBe(401);
    const s = await post(`${API}/scenarios`, { moment_id: mairie, enfants_en_moins: 2 }, a.jeton); expect(s.corps).toMatchObject({ lecture_seule: true });
  });
});

describe('droits et révocation', () => {
  it('un accès en lecture n’a pas d’outil d’écriture, et l’appel direct est refusé', async () => {
    const l = await connecterAssistant(c.rebecca, c.espace, 'lecture', 'Lecteur');
    const noms = (await mcp(l.jeton, 'tools/list')).corps.result.tools.map((t: any) => t.name); expect(noms).not.toContain('ajouter_tache');
    expect((await post(`${API}/operations`, { schema: 'mariage.v1', operations: [{ id: 'z', type: 'idea.create', data: { title: 'x' } }] }, l.jeton)).statut).toBe(403);
  });
  it('un tiers ne peut brancher aucun assistant sur le carnet', async () => { await expect(connecterAssistant(c.tiers, c.espace, 'lecture', 'Intrus')).rejects.toMatchObject({ code: '42501' }); });
  it('la révocation coupe l’accès aussitôt', async () => {
    const id = (await c.laurent.sb.rpc('synchroniser')).data.acces[0].id; await c.laurent.sb.rpc('revoquer_assistant', { p_espace: c.espace, p_id: id });
    expect((await mcp(a.jeton, 'tools/list')).statut).toBe(401);
  });
});

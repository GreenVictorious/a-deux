import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { API, appliquer, connecter, creer, installer, lot, MDP, post, sql } from './aide.ts';

let c: Awaited<ReturnType<typeof installer>>;
beforeAll(async () => { c = await installer(); });
const sync = async (q: typeof c.laurent, depuis = 0) => (await q.sb.rpc('synchroniser', { p_espace: c.espace, p_depuis: depuis })).data;

describe('deux comptes, un espace', () => {
  it('le code d’installation ne sert qu’une fois, et une invitation aussi', async () => {
    const r = await post(`${API}/rejoindre`, { code: 'code-local-de-test', profil: 'Laurent', email: 'autre@essai.test', mot_de_passe: MDP });
    expect(r.statut).toBe(403);
    expect((await sync(c.laurent)).membres.map((m: any) => m.profil).sort()).toEqual(['Laurent', 'Rebecca']);
  });
  it('un nouveau mot de passe, par lien de secours, déconnecte les anciens téléphones', async () => {
    const perdu = await connecter('rebecca@essai.test'); const relais = (await perdu.sb.auth.getSession()).data.session!.refresh_token;
    const code = (await c.laurent.sb.rpc('creer_invitation', { p_espace: c.espace, p_profil: 'Rebecca' })).data as string; expect((await post(`${API}/rejoindre`, { code, mot_de_passe: MDP + ' neuf' })).statut).toBe(200);
    const r = await perdu.sb.auth.refreshSession({ refresh_token: relais }); expect(r.error).toBeTruthy(); // Le jeton déjà délivré vit encore une heure au plus : le guide le dit.
    const code2 = (await c.laurent.sb.rpc('creer_invitation', { p_espace: c.espace, p_profil: 'Rebecca' })).data as string; await post(`${API}/rejoindre`, { code: code2, mot_de_passe: MDP }); Object.assign(c.rebecca, await connecter('rebecca@essai.test'));
  });
  it('un lien de secours rend l’accès à l’autre sans créer de compte', async () => {
    const code = (await c.laurent.sb.rpc('creer_invitation', { p_espace: c.espace, p_profil: 'Rebecca' })).data;
    const r = await post(`${API}/rejoindre`, { code, mot_de_passe: 'un tout nouveau secret' });
    expect(r.corps).toMatchObject({ profil: 'Rebecca', email: 'rebecca@essai.test', retour: true });
    c.rebecca = await connecter('rebecca@essai.test', 'un tout nouveau secret');
    expect((await post(`${API}/rejoindre`, { code, mot_de_passe: 'encore un autre secret' })).statut).toBe(403);
  });
  it('au plafond gratuit, un nouveau fichier est refusé par la base, puis accepté une fois la place libérée', async () => {
    const f = new Blob(['essai'], { type: 'text/plain' }); const ch = () => `${c.espace}/${randomUUID()}.txt`; const un = ch(); expect((await c.laurent.sb.storage.from('documents').upload(un, f)).error).toBeNull();
    const avant = Number((await c.rebecca.sb.rpc('place_utilisee')).data); expect(avant).toBeGreaterThanOrEqual(5);
    sql(`insert into storage.objects (bucket_id, name, metadata) values ('documents', 'essai/plein', '{"size": 900000000}')`);
    try { const r = await c.laurent.sb.storage.from('documents').upload(ch(), f); expect(r.error).toBeTruthy(); expect(String((r.error as any).statusCode)).toBe('403'); expect((await c.rebecca.sb.storage.from('documents').download(un)).data).toBeTruthy(); }
    finally { sql(`set storage.allow_delete_query = 'true'; delete from storage.objects where name = 'essai/plein'`); }
    expect((await c.laurent.sb.storage.from('documents').upload(ch(), f)).error).toBeNull(); expect((await c.rebecca.sb.storage.from('documents').remove([un])).error).toBeNull(); expect((await c.laurent.sb.storage.from('documents').download(un)).error).toBeTruthy();
  });
  it('l’inscription publique est fermée', async () => { expect((await c.tiers.sb.auth.signUp({ email: 'x@essai.test', password: MDP })).error).toBeTruthy(); });

  it('une fiche créée par l’un apparaît chez l’autre, avec son auteur', async () => {
    const id = randomUUID();
    const [r] = await appliquer(c.laurent, c.espace, lot(creer('prestataire', { nom: 'Domaine des Tilleuls', categorie: 'Lieu' }, id)));
    expect(r.statut).toBe('applique');
    const vu = (await sync(c.rebecca)).fiches.find((f: any) => f.id === id);
    expect(vu).toMatchObject({ version: 1, cree_par: c.laurent.id, data: { nom: 'Domaine des Tilleuls' } });
  });
  it('le temps réel prévient l’autre session', async () => {
    let avant = Infinity;
    const recu = new Promise<number>((ok, ko) => {
      const minuteur = setTimeout(() => ko(new Error('rien reçu')), 20000);
      c.rebecca.sb.realtime.setAuth(c.rebecca.jeton);
      c.rebecca.sb.channel('espace').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'espaces' }, (p) => { if ((p.new as any).seq > avant) { clearTimeout(minuteur); ok((p.new as any).seq); } })
        .on('system' as any, {} as any, async (m: any) => { if (m.extension === 'postgres_changes' && m.status === 'ok') { avant = Number(sql('select seq from espaces')); await appliquer(c.laurent, c.espace, lot(creer('idee', { titre: 'Une idée' }))); } }).subscribe();
    });
    expect(await recu).toBeGreaterThan(0); await c.rebecca.sb.removeAllChannels();
  });
});

describe('écriture', () => {
  it('le même lot envoyé deux fois ne crée rien en double', async () => {
    const l = lot(creer('tache', { titre: 'Appeler la mairie' }));
    const [a] = await appliquer(c.laurent, c.espace, l); const [b] = await appliquer(c.laurent, c.espace, l);
    expect([a.statut, b.statut]).toEqual(['applique', 'deja_applique']);
  });
  it('un lot est tout ou rien', async () => {
    const id = randomUUID();
    const [r] = await appliquer(c.laurent, c.espace, lot(creer('tache', { titre: 'Bonne' }, id), creer('tache', { titre: '' })));
    expect(r.statut).toBe('refuse'); expect(sql(`select count(*) from fiches where id='${id}'`)).toBe('0');
  });
  it('champs différents : fusion ; même champ : conflit sans écrasement', async () => {
    const id = randomUUID(); await appliquer(c.laurent, c.espace, lot(creer('tache', { titre: 'Visiter', notes: 'a' }, id)));
    const m = (champs: object, avant: object) => lot({ action: 'modifier', id, champs, avant });
    expect((await appliquer(c.laurent, c.espace, m({ titre: 'Visiter samedi' }, { titre: 'Visiter' })))[0].statut).toBe('applique');
    expect((await appliquer(c.rebecca, c.espace, m({ notes: 'b' }, { notes: 'a' })))[0].statut).toBe('applique');
    const [k] = await appliquer(c.rebecca, c.espace, m({ titre: 'Visiter dimanche' }, { titre: 'Visiter' }));
    expect(k.statut).toBe('conflit'); expect(k.conflits[0]).toMatchObject({ champ: 'titre', actuel: 'Visiter samedi', propose: 'Visiter dimanche' });
    expect(JSON.parse(sql(`select data from fiches where id='${id}'`))).toMatchObject({ titre: 'Visiter samedi', notes: 'b' });
  });
  it('annuler refuse d’effacer un changement plus récent', async () => {
    const id = randomUUID(); await appliquer(c.laurent, c.espace, lot(creer('tache', { titre: 'Un' }, id)));
    const [a] = await appliquer(c.laurent, c.espace, lot({ action: 'modifier', id, champs: { titre: 'Deux' }, avant: { titre: 'Un' } }));
    const annuler = async (l: string) => (await c.laurent.sb.rpc('annuler_lot', { p_espace: c.espace, p_lot: l })).data;
    const r = await annuler(a.lot); expect(r.statut).toBe('applique'); expect(r.fiches[0].data.titre).toBe('Un');
    const [b] = await appliquer(c.laurent, c.espace, lot({ action: 'modifier', id, champs: { titre: 'Trois' }, avant: { titre: 'Un' } }));
    await appliquer(c.rebecca, c.espace, lot({ action: 'modifier', id, champs: { titre: 'Quatre' }, avant: { titre: 'Trois' } }));
    expect((await annuler(b.lot)).statut).toBe('conflit');
  });
});

describe('avis', () => {
  it('un vote caché reste invisible jusqu’à la révélation des deux', async () => {
    const id = randomUUID(); await appliquer(c.laurent, c.espace, lot(creer('planche', { nom: 'Lin et pivoines' }, id)));
    await c.laurent.sb.rpc('donner_avis', { p_espace: c.espace, p_sujet: id, p_nature: 'avis', p_valeur: 'adore', p_commentaire: 'secret', p_groupe: 'g1' });
    let v = await sync(c.rebecca);
    expect(JSON.stringify(v)).not.toContain('secret'); expect(v.votes_caches).toHaveLength(1); expect(v.votes_caches[0]).not.toHaveProperty('valeur');
    expect((await c.rebecca.sb.from('avis').select('*').eq('sujet_id', id)).data).toEqual([]);
    expect((await c.laurent.sb.rpc('devoiler', { p_espace: c.espace, p_groupe: 'g1' })).data).toBe(false);
    expect((await c.rebecca.sb.rpc('devoiler', { p_espace: c.espace, p_groupe: 'g1' })).data).toBe(true);
    v = await sync(c.rebecca); expect(v.avis.find((a: any) => a.sujet_id === id)).toMatchObject({ valeur: 'adore', auteur: c.laurent.id });
  });
});

describe('un tiers connecté mais sans droit', () => {
  it('ne lit rien, n’écrit rien, n’invite personne', async () => {
    const t = c.tiers.sb;
    for (const table of ['espaces', 'membres', 'fiches', 'avis', 'journal', 'propositions', 'devoilements']) expect((await t.from(table).select('*')).data, table).toEqual([]);
    for (const table of ['operations', 'invitations', 'acces_assistants', 'recherches']) expect((await t.from(table).select('*')).error, table).toBeTruthy();
    expect((await t.rpc('synchroniser')).data).toEqual({ espace: null });
    for (const [nom, args] of [['synchroniser', { p_espace: c.espace }], ['appliquer_lots', { p_espace: c.espace, p_lots: [lot(creer('idee', { titre: 'x' }))] }], ['creer_invitation', { p_espace: c.espace, p_profil: 'Laurent' }], ['autoriser_assistant', { p_espace: c.espace, p_client_id: 'x', p_nom: 'x', p_portee: 'ecriture' }], ['compter_recherche', { p_espace: c.espace, p_plafond: 10 }]] as const)
      expect((await t.rpc(nom, args)).error?.code, nom).toBe('42501');
    for (const nom of ['executer_lots', 'initialiser_espace', 'lire_invitation', 'consommer_invitation', 'appliquer_operation']) expect((await t.rpc(nom, {})).error, nom).toBeTruthy();
  });
  it('même un membre ne modifie pas une table directement', async () => {
    expect((await c.laurent.sb.from('fiches').insert({ id: randomUUID(), espace_id: c.espace, type: 'idee', data: {}, seq: 1 })).error).toBeTruthy();
    expect((await c.laurent.sb.from('avis').update({ valeur: 'oui' }).neq('id', randomUUID())).error).toBeTruthy();
  });
  it('la date de copie est commune aux deux, et fermée aux autres', async () => {
    expect((await sync(c.rebecca)).espace.sauvegarde_le).toBeNull(); const avant = (await sync(c.rebecca)).espace.seq; expect((await c.laurent.sb.rpc('marquer_sauvegarde', { p_espace: c.espace })).error).toBeNull();
    const e = (await sync(c.rebecca)).espace; expect(Date.now() - Date.parse(e.sauvegarde_le)).toBeLessThan(60_000); expect(e.seq).toBe(avant + 1);
    expect((await c.tiers.sb.rpc('marquer_sauvegarde', { p_espace: c.espace })).error?.code).toBe('42501');
  });
  it('les fichiers ne s’ouvrent qu’aux deux membres', async () => {
    const chemin = `${c.espace}/${randomUUID()}.txt`; const f = new Blob(['contrat'], { type: 'text/plain' });
    expect((await c.laurent.sb.storage.from('documents').upload(chemin, f)).error).toBeNull();
    expect(await (await c.rebecca.sb.storage.from('documents').download(chemin)).data!.text()).toBe('contrat');
    expect((await c.tiers.sb.storage.from('documents').download(chemin)).error).toBeTruthy();
    expect((await c.tiers.sb.storage.from('documents').upload(`${c.espace}/x.txt`, f)).error).toBeTruthy();
    expect((await c.tiers.sb.storage.from('documents').list(c.espace)).data).toEqual([]);
    expect((await fetch(`http://127.0.0.1:54321/storage/v1/object/public/documents/${chemin}`)).ok).toBe(false);
  });
  it('refuse un second projet : l’ouverture simultanée des deux téléphones ne dédouble pas le carnet', async () => {
    const [un] = await appliquer(c.laurent, c.espace, lot(creer('projet', { periode: 'Printemps' }))); const [deux] = await appliquer(c.rebecca, c.espace, lot(creer('projet', { periode: 'Automne' })));
    expect([un.statut, deux.statut].filter((x) => x === 'applique').length).toBeLessThanOrEqual(1); expect(deux.statut).not.toBe('applique'); expect(deux.message).toMatch(/déjà été ouvert/);
  });
});

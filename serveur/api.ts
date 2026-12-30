/** API HTTP v1 : ouverture des comptes, recherche web, et les opérations du carnet pour un assistant sans MCP. */
import { OPERATIONS, SCHEMA, schemaContrat } from '../src/domaine/contrat.ts';
import { apercuGeneral } from '../src/domaine/resume.ts';
import { PROFILS } from '../src/domaine/schema.ts';
import { admin, CORS, env, Erreur, jeton, json, lireCorps, origine, rpc, rpcServeur, servir } from './commun.ts';
import { lireEpingles } from './epingles.ts';
import { annuler, budget, chercher, comparaison, executer, lireFiche, ouvrir, scenario } from './service.ts';

const exigerJeton = (req: Request) => { const t = jeton(req); if (!t) throw new Erreur('Connexion requise', 401); return t; };
const empreinte = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).join(',');

/** Un code d'invitation ouvre un compte ; pour un profil existant, il permet de choisir un nouveau mot de passe. */
async function rejoindre(d: Record<string, any>) {
  const code = String(d.code ?? ''); const email = String(d.email ?? '').trim().toLowerCase(); const motDePasse = String(d.mot_de_passe ?? '');
  if (code.length < 12) throw new Erreur('Code incomplet', 422);
  if (motDePasse.length < 10) throw new Erreur('Dix caractères au moins pour le mot de passe', 422);
  const invitation = await rpcServeur('lire_invitation', { p_code: code });
  if (invitation?.id && invitation.user_id) {
    const u = await admin('PUT', `users/${invitation.user_id}`, { password: motDePasse });
    await rpcServeur('consommer_invitation', { p_code: code, p_user: invitation.user_id });
    return { email: u.email, profil: invitation.profil, retour: true };
  }
  const installation = env('CODE_INSTALLATION');
  const premier = !invitation?.id && !!installation && installation.length >= 12 && (await empreinte(code)) === (await empreinte(installation)) && !(await rpcServeur('installation_faite'));
  if (!invitation?.id && !premier) throw new Erreur('Ce lien n’est plus valable. Demandez-en un nouveau depuis l’autre téléphone.', 403);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Erreur('Adresse électronique illisible', 422);
  if (invitation?.id) {
    const u = await admin('POST', 'users', { email, password: motDePasse, email_confirm: true });
    try { await rpcServeur('consommer_invitation', { p_code: code, p_user: u.id }); } catch (x) { await admin('DELETE', `users/${u.id}`); throw x; }
    return { email, profil: invitation.profil };
  }
  if (!PROFILS.includes(d.profil)) throw new Erreur('Choisir un prénom', 422);
  const u = await admin('POST', 'users', { email, password: motDePasse, email_confirm: true });
  try { await rpcServeur('initialiser_espace', { p_user: u.id, p_profil: d.profil, p_nom: 'Notre mariage' }); } catch (x) { await admin('DELETE', `users/${u.id}`); throw x; }
  return { email, profil: d.profil, premier: true };
}

/**
 * Recherche web par Tavily (https://docs.tavily.com). Facultative : sans clé, l'app propose une requête à ouvrir.
 * Une recherche « basic » coûte un crédit. Le plafond mensuel est tenu dans la base, avant tout appel.
 */
async function rechercher(req: Request) {
  const token = exigerJeton(req); const d = await lireCorps(req, 5000);
  const cle = env('TAVILY_API_KEY'); const requete = String(d.requete ?? '').trim().slice(0, 380);
  if (!cle) return json({ mode: 'manuel', message: 'Aucun service de recherche n’est configuré.' });
  if (requete.length < 3) throw new Erreur('Requête trop courte', 422);
  const plafond = Math.max(0, Number(env('RECHERCHES_PAR_MOIS') ?? 200) || 0);
  const nombre = await rpc(token, 'compter_recherche', { p_espace: d.espace, p_plafond: plafond });
  let r: Response;
  try {
    r = await fetch(`${env('TAVILY_URL') ?? 'https://api.tavily.com'}/search`, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'content-type': 'application/json', authorization: `Bearer ${cle}` }, body: JSON.stringify({ query: requete, search_depth: 'basic', max_results: 10, country: 'france', include_answer: false, include_raw_content: false, include_images: false }) });
  } catch { throw new Erreur('Le service de recherche ne répond pas. Réessayez, ou ouvrez la recherche sur le web.', 504); }
  if (r.status === 429 || r.status === 432 || r.status === 433) throw new Erreur('Le quota du service de recherche est atteint.', 429);
  if (r.status === 401) throw new Erreur('La clé de recherche est refusée. À vérifier dans les réglages Supabase.', 502);
  if (!r.ok) throw new Erreur('Le service de recherche a renvoyé une erreur.', 502);
  const x = await r.json() as { results?: { title?: string; url?: string; content?: string }[] };
  const resultats = (x.results ?? []).filter((y) => /^https?:\/\//.test(y.url ?? '')).map((y) => ({ titre: String(y.title ?? '').slice(0, 200), url: y.url!, extrait: String(y.content ?? '').replace(/\s+/g, ' ').slice(0, 320), site: new URL(y.url!).hostname.replace(/^www\./, '') }));
  return json({ mode: 'web', fournisseur: 'Tavily', resultats, usage: { nombre, plafond } });
}

const openapi = (base: string) => {
  const corps = (schema: object) => ({ required: true, content: { 'application/json': { schema } } }); const ok = { 200: { description: 'Réponse JSON' }, 401: { description: 'Connexion requise' }, 403: { description: 'Accès refusé' } };
  return {
    openapi: '3.1.0', info: { title: 'À deux, API du carnet', version: '1.0.0', description: 'Lectures filtrées et écritures réversibles. Les dépenses, présences et suppressions attendent une validation dans l’app. Aucun paiement, aucune réservation, aucun envoi.' },
    servers: [{ url: `${base}/functions/v1/api/v1` }], security: [{ oauth: [] }],
    components: { securitySchemes: { oauth: { type: 'oauth2', flows: { authorizationCode: { authorizationUrl: `${base}/auth/v1/oauth/authorize`, tokenUrl: `${base}/auth/v1/oauth/token`, scopes: {} } } } } },
    paths: {
      '/resume': { get: { operationId: 'resume', summary: 'État actuel du carnet, avec identifiants et versions', responses: ok } },
      '/budget': { get: { operationId: 'budget', summary: 'Totaux et explication de chaque chiffre', responses: ok } },
      '/chercher': { get: { operationId: 'chercher', summary: 'Chercher une fiche ; signale les homonymes', parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }], responses: ok } },
      '/fiches/{id}': { get: { operationId: 'lireFiche', summary: 'Lire une fiche', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: ok } },
      '/comparaisons': { post: { operationId: 'comparer', summary: 'Comparer deux à quatre offres', requestBody: corps({ type: 'object', required: ['ids'], properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 }, adultes: { type: 'integer' }, enfants: { type: 'integer' } } }), responses: ok } },
      '/scenarios': { post: { operationId: 'simuler', summary: 'Simuler un effectif, en lecture seule', requestBody: corps({ type: 'object', properties: { moment_id: { type: 'string' }, adultes_en_moins: { type: 'integer' }, enfants_en_moins: { type: 'integer' }, scenario_id: { type: 'string' }, comparer_a: { type: 'string' } } }), responses: ok } },
      '/operations': { post: { operationId: 'operations', summary: `Exécuter des opérations ${SCHEMA}`, requestBody: corps(schemaContrat()), responses: ok } },
      '/annulations': { post: { operationId: 'annuler', summary: 'Annuler un ajout de cet assistant', requestBody: corps({ type: 'object', required: ['annulation'], properties: { annulation: { type: 'string' } } }), responses: ok } },
    },
  };
};

servir(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const u = new URL(req.url); const chemin = u.pathname.replace(/^.*?\/api(?=\/|$)/, '').replace(/\/$/, ''); const route = `${req.method} ${chemin}`;
  try {
    if (route === 'GET /v1/sante') return json({ ok: true, version: 1, installe: await rpcServeur('installation_faite'), recherche: !!env('TAVILY_API_KEY') });
    // Toujours la même épingle publique : dit si Pinterest répond à notre serveur, sans rien révéler d'autre.
    if (route === 'GET /v1/sante/pinterest') { const [x] = await lireEpingles(['https://www.pinterest.com/pin/99360735500167749/']); return json({ ok: 'vignette' in x && !!x.vignette }, 200, { 'cache-control': 'public, max-age=3600' }); }
    if (route === 'GET /v1/contrat') return json(schemaContrat());
    if (route === 'GET /v1/openapi.json') return json(openapi(origine(req)));
    if (route === 'POST /v1/rejoindre') return json(await rejoindre(await lireCorps(req, 5000)));
    if (route === 'POST /v1/recherche') return await rechercher(req);
    if (route === 'POST /v1/epingles') {
      const t = exigerJeton(req); const d = await lireCorps(req, 10_000);
      if (!(await rpc(t, 'est_membre', { p_espace: d.espace }))) throw new Erreur('Ce carnet n’est pas le vôtre', 403);
      return json({ epingles: await lireEpingles(d.liens) });
    }

    const s = await ouvrir(exigerJeton(req));
    if (route === 'GET /v1/resume') return json(apercuGeneral(s.etat));
    if (route === 'GET /v1/budget') return json(budget(s));
    if (route === 'GET /v1/chercher') return json(chercher(s, u.searchParams.get('q') ?? ''));
    const f = /^GET \/v1\/fiches\/([\w-]+)$/.exec(route); if (f) return json(lireFiche(s, f[1]));
    if (route === 'POST /v1/comparaisons') { const d = await lireCorps(req); return json(comparaison(s, d.ids, d.adultes, d.enfants)); }
    if (route === 'POST /v1/scenarios') return json(scenario(s, await lireCorps(req)));
    if (route === 'POST /v1/annulations') return json(await annuler(s, (await lireCorps(req)).annulation));
    if (route === 'POST /v1/operations') {
      const d = await lireCorps(req);
      if (d.schema !== SCHEMA) throw new Erreur(`Format attendu : « schema » : « ${SCHEMA} »`, 422);
      return json({ schema: SCHEMA, recus: await executer(s, d.operations), operations_admises: Object.keys(OPERATIONS) });
    }
    throw new Erreur('Adresse inconnue', 404);
  } catch (x) {
    if (x instanceof Erreur) return json({ erreur: x.message }, x.statut);
    console.error(`${route.replace(/[0-9a-f-]{36}/g, ':id')} : erreur inattendue`);
    return json({ erreur: 'Erreur inattendue' }, 500);
  }
});

// Ortam — version en ligne sur Cloudflare Workers (gratuit). La logique est dans src/app.js.
// Les pages viennent du dossier public/ (binding ASSETS) et les données de la base D1 (binding DB).
// Les codes PIN sont des « secrets » du Worker : PIN_CUISINE et PIN_PATRON (Paramètres > Variables et secrets).
import { creerApi, ENTETES } from './src/app.js';

// Adaptateur base de données pour D1.
function baseD1(d1) {
  const prep = (sql, params) => d1.prepare(sql).bind(...params);
  const resultat = (r) => ({ changes: r.meta?.changes ?? 0, lastId: r.meta?.last_row_id ?? null });
  return {
    async all(sql, ...params) { return (await prep(sql, params).all()).results; },
    async first(sql, ...params) { return (await prep(sql, params).all()).results[0] ?? null; },
    async run(sql, ...params) { return resultat(await prep(sql, params).run()); },
    async batch(liste) { return (await d1.batch(liste.map(([sql, params]) => prep(sql, params)))).map(resultat); },
  };
}

const SECURITE = { ...ENTETES, 'Strict-Transport-Security': 'max-age=31536000' };
let api = null;   // gardé entre les requêtes tant que Cloudflare garde le Worker en mémoire

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      api ??= creerApi({ db: baseD1(env.DB), pins: { cuisine: env.PIN_CUISINE, patron: env.PIN_PATRON }, journal: (m) => console.log(m) });
      const r = await api(request, { ip: request.headers.get('cf-connecting-ip') || '?' });
      const entetes = new Headers(r.headers);
      entetes.set('Strict-Transport-Security', SECURITE['Strict-Transport-Security']);
      return new Response(r.body, { status: r.status, headers: entetes });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: SECURITE });
    const fichier = await env.ASSETS.fetch(request);
    const entetes = new Headers(fichier.headers);
    for (const [k, v] of Object.entries(SECURITE)) entetes.set(k, v);
    return new Response(fichier.body, { status: fichier.status, statusText: fichier.statusText, headers: entetes });
  },
};

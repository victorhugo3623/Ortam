// Ortam — toute la logique du serveur (API, connexion, base de données).
// Ce fichier ne dépend d'aucune plateforme : il tourne sur Cloudflare (worker.js, base D1)
// et sur un PC avec Node.js (server.js, base SQLite dans data/ortam.db).
//
// `db` est un petit adaptateur avec quatre méthodes asynchrones :
//   all(sql, ...params) -> lignes      first(sql, ...params) -> ligne ou null
//   run(sql, ...params) -> { changes, lastId }      batch([[sql, params], ...]) -> tout ou rien
import catalogue from '../catalogue.js';

export const UNITES = ['kg', 'g', 'litre', 'pièce', 'botte', 'cagette', 'carton', 'paquet', 'sac', 'boîte',
  'pot', 'bac', 'plaquette', 'bouteille', 'bidon', 'pack', 'rouleau'];

const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;   // déconnexion après 12 h sans activité
const MAX_ESSAIS = 5;                          // codes faux avant blocage
const BLOCAGE_MS = 5 * 60 * 1000;              // 5 min, doublé à chaque nouveau blocage
const MAX_ECHECS_GLOBAL = 30;                  // codes faux, tous appareils confondus, par heure
const BLOCAGE_GLOBAL_MS = 15 * 60 * 1000;      // pause de toutes les connexions si ce seuil est atteint
const VERSION_SCHEMA = '3';

export const ENTETES = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (texte) => hex(await crypto.subtle.digest('SHA-256', enc.encode(texte)));
function egal(a, b) {   // comparaison en temps constant
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
const maintenant = () => new Date().toISOString();

// ---------- Codes PIN ----------
// Renvoie un message d'erreur si les codes ne sont pas utilisables, sinon null.
export function verifierPins(pins) {
  for (const nom of ['PIN_CUISINE', 'PIN_PATRON']) {
    const v = pins[nom === 'PIN_CUISINE' ? 'cuisine' : 'patron'];
    if (!v) return `${nom} manquant`;
    if (!/^\d{6}$/.test(v)) return `${nom} doit contenir exactement 6 chiffres`;
  }
  if (pins.cuisine === pins.patron) return 'Les deux codes PIN doivent être différents';
  return null;
}

// Les codes ne sont gardés en mémoire que sous forme d'empreinte (HMAC avec une clé aléatoire).
async function preparerPins(pins) {
  const cle = await crypto.subtle.importKey('raw', crypto.getRandomValues(new Uint8Array(32)),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const empreinte = async (pin) => new Uint8Array(await crypto.subtle.sign('HMAC', cle, enc.encode(pin)));
  const refs = { cuisine: await empreinte(pins.cuisine), patron: await empreinte(pins.patron) };
  return async (pin) => {
    if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) return null;
    const h = await empreinte(pin);
    let role = null;
    for (const [r, ref] of Object.entries(refs)) if (egal(h, ref)) role = r;
    return role;
  };
}

// ---------- Base de données ----------
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY, nom TEXT NOT NULL, categorie TEXT NOT NULL, unite TEXT NOT NULL,
    ordre INTEGER NOT NULL DEFAULT 0, actif INTEGER NOT NULL DEFAULT 1, nom_tr TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS demandes (
    id INTEGER PRIMARY KEY, article_id INTEGER, nom TEXT NOT NULL, categorie TEXT NOT NULL,
    quantite REAL NOT NULL, unite TEXT NOT NULL,
    statut TEXT NOT NULL DEFAULT 'attente' CHECK (statut IN ('attente','valide','refuse','achete')),
    cree_le TEXT NOT NULL, traite_le TEXT, achete_le TEXT)`,
  'CREATE INDEX IF NOT EXISTS idx_demandes_statut ON demandes(statut, cree_le)',
  'CREATE TABLE IF NOT EXISTS config (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)',
  // Sessions : on ne garde que l'empreinte SHA-256 du jeton, jamais le jeton lui-même.
  'CREATE TABLE IF NOT EXISTS sessions (empreinte TEXT PRIMARY KEY, role TEXT NOT NULL, vu INTEGER NOT NULL)',
  // Anti-force brute : essais par adresse IP, et codes faux de la dernière heure (tous appareils).
  `CREATE TABLE IF NOT EXISTS essais (ip TEXT PRIMARY KEY, echecs INTEGER NOT NULL DEFAULT 0,
    bloque_jusqua INTEGER NOT NULL DEFAULT 0, blocages INTEGER NOT NULL DEFAULT 0, vu INTEGER NOT NULL)`,
  'CREATE TABLE IF NOT EXISTS echecs (t INTEGER NOT NULL)',
];

async function preparerBase(db, journal) {
  try {
    const v = await db.first("SELECT valeur FROM config WHERE cle = 'schema'");
    if (v && v.valeur === VERSION_SCHEMA) return;
  } catch { /* base neuve : la table config n'existe pas encore */ }

  await db.batch(SCHEMA.map((sql) => [sql, []]));
  // Base créée par une très ancienne version : il manque la colonne du nom turc.
  try { await db.first('SELECT nom_tr FROM articles LIMIT 1'); }
  catch { await db.run("ALTER TABLE articles ADD COLUMN nom_tr TEXT NOT NULL DEFAULT ''"); }

  // Un seul appareil remplit la liste de départ, même si plusieurs démarrent en même temps.
  const premier = (await db.run("INSERT OR IGNORE INTO config (cle, valeur) VALUES ('initialise', ?)", maintenant())).changes === 1;
  if (premier) {
    const vide = (await db.first('SELECT COUNT(*) AS n FROM articles')).n === 0;
    let ordre = 0;
    if (vide) {
      const lignes = [];
      for (const { categorie, articles } of catalogue)
        for (const [nom, unite, tr] of articles)
          lignes.push(['INSERT INTO articles (nom, categorie, unite, ordre, nom_tr) VALUES (?, ?, ?, ?, ?)', [nom, categorie, unite, ordre++, tr]]);
      await db.batch(lignes);
      journal('Liste de départ des articles créée.');
    } else if ((await db.versionAncienne?.()) ?? false) {
      // Base d'une version d'avant les catégories (une seule fois) : on range les articles de départ
      // et on complète les noms turcs. Ensuite, les modifications du patron sont respectées.
      const lignes = [];
      for (const { categorie, articles } of catalogue)
        for (const [nom, , tr] of articles)
          lignes.push(["UPDATE articles SET categorie = ?, ordre = ?, nom_tr = CASE WHEN nom_tr = '' THEN ? ELSE nom_tr END WHERE nom = ?", [categorie, ordre++, tr, nom]]);
      await db.batch(lignes);
      journal('Articles rangés dans les nouvelles catégories.');
    }
  }
  await db.run("INSERT OR REPLACE INTO config (cle, valeur) VALUES ('schema', ?)", VERSION_SCHEMA);
}

// ---------- Utilitaires HTTP ----------
function json(code, data, extra = {}) {
  return new Response(JSON.stringify(data), {
    status: code,
    headers: { ...ENTETES, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}
async function lireJson(req) {
  if (!String(req.headers.get('content-type') || '').startsWith('application/json')) throw new Error('type');
  if (Number(req.headers.get('content-length') || 0) > 50_000) throw new Error('taille');
  const corps = await req.text();
  if (corps.length > 50_000) throw new Error('taille');
  return JSON.parse(corps || '{}');
}
function lireCookie(req, nom) {
  for (const part of String(req.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === nom) return v.join('=');
  }
  return null;
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const LIGNES_DEMANDE = `SELECT d.id, d.nom, COALESCE(a.nom_tr, '') AS nom_tr, d.categorie, d.quantite, d.unite, d.statut, d.cree_le, d.traite_le, d.achete_le
  FROM demandes d LEFT JOIN articles a ON a.id = d.article_id`;
const TRANSITIONS = { attente: ['valide', 'refuse'], valide: ['achete', 'attente'], refuse: ['attente'], achete: ['valide'] };

// ---------- Application ----------
// options : { db, pins: { cuisine, patron }, journal }
// Renvoie handle(request, { ip }) -> Response pour toutes les adresses /api/…
export function creerApi({ db, pins, journal = console.log }) {
  const erreurPins = verifierPins(pins);
  const roleDuPin = erreurPins ? null : preparerPins(pins);
  let pret = null;

  async function session(req) {
    const jeton = lireCookie(req, 'ortam');
    if (!jeton || !/^[\w-]{43}$/.test(jeton)) return null;
    const empreinte = await sha256(jeton);
    const s = await db.first('SELECT role, vu FROM sessions WHERE empreinte = ?', empreinte);
    if (!s) return null;
    const t = Date.now();
    if (t - s.vu > SESSION_IDLE_MS) { await db.run('DELETE FROM sessions WHERE empreinte = ?', empreinte); return null; }
    // On note l'activité au plus toutes les 5 minutes, pour économiser les écritures.
    if (t - s.vu > 5 * 60 * 1000) await db.run('UPDATE sessions SET vu = ? WHERE empreinte = ?', t, empreinte);
    return { role: s.role, empreinte };
  }

  async function connexion(req, ip, securise) {
    if (erreurPins) {
      journal(`Connexion impossible : ${erreurPins}.`);
      return json(503, { erreur: 'Codes PIN non configurés sur le serveur' });
    }
    const t = Date.now();
    const pauseGlobale = Number((await db.first("SELECT valeur FROM config WHERE cle = 'pause_globale'"))?.valeur || 0);
    if (pauseGlobale > t) return json(429, { erreur: 'Trop d’essais. Réessayez plus tard.', attente: Math.ceil((pauseGlobale - t) / 1000) });

    // L'essai est compté AVANT de vérifier le code : même 100 essais envoyés en même temps
    // ne permettent pas de tester plus de 5 codes.
    const e = await db.first(`INSERT INTO essais (ip, echecs, vu) VALUES (?, 1, ?)
      ON CONFLICT(ip) DO UPDATE SET echecs = CASE WHEN bloque_jusqua > ? THEN echecs ELSE echecs + 1 END, vu = excluded.vu
      RETURNING echecs, bloque_jusqua, blocages`, ip, t, t);
    if (e.bloque_jusqua > t) return json(429, { erreur: 'Trop d’essais. Réessayez plus tard.', attente: Math.ceil((e.bloque_jusqua - t) / 1000) });
    if (e.echecs > MAX_ESSAIS) {
      const attente = BLOCAGE_MS * 2 ** Math.min(e.blocages, 6);
      await db.run('UPDATE essais SET bloque_jusqua = ?, echecs = 0, blocages = blocages + 1 WHERE ip = ? AND bloque_jusqua <= ?', t + attente, ip, t);
      return json(429, { erreur: 'Trop d’essais. Accès bloqué.', attente: Math.ceil(attente / 1000) });
    }

    let corps; try { corps = await lireJson(req); } catch { return json(400, { erreur: 'Requête invalide' }); }
    const role = await (await roleDuPin)(corps.pin);

    if (!role) {
      let attente = 0;
      await db.batch([
        ['DELETE FROM echecs WHERE t < ?', [t - 3600e3]],
        ['INSERT INTO echecs (t) VALUES (?)', [t]],
      ]);
      const n = (await db.first('SELECT COUNT(*) AS n FROM echecs')).n;
      if (n >= MAX_ECHECS_GLOBAL) {
        attente = BLOCAGE_GLOBAL_MS;
        await db.batch([
          ["INSERT OR REPLACE INTO config (cle, valeur) VALUES ('pause_globale', ?)", [String(t + BLOCAGE_GLOBAL_MS)]],
          ['DELETE FROM echecs', []],
        ]);
        journal('Trop de codes faux au total : connexions suspendues 15 min.');
      }
      if (!attente && e.echecs >= MAX_ESSAIS) {
        attente = BLOCAGE_MS * 2 ** Math.min(e.blocages, 6);
        await db.run('UPDATE essais SET bloque_jusqua = ?, echecs = 0, blocages = blocages + 1 WHERE ip = ?', t + attente, ip);
      }
      await pause(400);
      return json(attente ? 429 : 401, attente
        ? { erreur: 'Trop d’essais. Accès bloqué.', attente: Math.ceil(attente / 1000) }
        : { erreur: 'Code incorrect', restants: MAX_ESSAIS - e.echecs });
    }

    const jeton = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await db.batch([
      ['DELETE FROM essais WHERE ip = ? OR vu < ?', [ip, t - 24 * 3600e3]],
      ['DELETE FROM sessions WHERE vu < ?', [t - SESSION_IDLE_MS]],
      ['INSERT INTO sessions (empreinte, role, vu) VALUES (?, ?, ?)', [await sha256(jeton), role, t]],
    ]);
    return json(200, { role }, { 'Set-Cookie': cookie(jeton, SESSION_IDLE_MS / 1000, securise) });
  }

  function cookie(valeur, maxAge, securise) {
    return `ortam=${valeur}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${securise ? '; Secure' : ''}`;
  }

  async function routes(req, url, ip) {
    const route = `${req.method} ${url.pathname}`;
    const securise = url.protocol === 'https:';

    if (route === 'POST /api/connexion') return connexion(req, ip, securise);

    const s = await session(req);
    if (route === 'POST /api/deconnexion') {
      if (s) await db.run('DELETE FROM sessions WHERE empreinte = ?', s.empreinte);
      return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0, securise) });
    }
    if (!s) return json(401, { erreur: 'Non connecté' });
    const patron = s.role === 'patron';
    // Toute écriture doit venir de la page elle-même (JSON + même origine).
    if (req.method !== 'GET') {
      const origine = req.headers.get('origin');
      let hote = null; try { hote = origine && new URL(origine).host; } catch { hote = '?'; }
      if (origine && hote !== url.host) return json(403, { erreur: 'Origine refusée' });
    }

    if (route === 'GET /api/moi') return json(200, { role: s.role });

    if (route === 'GET /api/articles') {
      const articles = await db.all('SELECT id, nom, nom_tr, categorie, unite FROM articles WHERE actif = 1 ORDER BY ordre, id');
      return json(200, { articles, unites: UNITES });
    }

    if (route === 'POST /api/articles' && patron) {
      let c; try { c = await lireJson(req); } catch { return json(400, { erreur: 'Requête invalide' }); }
      const nom = String(c.nom || '').trim().slice(0, 80), categorie = String(c.categorie || '').trim().slice(0, 60);
      const nomTr = String(c.nom_tr || '').trim().slice(0, 80);
      if (!nom || !categorie || !UNITES.includes(c.unite)) return json(400, { erreur: 'Nom, catégorie et unité requis' });
      const ordre = (await db.first('SELECT COALESCE(MAX(ordre), 0) + 1 AS o FROM articles WHERE categorie = ?', categorie)).o;
      const r = await db.batch([
        ['UPDATE articles SET ordre = ordre + 1 WHERE ordre >= ?', [ordre]],
        ['INSERT INTO articles (nom, categorie, unite, ordre, nom_tr) VALUES (?, ?, ?, ?, ?)', [nom, categorie, c.unite, ordre, nomTr]],
      ]);
      return json(201, { id: Number(r[1].lastId) });
    }

    let m = url.pathname.match(/^\/api\/articles\/(\d+)$/);
    if (m && req.method === 'PATCH' && patron) {
      let c; try { c = await lireJson(req); } catch { return json(400, { erreur: 'Requête invalide' }); }
      const id = Number(m[1]);
      const actuel = await db.first('SELECT categorie FROM articles WHERE id = ? AND actif = 1', id);
      if (!actuel) return json(404, { erreur: 'Article introuvable' });
      const nom = String(c.nom || '').trim().slice(0, 80), categorie = String(c.categorie || '').trim().slice(0, 60);
      const nomTr = String(c.nom_tr || '').trim().slice(0, 80);
      if (!nom || !categorie || !UNITES.includes(c.unite)) return json(400, { erreur: 'Nom, catégorie et unité requis' });
      // Changement de catégorie : l'article passe à la fin de sa nouvelle catégorie.
      const ordre = categorie === actuel.categorie ? null
        : (await db.first('SELECT COALESCE(MAX(ordre), 0) + 1 AS o FROM articles WHERE categorie = ?', categorie)).o;
      await db.batch([
        ['UPDATE articles SET nom = ?, nom_tr = ?, categorie = ?, unite = ?, ordre = COALESCE(?, ordre) WHERE id = ?',
          [nom, nomTr, categorie, c.unite, ordre, id]],
        // Les demandes pas encore achetées prennent le nouveau nom et la nouvelle catégorie (pas l'unité : la quantité a été donnée dans l'ancienne).
        ["UPDATE demandes SET nom = ?, categorie = ? WHERE article_id = ? AND statut IN ('attente','valide')", [nom, categorie, id]],
      ]);
      return json(200, { ok: true });
    }

    if (m && req.method === 'DELETE' && patron) {
      await db.run('UPDATE articles SET actif = 0 WHERE id = ?', Number(m[1]));
      return json(200, { ok: true });
    }

    if (route === 'POST /api/demandes') {
      let c; try { c = await lireJson(req); } catch { return json(400, { erreur: 'Requête invalide' }); }
      const lignes = Array.isArray(c.lignes) ? c.lignes.slice(0, 100) : [];
      const ids = [...new Set(lignes.map((l) => Number(l.article_id)).filter(Number.isInteger))];
      const connus = new Map(ids.length
        ? (await db.all(`SELECT id, nom, categorie FROM articles WHERE actif = 1 AND id IN (${ids.map(() => '?').join(',')})`, ...ids)).map((a) => [a.id, a])
        : []);
      const t = maintenant();
      const valides = [];
      for (const l of lignes) {
        const a = connus.get(Number(l.article_id));
        const q = Number(l.quantite);
        if (!a || !(q > 0 && q <= 9999) || !UNITES.includes(l.unite)) return json(400, { erreur: 'Ligne invalide' });
        valides.push(['INSERT INTO demandes (article_id, nom, categorie, quantite, unite, cree_le) VALUES (?, ?, ?, ?, ?, ?)',
          [a.id, a.nom, a.categorie, Math.round(q * 100) / 100, l.unite, t]]);
      }
      if (!valides.length) return json(400, { erreur: 'Aucun article' });
      await db.batch(valides);
      return json(201, { ok: true, nombre: valides.length });
    }

    if (route === 'GET /api/demandes') {
      if (url.searchParams.get('vue') === 'historique') {
        const jours = Math.min(Math.max(Number(url.searchParams.get('jours')) || 30, 1), 365);
        const depuis = new Date(Date.now() - jours * 864e5).toISOString();
        return json(200, { demandes: await db.all(`${LIGNES_DEMANDE} WHERE statut IN ('achete','refuse') AND COALESCE(achete_le, traite_le) >= ? ORDER BY COALESCE(achete_le, traite_le) DESC`, depuis) });
      }
      // En cours : tout ce qui n'est pas terminé + ce qui a été traité ces 2 derniers jours (pour que la cuisine voie le suivi).
      const recent = new Date(Date.now() - 2 * 864e5).toISOString();
      return json(200, { demandes: await db.all(`${LIGNES_DEMANDE} WHERE statut IN ('attente','valide') OR COALESCE(achete_le, traite_le) >= ? ORDER BY cree_le DESC`, recent) });
    }

    m = url.pathname.match(/^\/api\/demandes\/(\d+)\/statut$/);
    if (m && req.method === 'POST' && patron) {
      let c; try { c = await lireJson(req); } catch { return json(400, { erreur: 'Requête invalide' }); }
      const id = Number(m[1]);
      const d = await db.first('SELECT statut FROM demandes WHERE id = ?', id);
      if (!d) return json(404, { erreur: 'Demande introuvable' });
      if (!TRANSITIONS[d.statut].includes(c.statut)) return json(409, { erreur: 'Changement impossible' });
      const t = maintenant();
      // La condition « statut = ancien » évite qu'un double appui applique deux changements.
      let r;
      if (c.statut === 'attente') r = await db.run('UPDATE demandes SET statut = ?, traite_le = NULL, achete_le = NULL WHERE id = ? AND statut = ?', c.statut, id, d.statut);
      else if (c.statut === 'achete') r = await db.run('UPDATE demandes SET statut = ?, achete_le = ? WHERE id = ? AND statut = ?', c.statut, t, id, d.statut);
      else if (d.statut === 'achete') r = await db.run('UPDATE demandes SET statut = ?, achete_le = NULL WHERE id = ? AND statut = ?', c.statut, id, d.statut);
      else r = await db.run('UPDATE demandes SET statut = ?, traite_le = ? WHERE id = ? AND statut = ?', c.statut, t, id, d.statut);
      if (!r.changes) return json(409, { erreur: 'Changement impossible' });
      return json(200, { ok: true });
    }

    return json(patron ? 404 : 403, { erreur: patron ? 'Introuvable' : 'Réservé au patron' });
  }

  return async function handle(req, { ip }) {
    const url = new URL(req.url);
    try {
      pret ??= preparerBase(db, journal).catch((err) => { pret = null; throw err; });
      await pret;
      return await routes(req, url, ip || '?');
    } catch (err) {
      journal(err && err.stack || String(err));
      return json(500, { erreur: 'Erreur serveur' });
    }
  };
}

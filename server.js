'use strict';
// Ortam — commandes de matériel. Serveur sans dépendance externe (Node 22+).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const catalogue = require('./catalogue');

const PORT = Number(process.env.PORT) || 3000;
const PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;   // déconnexion après 12 h sans activité
const MAX_ESSAIS = 5;                          // codes faux avant blocage
const BLOCAGE_MS = 5 * 60 * 1000;              // 5 min, doublé à chaque nouveau blocage
const MAX_ECHECS_GLOBAL = 30;                  // codes faux, tous appareils confondus, par heure
const BLOCAGE_GLOBAL_MS = 15 * 60 * 1000;      // pause de toutes les connexions si ce seuil est atteint

const UNITES = ['kg', 'g', 'litre', 'pièce', 'botte', 'cagette', 'carton', 'paquet', 'sac', 'boîte',
  'pot', 'bac', 'plaquette', 'bouteille', 'bidon', 'pack', 'rouleau'];

// ---------- Codes PIN ----------
function lirePin(nom, defaut) {
  const v = process.env[nom];
  if (v) {
    if (!/^\d{6}$/.test(v)) { console.error(`${nom} doit contenir exactement 6 chiffres.`); process.exit(1); }
    return v;
  }
  if (PROD) { console.error(`${nom} manquant : définissez-le avant de lancer en production.`); process.exit(1); }
  console.warn(`⚠  ${nom} non défini : code de démonstration ${defaut} utilisé (à ne pas garder).`);
  return defaut;
}
const SEL = crypto.randomBytes(16);
const hash = (pin) => crypto.scryptSync(pin, SEL, 32);
const PINS = { cuisine: hash(lirePin('PIN_CUISINE', '123456')), patron: hash(lirePin('PIN_PATRON', '654321')) };
if (crypto.timingSafeEqual(PINS.cuisine, PINS.patron)) { console.error('Les deux codes PIN doivent être différents.'); process.exit(1); }

function roleDuPin(pin) {
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) return null;
  const h = hash(pin);
  let role = null;
  for (const [r, ref] of Object.entries(PINS)) if (crypto.timingSafeEqual(h, ref)) role = r;
  return role;
}

// ---------- Base de données ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'ortam.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY, nom TEXT NOT NULL, categorie TEXT NOT NULL, unite TEXT NOT NULL,
    ordre INTEGER NOT NULL DEFAULT 0, actif INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS demandes (
    id INTEGER PRIMARY KEY, article_id INTEGER, nom TEXT NOT NULL, categorie TEXT NOT NULL,
    quantite REAL NOT NULL, unite TEXT NOT NULL,
    statut TEXT NOT NULL DEFAULT 'attente' CHECK (statut IN ('attente','valide','refuse','achete')),
    cree_le TEXT NOT NULL, traite_le TEXT, achete_le TEXT);
  CREATE INDEX IF NOT EXISTS idx_demandes_statut ON demandes(statut, cree_le);
`);
if (!db.prepare("SELECT 1 FROM pragma_table_info('articles') WHERE name = 'nom_tr'").get()) {
  db.exec("ALTER TABLE articles ADD COLUMN nom_tr TEXT NOT NULL DEFAULT ''");
}
if (db.prepare('SELECT COUNT(*) AS n FROM articles').get().n === 0) {
  const ins = db.prepare('INSERT INTO articles (nom, categorie, unite, ordre, nom_tr) VALUES (?, ?, ?, ?, ?)');
  let ordre = 0;
  for (const { categorie, articles } of catalogue)
    for (const [nom, unite, tr] of articles) ins.run(nom, categorie, unite, ordre++, tr);
  db.exec('PRAGMA user_version = 2');
} else if (db.prepare('PRAGMA user_version').get().user_version < 2) {
  // Base créée par une ancienne version (une seule fois) : on range les articles de départ dans les
  // nouvelles catégories et on complète les noms turcs. Ensuite, les modifications du patron sont respectées.
  const maj = db.prepare("UPDATE articles SET categorie = ?, ordre = ?, nom_tr = CASE WHEN nom_tr = '' THEN ? ELSE nom_tr END WHERE nom = ?");
  let ordre = 0;
  db.exec('BEGIN');
  for (const { categorie, articles } of catalogue) for (const [nom, , tr] of articles) maj.run(categorie, ordre++, tr, nom);
  db.exec('PRAGMA user_version = 2');
  db.exec('COMMIT');
}
const maintenant = () => new Date().toISOString();

// ---------- Sessions et anti-force brute ----------
const sessions = new Map();   // jeton -> { role, vu }
const essais = new Map();     // ip -> { echecs, bloqueJusqua, blocages }
// Limite globale : protège même si l'adresse IP est falsifiée. Les sessions déjà ouvertes ne sont pas touchées.
let echecsGlobaux = [];       // horodatages des codes faux de la dernière heure
let pauseGlobaleJusqua = 0;

function ipDe(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim();
  }
  return req.socket.remoteAddress || '?';
}
function lireCookie(req, nom) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === nom) return v.join('=');
  }
  return null;
}
function session(req) {
  const jeton = lireCookie(req, 'ortam');
  const s = jeton && sessions.get(jeton);
  if (!s) return null;
  if (Date.now() - s.vu > SESSION_IDLE_MS) { sessions.delete(jeton); return null; }
  s.vu = Date.now();
  return { ...s, jeton };
}
function cookie(valeur, maxAge) {
  return `ortam=${valeur}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${PROD ? '; Secure' : ''}`;
}
setInterval(() => {
  const t = Date.now();
  for (const [j, s] of sessions) if (t - s.vu > SESSION_IDLE_MS) sessions.delete(j);
  for (const [ip, e] of essais) if (e.bloqueJusqua < t && e.echecs === 0 && t - (e.vu || 0) > 24 * 3600e3) essais.delete(ip);
}, 10 * 60 * 1000).unref();

// ---------- Utilitaires HTTP ----------
const ENTETES = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
};
function json(res, code, data, extra = {}) {
  res.writeHead(code, { ...ENTETES, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(JSON.stringify(data));
}
function lireJson(req) {
  return new Promise((ok, ko) => {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return ko(new Error('type'));
    let corps = '';
    req.on('data', (c) => { corps += c; if (corps.length > 50_000) { ko(new Error('taille')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(corps || '{}')); } catch { ko(new Error('json')); } });
  });
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
function fichier(res, url) {
  const rel = url === '/' ? 'index.html' : decodeURIComponent(url).replace(/^\/+/, '');
  const chemin = path.resolve(PUBLIC_DIR, rel);
  if (!chemin.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(404, ENTETES); return res.end(); }
  fs.readFile(chemin, (err, data) => {
    if (err) { res.writeHead(404, ENTETES); return res.end('Introuvable'); }
    res.writeHead(200, { ...ENTETES, 'Content-Type': TYPES[path.extname(chemin)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

// ---------- API ----------
const LIGNES_DEMANDE = `SELECT d.id, d.nom, COALESCE(a.nom_tr, '') AS nom_tr, d.categorie, d.quantite, d.unite, d.statut, d.cree_le, d.traite_le, d.achete_le
  FROM demandes d LEFT JOIN articles a ON a.id = d.article_id`;
const TRANSITIONS = { attente: ['valide', 'refuse'], valide: ['achete', 'attente'], refuse: ['attente'], achete: ['valide'] };

async function api(req, res, url) {
  const route = `${req.method} ${url.pathname}`;

  if (route === 'POST /api/connexion') {
    const ip = ipDe(req);
    const e = essais.get(ip) || { echecs: 0, bloqueJusqua: 0, blocages: 0 };
    e.vu = Date.now();
    const bloque = Math.max(e.bloqueJusqua, pauseGlobaleJusqua);
    if (bloque > Date.now()) {
      return json(res, 429, { erreur: 'Trop d’essais. Réessayez plus tard.', attente: Math.ceil((bloque - Date.now()) / 1000) });
    }
    let corps; try { corps = await lireJson(req); } catch { return json(res, 400, { erreur: 'Requête invalide' }); }
    const role = roleDuPin(corps.pin);
    if (!role) {
      e.echecs++;
      let attente = 0;
      const t = Date.now();
      echecsGlobaux = echecsGlobaux.filter((x) => t - x < 3600e3);
      echecsGlobaux.push(t);
      if (echecsGlobaux.length >= MAX_ECHECS_GLOBAL) {
        pauseGlobaleJusqua = t + BLOCAGE_GLOBAL_MS; echecsGlobaux = [];
        console.warn('Trop de codes faux au total : connexions suspendues 15 min.');
        attente = BLOCAGE_GLOBAL_MS;
      }
      if (!attente && e.echecs >= MAX_ESSAIS) {
        attente = BLOCAGE_MS * 2 ** Math.min(e.blocages, 6);
        e.bloqueJusqua = Date.now() + attente; e.echecs = 0; e.blocages++;
      }
      essais.set(ip, e);
      await new Promise((r) => setTimeout(r, 400));
      return json(res, attente ? 429 : 401, attente
        ? { erreur: 'Trop d’essais. Accès bloqué.', attente: Math.ceil(attente / 1000) }
        : { erreur: 'Code incorrect', restants: MAX_ESSAIS - e.echecs });
    }
    essais.delete(ip);
    const jeton = crypto.randomBytes(32).toString('base64url');
    sessions.set(jeton, { role, vu: Date.now() });
    return json(res, 200, { role }, { 'Set-Cookie': cookie(jeton, SESSION_IDLE_MS / 1000) });
  }

  const s = session(req);
  if (route === 'POST /api/deconnexion') {
    if (s) sessions.delete(s.jeton);
    return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
  }
  if (!s) return json(res, 401, { erreur: 'Non connecté' });
  const patron = s.role === 'patron';
  // Toute écriture doit venir de la page elle-même (JSON + même origine).
  if (req.method !== 'GET') {
    const origine = req.headers.origin;
    if (origine && new URL(origine).host !== req.headers.host) return json(res, 403, { erreur: 'Origine refusée' });
  }

  if (route === 'GET /api/moi') return json(res, 200, { role: s.role });

  if (route === 'GET /api/articles') {
    const articles = db.prepare(`SELECT id, nom, nom_tr, categorie, unite FROM articles WHERE actif = 1 ORDER BY ordre, id`).all();
    return json(res, 200, { articles, unites: UNITES });
  }

  if (route === 'POST /api/articles' && patron) {
    let c; try { c = await lireJson(req); } catch { return json(res, 400, { erreur: 'Requête invalide' }); }
    const nom = String(c.nom || '').trim().slice(0, 80), categorie = String(c.categorie || '').trim().slice(0, 60);
    const nomTr = String(c.nom_tr || '').trim().slice(0, 80);
    if (!nom || !categorie || !UNITES.includes(c.unite)) return json(res, 400, { erreur: 'Nom, catégorie et unité requis' });
    const ordre = db.prepare('SELECT COALESCE(MAX(ordre), 0) + 1 AS o FROM articles WHERE categorie = ?').get(categorie).o;
    db.prepare('UPDATE articles SET ordre = ordre + 1 WHERE ordre >= ?').run(ordre);
    const r = db.prepare('INSERT INTO articles (nom, categorie, unite, ordre, nom_tr) VALUES (?, ?, ?, ?, ?)').run(nom, categorie, c.unite, ordre, nomTr);
    return json(res, 201, { id: Number(r.lastInsertRowid) });
  }

  let m = url.pathname.match(/^\/api\/articles\/(\d+)$/);
  if (m && req.method === 'PATCH' && patron) {
    let c; try { c = await lireJson(req); } catch { return json(res, 400, { erreur: 'Requête invalide' }); }
    const id = Number(m[1]);
    const actuel = db.prepare('SELECT categorie FROM articles WHERE id = ? AND actif = 1').get(id);
    if (!actuel) return json(res, 404, { erreur: 'Article introuvable' });
    const nom = String(c.nom || '').trim().slice(0, 80), categorie = String(c.categorie || '').trim().slice(0, 60);
    const nomTr = String(c.nom_tr || '').trim().slice(0, 80);
    if (!nom || !categorie || !UNITES.includes(c.unite)) return json(res, 400, { erreur: 'Nom, catégorie et unité requis' });
    db.exec('BEGIN');
    try {
      // Changement de catégorie : l'article passe à la fin de sa nouvelle catégorie.
      const ordre = categorie === actuel.categorie ? null
        : db.prepare('SELECT COALESCE(MAX(ordre), 0) + 1 AS o FROM articles WHERE categorie = ?').get(categorie).o;
      db.prepare('UPDATE articles SET nom = ?, nom_tr = ?, categorie = ?, unite = ?, ordre = COALESCE(?, ordre) WHERE id = ?')
        .run(nom, nomTr, categorie, c.unite, ordre, id);
      // Les demandes pas encore achetées prennent le nouveau nom et la nouvelle catégorie (pas l'unité : la quantité a été donnée dans l'ancienne).
      db.prepare("UPDATE demandes SET nom = ?, categorie = ? WHERE article_id = ? AND statut IN ('attente','valide')").run(nom, categorie, id);
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    return json(res, 200, { ok: true });
  }

  if (m && req.method === 'DELETE' && patron) {
    db.prepare('UPDATE articles SET actif = 0 WHERE id = ?').run(Number(m[1]));
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/demandes') {
    let c; try { c = await lireJson(req); } catch { return json(res, 400, { erreur: 'Requête invalide' }); }
    const lignes = Array.isArray(c.lignes) ? c.lignes.slice(0, 100) : [];
    const art = db.prepare('SELECT id, nom, categorie FROM articles WHERE id = ? AND actif = 1');
    const ins = db.prepare('INSERT INTO demandes (article_id, nom, categorie, quantite, unite, cree_le) VALUES (?, ?, ?, ?, ?, ?)');
    const t = maintenant();
    const valides = [];
    for (const l of lignes) {
      const a = art.get(Number(l.article_id));
      const q = Number(l.quantite);
      if (!a || !(q > 0 && q <= 9999) || !UNITES.includes(l.unite)) return json(res, 400, { erreur: 'Ligne invalide' });
      valides.push([a.id, a.nom, a.categorie, Math.round(q * 100) / 100, l.unite, t]);
    }
    if (!valides.length) return json(res, 400, { erreur: 'Aucun article' });
    db.exec('BEGIN');
    try { for (const v of valides) ins.run(...v); db.exec('COMMIT'); } catch (err) { db.exec('ROLLBACK'); throw err; }
    return json(res, 201, { ok: true, nombre: valides.length });
  }

  if (route === 'GET /api/demandes') {
    if (url.searchParams.get('vue') === 'historique') {
      const jours = Math.min(Math.max(Number(url.searchParams.get('jours')) || 30, 1), 365);
      const depuis = new Date(Date.now() - jours * 864e5).toISOString();
      return json(res, 200, { demandes: db.prepare(`${LIGNES_DEMANDE} WHERE statut IN ('achete','refuse') AND COALESCE(achete_le, traite_le) >= ? ORDER BY COALESCE(achete_le, traite_le) DESC`).all(depuis) });
    }
    // En cours : tout ce qui n'est pas terminé + ce qui a été traité ces 2 derniers jours (pour que la cuisine voie le suivi).
    const recent = new Date(Date.now() - 2 * 864e5).toISOString();
    return json(res, 200, { demandes: db.prepare(`${LIGNES_DEMANDE} WHERE statut IN ('attente','valide') OR COALESCE(achete_le, traite_le) >= ? ORDER BY cree_le DESC`).all(recent) });
  }

  m = url.pathname.match(/^\/api\/demandes\/(\d+)\/statut$/);
  if (m && req.method === 'POST' && patron) {
    let c; try { c = await lireJson(req); } catch { return json(res, 400, { erreur: 'Requête invalide' }); }
    const d = db.prepare('SELECT statut FROM demandes WHERE id = ?').get(Number(m[1]));
    if (!d) return json(res, 404, { erreur: 'Demande introuvable' });
    if (!TRANSITIONS[d.statut].includes(c.statut)) return json(res, 409, { erreur: 'Changement impossible' });
    const t = maintenant();
    const id = Number(m[1]);
    if (c.statut === 'attente') db.prepare('UPDATE demandes SET statut = ?, traite_le = NULL, achete_le = NULL WHERE id = ?').run(c.statut, id);
    else if (c.statut === 'achete') db.prepare('UPDATE demandes SET statut = ?, achete_le = ? WHERE id = ?').run(c.statut, t, id);
    else if (d.statut === 'achete') db.prepare('UPDATE demandes SET statut = ?, achete_le = NULL WHERE id = ?').run(c.statut, id);
    else db.prepare('UPDATE demandes SET statut = ?, traite_le = ? WHERE id = ?').run(c.statut, t, id);
    return json(res, 200, { ok: true });
  }

  return json(res, patron ? 404 : 403, { erreur: patron ? 'Introuvable' : 'Réservé au patron' });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, ENTETES); return res.end(); }
    return fichier(res, url.pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { erreur: 'Erreur serveur' });
  }
}).listen(PORT, process.env.HOST || undefined, () => console.log(`Ortam prêt sur http://localhost:${PORT}`));

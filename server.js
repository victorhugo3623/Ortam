// Ortam — version PC (Node.js 22+, sans dépendance). La logique est dans src/app.js ;
// ce fichier sert les pages du dossier public/ et garde les données dans data/ortam.db.
// La version en ligne (Cloudflare) utilise worker.js à la place de ce fichier.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { creerApi, verifierPins, ENTETES } from './src/app.js';
import { ouvrirBase } from './src/db-node.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const DATA_DIR = process.env.DATA_DIR || path.join(ICI, 'data');
const PUBLIC_DIR = path.join(ICI, 'public');

// ---------- Codes PIN ----------
const DEMO = { PIN_CUISINE: '123456', PIN_PATRON: '654321' };
for (const nom of Object.keys(DEMO)) {
  if (process.env[nom]) continue;
  if (PROD) { console.error(`${nom} manquant : définissez-le avant de lancer en production.`); process.exit(1); }
  console.warn(`⚠  ${nom} non défini : code de démonstration ${DEMO[nom]} utilisé (à ne pas garder).`);
}
const pins = { cuisine: process.env.PIN_CUISINE || DEMO.PIN_CUISINE, patron: process.env.PIN_PATRON || DEMO.PIN_PATRON };
const erreurPins = verifierPins(pins);
if (erreurPins) { console.error(`${erreurPins}.`); process.exit(1); }

fs.mkdirSync(DATA_DIR, { recursive: true });
const api = creerApi({ db: ouvrirBase(path.join(DATA_DIR, 'ortam.db')), pins, journal: (m) => console.log(m) });

// ---------- Fichiers du dossier public/ ----------
const EN_TETES = { ...ENTETES, ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
function fichier(res, url) {
  let rel;
  try { rel = url === '/' ? 'index.html' : decodeURIComponent(url).replace(/^\/+/, ''); } catch { rel = ''; }
  const chemin = path.resolve(PUBLIC_DIR, rel);
  if (!rel || !chemin.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(404, EN_TETES); return res.end(); }
  fs.readFile(chemin, (err, data) => {
    if (err) { res.writeHead(404, EN_TETES); return res.end('Introuvable'); }
    res.writeHead(200, { ...EN_TETES, 'Content-Type': TYPES[path.extname(chemin)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

function ipDe(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim();
  }
  return req.socket.remoteAddress || '?';
}

// Transforme la requête Node en Request standard pour src/app.js, puis renvoie la réponse.
async function versApi(req, res) {
  const https = PROD || (TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').startsWith('https'));
  const url = `${https ? 'https' : 'http'}://${req.headers.host || 'localhost'}${req.url}`;
  const morceaux = [];
  let taille = 0;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    for await (const c of req) { taille += c.length; if (taille > 50_000) { res.writeHead(413, EN_TETES); return res.end(); } morceaux.push(c); }
  }
  const entetes = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v != null) entetes.set(k, Array.isArray(v) ? v.join(', ') : v);
  const requete = new Request(url, { method: req.method, headers: entetes, body: morceaux.length ? Buffer.concat(morceaux) : undefined });
  const reponse = await api(requete, { ip: ipDe(req) });
  const sortie = Object.fromEntries(reponse.headers);
  if (PROD) sortie['strict-transport-security'] = 'max-age=31536000';
  res.writeHead(reponse.status, sortie);
  res.end(Buffer.from(await reponse.arrayBuffer()));
}

http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/')) return await versApi(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, EN_TETES); return res.end(); }
    return fichier(res, new URL(req.url, 'http://x').pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) { res.writeHead(500, EN_TETES); res.end(); }
  }
}).listen(PORT, process.env.HOST || undefined, () => console.log(`Ortam prêt sur http://localhost:${PORT}`));

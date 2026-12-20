// Adaptateur base de données pour Node.js (version PC) : SQLite intégré à Node (node:sqlite).
import { DatabaseSync } from 'node:sqlite';

export function ouvrirBase(fichier) {
  const db = new DatabaseSync(fichier);
  db.exec('PRAGMA journal_mode = WAL');
  const cache = new Map();
  const stmt = (sql) => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  const executer = (sql, params) => {
    const r = stmt(sql).run(...params);
    return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
  };
  return {
    async all(sql, ...params) { return stmt(sql).all(...params); },
    async first(sql, ...params) { return stmt(sql).get(...params) ?? null; },
    async run(sql, ...params) { return executer(sql, params); },
    async batch(liste) {
      db.exec('BEGIN');
      try {
        const res = liste.map(([sql, params]) => executer(sql, params));
        db.exec('COMMIT');
        return res;
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    },
    // Base créée avant l'arrivée des catégories (anciennes versions de l'application sur PC).
    async versionAncienne() { return db.prepare('PRAGMA user_version').get().user_version < 2; },
  };
}

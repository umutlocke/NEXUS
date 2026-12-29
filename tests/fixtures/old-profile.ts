import { DatabaseSync } from 'node:sqlite'

/** Artificial profile with the tables of 0.3.0, before policies, chats, tasks and notes. */
export function oldProfile(path: string) {
  const db = new DatabaseSync(path)
  db.exec(`
    CREATE TABLE runs(id TEXT PRIMARY KEY, created INTEGER, title TEXT, author TEXT,
      mode TEXT, state TEXT, error TEXT DEFAULT '');
    CREATE TABLE messages(run_id TEXT REFERENCES runs(id), sender TEXT, body TEXT, created INTEGER,
      UNIQUE(run_id,sender));
    CREATE TABLE positions(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
    CREATE TABLE agents(id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      provider TEXT NOT NULL,position TEXT REFERENCES positions(id),instructions TEXT NOT NULL);
    INSERT INTO runs VALUES('r1',1,'Alter Auftrag','codex','direct','done','');
    INSERT INTO runs VALUES('r2',2,'Unterbrochen','codex','direct','running','');
    INSERT INTO messages VALUES('r1','user','Frage',1),('r1','codex','Antwort ä 🚀',2),('r2','user','Offen',3);
    INSERT INTO positions VALUES('p','Technik');
    INSERT INTO agents VALUES('a','Atlas','codex','p','Original');
  `)
  db.close()
}

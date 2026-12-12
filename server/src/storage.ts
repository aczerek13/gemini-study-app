import fs from 'fs';
import path from 'path';
import { StudySession, UserProfile } from './types';

export const DATA_DIR = path.join(__dirname, '..', 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'db.json');

interface DatabaseSchema {
  users: Record<string, UserProfile>;
  tokens: Record<string, string>; // token -> userId
  sessions: Record<string, StudySession>;
}

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function loadDb(): DatabaseSchema {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial: DatabaseSchema = { users: {}, tokens: {}, sessions: {} };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    return JSON.parse(raw) as DatabaseSchema;
  } catch {
    return { users: {}, tokens: {}, sessions: {} };
  }
}

function saveDb(db: DatabaseSchema) {
  ensureDirs();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

export const storage = {
  findUserByGoogleSub(googleSub: string): UserProfile | undefined {
    const db = loadDb();
    return Object.values(db.users).find((u) => u.googleSub === googleSub);
  },

  getUserById(userId: string): UserProfile | undefined {
    const db = loadDb();
    return db.users[userId];
  },

  upsertUser(user: UserProfile): UserProfile {
    const db = loadDb();
    db.users[user.id] = user;
    saveDb(db);
    return user;
  },

  saveAuthToken(token: string, userId: string) {
    const db = loadDb();
    db.tokens[token] = userId;
    saveDb(db);
  },

  getUserByToken(token: string): UserProfile | undefined {
    const db = loadDb();
    const userId = db.tokens[token];
    if (!userId) return undefined;
    return db.users[userId];
  },

  revokeToken(token: string) {
    const db = loadDb();
    delete db.tokens[token];
    saveDb(db);
  },

  saveSession(session: StudySession): StudySession {
    const db = loadDb();
    db.sessions[session.id] = session;
    saveDb(db);
    return session;
  },

  getSession(sessionId: string): StudySession | undefined {
    const db = loadDb();
    return db.sessions[sessionId];
  },

  getUserSessions(userId: string): StudySession[] {
    const db = loadDb();
    return Object.values(db.sessions)
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  deleteSession(sessionId: string) {
    const db = loadDb();
    const session = db.sessions[sessionId];
    if (session?.file?.storedFileName) {
      const filePath = path.join(UPLOADS_DIR, session.file.storedFileName);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    delete db.sessions[sessionId];
    saveDb(db);
  },
};

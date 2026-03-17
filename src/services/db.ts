import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import type {
  Session,
  SearchEvent,
  DiscoveryStep,
  DiscoveryStage,
  DiscoveryData,
} from "../types/index.js";

dotenv.config();

const dbPath = process.env.DB_PATH || "./data/agent.db";
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(dbPath);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    initSchema();
  }
  return db;
}

function initSchema(): void {
  const database = db;

  database.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      message_count INTEGER DEFAULT 0,
      discovery_stage TEXT DEFAULT 'chatting',
      discovery_data TEXT DEFAULT '{}',
      matched_study_ids TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS search_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      query TEXT NOT NULL,
      matched_study_ids TEXT DEFAULT '[]',
      stage TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );

    CREATE TABLE IF NOT EXISTS discovery_steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      field TEXT NOT NULL,
      value TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );

    CREATE INDEX IF NOT EXISTS idx_search_events_session ON search_events(session_id);
    CREATE INDEX IF NOT EXISTS idx_discovery_steps_session ON discovery_steps(session_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_updated ON sessions(updated_at);
  `);
}

// --- Sessions ---

export function createSession(id: string): Session {
  const now = Date.now();
  const session: Session = {
    id,
    createdAt: now,
    updatedAt: now,
    messageCount: 0,
    discoveryStage: "chatting",
    discoveryData: {},
    matchedStudyIds: [],
  };
  getDb()
    .prepare(
      `INSERT INTO sessions (id, created_at, updated_at, message_count, discovery_stage, discovery_data, matched_study_ids)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      now,
      now,
      0,
      "chatting",
      "{}",
      "[]"
    );
  return session;
}

export function getSession(id: string): Session | undefined {
  const row = getDb()
    .prepare("SELECT * FROM sessions WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return undefined;
  return rowToSession(row);
}

export function upsertSession(session: Session): void {
  getDb()
    .prepare(
      `INSERT INTO sessions (id, created_at, updated_at, message_count, discovery_stage, discovery_data, matched_study_ids)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         updated_at = excluded.updated_at,
         message_count = excluded.message_count,
         discovery_stage = excluded.discovery_stage,
         discovery_data = excluded.discovery_data,
         matched_study_ids = excluded.matched_study_ids`
    )
    .run(
      session.id,
      session.createdAt,
      session.updatedAt,
      session.messageCount,
      session.discoveryStage,
      JSON.stringify(session.discoveryData),
      JSON.stringify(session.matchedStudyIds)
    );
}

export function incrementMessageCount(sessionId: string): void {
  getDb()
    .prepare(
      "UPDATE sessions SET message_count = message_count + 1, updated_at = ? WHERE id = ?"
    )
    .run(Date.now(), sessionId);
}

export function updateSessionStage(
  sessionId: string,
  stage: DiscoveryStage,
  discoveryData?: Partial<DiscoveryData>,
  matchedStudyIds?: string[]
): void {
  const now = Date.now();
  const current = getSession(sessionId);
  if (!current) return;

  const newData = { ...current.discoveryData, ...(discoveryData || {}) };
  const newMatches = matchedStudyIds ?? current.matchedStudyIds;

  getDb()
    .prepare(
      `UPDATE sessions SET discovery_stage = ?, discovery_data = ?, matched_study_ids = ?, updated_at = ? WHERE id = ?`
    )
    .run(stage, JSON.stringify(newData), JSON.stringify(newMatches), now, sessionId);
}

// --- Search Events ---

export function recordSearchEvent(event: Omit<SearchEvent, never>): void {
  getDb()
    .prepare(
      `INSERT INTO search_events (session_id, query, matched_study_ids, stage, timestamp)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      event.sessionId,
      event.query,
      JSON.stringify(event.matchedStudyIds),
      event.stage,
      event.timestamp
    );
}

export function getSearchEvents(sessionId: string): SearchEvent[] {
  const rows = getDb()
    .prepare("SELECT * FROM search_events WHERE session_id = ? ORDER BY timestamp ASC")
    .all(sessionId) as Record<string, unknown>[];
  return rows.map((r) => ({
    sessionId: r.session_id as string,
    query: r.query as string,
    matchedStudyIds: JSON.parse(r.matched_study_ids as string),
    stage: r.stage as DiscoveryStage,
    timestamp: r.timestamp as number,
  }));
}

// --- Discovery Steps ---

export function recordDiscoveryStep(step: DiscoveryStep): void {
  getDb()
    .prepare(
      `INSERT INTO discovery_steps (session_id, field, value, timestamp) VALUES (?, ?, ?, ?)`
    )
    .run(step.sessionId, step.field, step.value, step.timestamp);
}

export function getDiscoverySteps(sessionId: string): DiscoveryStep[] {
  const rows = getDb()
    .prepare("SELECT * FROM discovery_steps WHERE session_id = ? ORDER BY timestamp ASC")
    .all(sessionId) as Record<string, unknown>[];
  return rows.map((r) => ({
    sessionId: r.session_id as string,
    field: r.field as keyof DiscoveryData,
    value: r.value as string,
    timestamp: r.timestamp as number,
  }));
}

// --- Helpers ---

function rowToSession(row: Record<string, unknown>): Session {
  return {
    id: row.id as string,
    createdAt: row.created_at as number,
    updatedAt: row.updated_at as number,
    messageCount: row.message_count as number,
    discoveryStage: row.discovery_stage as DiscoveryStage,
    discoveryData: JSON.parse(row.discovery_data as string),
    matchedStudyIds: JSON.parse(row.matched_study_ids as string),
  };
}

// --- Analytics ---

export function getAllSessions(limit = 100): Session[] {
  const rows = getDb()
    .prepare("SELECT * FROM sessions ORDER BY updated_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map(rowToSession);
}

export function getTopSearchTerms(limit = 10): { query: string; count: number }[] {
  return getDb()
    .prepare(
      `SELECT query, COUNT(*) as count FROM search_events GROUP BY query ORDER BY count DESC LIMIT ?`
    )
    .all(limit) as { query: string; count: number }[];
}

import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function clean(params) {
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value;
  });
}

class ShimStatement {
  constructor(database, sql, params = []) {
    this.database = database;
    this.sql = sql;
    this.params = params;
  }

  bind(...params) {
    return new ShimStatement(this.database, this.sql, clean(params));
  }

  async run() {
    const result = this.database.prepare(this.sql).run(...this.params);
    return {
      success: true,
      meta: {
        changes: Number(result.changes || 0),
        last_row_id: Number(result.lastInsertRowid || 0),
      },
    };
  }

  async first(column) {
    const row = this.database.prepare(this.sql).get(...this.params);
    if (!row) return null;
    return column ? row[column] ?? null : row;
  }

  async all() {
    return {
      success: true,
      results: this.database.prepare(this.sql).all(...this.params),
      meta: { changes: 0, last_row_id: 0 },
    };
  }
}

/**
 * Minimal D1-compatible shim backed by node:sqlite. It implements exactly the
 * surface the Worker uses: prepare().bind().run/first/all and batch().
 */
export class D1Shim {
  constructor() {
    this.database = new DatabaseSync(':memory:');
    this.database.exec('PRAGMA foreign_keys = ON');
  }

  prepare(sql) {
    return new ShimStatement(this.database, sql);
  }

  async batch(statements) {
    const results = [];
    this.database.exec('BEGIN');
    try {
      for (const statement of statements) {
        results.push(await statement.run());
      }
      this.database.exec('COMMIT');
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
    return results;
  }

  exec(sql) {
    this.database.exec(sql);
  }

  close() {
    this.database.close();
  }
}

export function applyMigrations(db, root = join(process.cwd(), 'migrations')) {
  const files = readdirSync(root).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) {
    db.exec(readFileSync(join(root, file), 'utf8'));
  }
  return files;
}

export function createTestDb() {
  const db = new D1Shim();
  applyMigrations(db);
  return db;
}

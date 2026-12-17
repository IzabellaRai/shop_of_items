import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { seed } from "./seed.mjs";

function migrate(database) {
  database.exec("PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;");
  try {
    const { user_version } = database.prepare("PRAGMA user_version").get();
    if (user_version === 0) {
      database.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
      database.exec(readFileSync(new URL("./migrations/001-finished-products.sql", import.meta.url), "utf8"));
      if (database.prepare("PRAGMA foreign_key_check").get()) {
        throw new Error("Cannot migrate shop database: foreign key check failed.");
      }
      database.exec("PRAGMA user_version = 1;");
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  } finally {
    database.exec("PRAGMA foreign_keys = ON;");
  }
}

export function openDatabase(path = process.env.SHOP_DB_PATH || fileURLToPath(new URL("./data/shop.sqlite", import.meta.url))) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(path);
  try {
    database.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;");
    migrate(database);
    seed(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

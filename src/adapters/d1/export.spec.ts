import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableColumns, getTableName, is } from "drizzle-orm";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import * as schema from "../../db/schema";
import { zip } from "../system/zip";
import { D1RecordsReader, EXPORTED, LEFT_OUT } from "./export";
import { testDb } from "./testing/sqlite";

const tables = (Object.values(schema) as unknown[]).filter((t): t is SQLiteTable => is(t, SQLiteTable));

describe("the full export", () => {
  it("then every table of a company is exported or left out on purpose", () => {
    const owned = tables.filter((t) => "orgId" in getTableColumns(t)).map((t) => getTableName(t));
    const known = new Set([...Object.values(EXPORTED).map((t) => getTableName(t)), ...Object.keys(LEFT_OUT)]);
    expect(owned.filter((n) => !known.has(n))).toEqual([]);
  });

  it("then another company's records stay out", async () => {
    const t = testDb();
    for (const o of ["o1", "o2"]) {
      t.sqlite.exec(`insert into org (id, name, owner_id, created_at) values ('${o}', '${o}', 'u1', 0)`);
      t.sqlite.exec(`insert into facility (id, org_id, name, kind, created_at) values ('f-${o}', '${o}', 'Still house', 'dsp', 0)`);
    }
    expect((await new D1RecordsReader(t.db).allOf("o1")).facilities.map((f) => f.id)).toEqual(["f-o1"]);
  });
});

describe("the zip", () => {
  const dir = mkdtempSync(join(tmpdir(), "zip-"));
  it("then the system's own unzip reads it back", async () => {
    const bytes = await zip([{ name: "a.txt", text: "Kōloa rum" }, { name: "records/b.csv", text: "x,y\r\n1,2\r\n" }], new Date("2026-12-25T12:00:00Z"));
    writeFileSync(join(dir, "t.zip"), bytes);
    execFileSync("unzip", ["-tqq", join(dir, "t.zip")]);
    expect(execFileSync("unzip", ["-p", join(dir, "t.zip"), "a.txt"]).toString()).toBe("Kōloa rum");
  });
});

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

async function main() {
  const temp = await mkdtemp(path.join(os.tmpdir(), "defectai-db-"));
  const old = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `file:${path.join(temp, "test.db")}`;
  try {
    // Apply the team's existing migrations in a fresh, temporary database.
    execFileSync(process.execPath, [path.resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"], { stdio: "inherit", env: process.env });
    const { db } = await import("../src/lib/db");
    try {
      const inspection = await db.inspection.create({ data: {
        propertyName: "Database smoke test",
        defects: { create: [{ photo: "00000000-0000-0000-0000-000000000000.jpg", category: "crack", severity: "medium", title: "Test crack", description: "Test only", room: "Living room" }] },
      }, include: { defects: true } });
      assert.equal(inspection.defects.length, 1);
      const defect = inspection.defects[0];
      assert.equal(defect.status, "open");
      assert.equal((await db.inspection.findUnique({ where: { id: inspection.id }, include: { defects: true } }))?.defects[0].id, defect.id);
      const fixed = await db.defect.update({ where: { id: defect.id }, data: { status: "fixed" } });
      assert.equal(fixed.status, "fixed");
      await db.inspection.delete({ where: { id: inspection.id } });
      assert.equal(await db.defect.count({ where: { inspectionId: inspection.id } }), 0);
      console.log("Database smoke test passed: create, read, update, cascade delete.");
    } finally { await db.$disconnect(); }
  } finally {
    if (old === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = old;
    await rm(temp, { recursive: true, force: true });
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });

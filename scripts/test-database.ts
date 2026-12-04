
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

function databaseHost(url: string): string {
  return new URL(url).hostname.replace("-pooler", "");
}

async function main() {
  const testUrl = process.env.TEST_DATABASE_URL;
  const appUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;

  if (!testUrl || !appUrl || !directUrl) {
    throw new Error(
      "DATABASE_URL, DIRECT_URL and TEST_DATABASE_URL must be configured."
    );
  }

  if (!testUrl.startsWith("postgresql://")) {
    throw new Error(
      "TEST_DATABASE_URL must be a PostgreSQL connection string."
    );
  }

  // Protect the main database.
  if (
    databaseHost(testUrl) === databaseHost(appUrl) ||
    databaseHost(testUrl) === databaseHost(directUrl)
  ) {
    throw new Error(
      "Unsafe test database: use a separate Neon testing branch."
    );
  }

  const db = new PrismaClient({
    datasourceUrl: testUrl,
  });

  let inspectionId: string | undefined;

  try {
    await db.$connect();

    console.log(
      "Connected to PostgreSQL testing database."
    );

    // CREATE
    const inspection = await db.inspection.create({
      data: {
        propertyName: `Database smoke test ${randomUUID()}`,
        defects: {
          create: [
            {
              photo: "00000000-0000-0000-0000-000000000000.jpg",
              category: "crack",
              severity: "medium",
              title: "Test crack",
              description: "Test only",
              room: "Living room",
            },
          ],
        },
      },
      include: {
        defects: true,
      },
    });

    inspectionId = inspection.id;

    assert.equal(inspection.defects.length, 1);

    console.log("PASS: Create inspection and defect");

    const defect = inspection.defects[0];

    assert.equal(defect.status, "open");

    // READ
    const saved = await db.inspection.findUnique({
      where: {
        id: inspection.id,
      },
      include: {
        defects: true,
      },
    });

    assert.equal(saved?.defects[0].id, defect.id);

    console.log("PASS: Read inspection");

    // UPDATE
    const fixed = await db.defect.update({
      where: {
        id: defect.id,
      },
      data: {
        status: "fixed",
      },
    });

    assert.equal(fixed.status, "fixed");

    console.log("PASS: Update defect status");

    // DELETE
    await db.inspection.delete({
      where: {
        id: inspection.id,
      },
    });

    assert.equal(
      await db.defect.count({
        where: {
          inspectionId: inspection.id,
        },
      }),
      0
    );

    inspectionId = undefined;

    console.log("PASS: Cascade delete");

    console.log(
      "PostgreSQL database smoke test passed."
    );
  } finally {
    try {
      if (inspectionId) {
        await db.inspection.deleteMany({
          where: {
            id: inspectionId,
          },
        });
      }
    } finally {
      await db.$disconnect();
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

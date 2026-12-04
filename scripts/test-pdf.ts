import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";

async function main() {
  const temp = await mkdtemp(path.join(os.tmpdir(), "defectai-pdf-"));
  const old = process.env.UPLOAD_DIR;
  process.env.UPLOAD_DIR = temp;
  try {
    // Import after setting the isolated storage directory; never touch real photos.
    const { savePhoto } = await import("../src/lib/storage");
    const { generateInspectionPdf } = await import("../src/lib/pdf");
    const img = sharp({ create: { width: 480, height: 320, channels: 3, background: "#b9c4cd" } });
    const jpg = await savePhoto(await img.clone().jpeg().toBuffer(), "image/jpeg");
    const png = await savePhoto(await img.clone().png().toBuffer(), "image/png");
    const webp = await savePhoto(await img.clone().webp().toBuffer(), "image/webp");
    const photos = [jpg, png, webp, "00000000-0000-0000-0000-000000000000.jpg"];
    const base = { id: "demo-001", propertyName: "Sample Unit B-12-03", address: "Demo address", inspector: "Test inspector", notes: "Synthetic test data only", createdAt: new Date("2026-12-04T08:00:00Z") };
    const defects = Array.from({ length: 12 }, (_, i) => ({ id: `test-${i}`, photo: photos[i % photos.length], category: "crack", severity: ["high", "medium", "low"][i % 3], title: `Sample defect ${i + 1}`, description: i === 0 ? "Long unbroken text: " + "W".repeat(500) : "Sample observation only.", room: i < 7 ? "Living room" : "Kitchen", recommendation: "Check and repair if appropriate.", status: i % 3 ? "open" : "fixed" }));
    const bytes = await generateInspectionPdf({ ...base, defects });
    assert.equal(Buffer.from(bytes.subarray(0, 4)).toString(), "%PDF");
    assert.ok((await PDFDocument.load(bytes)).getPageCount() > 2);
    const empty = await generateInspectionPdf({ ...base, propertyName: "Sample 中文", defects: [] });
    assert.ok((await PDFDocument.load(empty)).getPageCount() >= 1);
    if (process.argv[2]) await writeFile(process.argv[2], bytes);
    console.log("PDF smoke tests passed (pagination, JPEG/PNG/WebP inputs, missing photo, empty report, non-Latin text).");
    console.log("Open the output PDF to visually check photos and layout.");
  } finally {
    if (old === undefined) delete process.env.UPLOAD_DIR; else process.env.UPLOAD_DIR = old;
    await rm(temp, { recursive: true, force: true });
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });

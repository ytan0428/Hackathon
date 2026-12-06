import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import sharp from "sharp";
import { ROOMS } from "./constants";
import { readPhoto } from "./storage";

// Matches the existing Prisma models; accepts the result of findUnique({ include: { defects: true } }).
export type ReportInspection = {
  id: string; propertyName: string; address: string | null; inspector: string | null;
  notes: string | null; createdAt: Date | string;
  defects: Array<{
    id: string; photo: string; category: string; severity: string; title: string;
    description: string; room: string; recommendation: string | null; status: string;
  }>;
};

const W = 595.28, H = 841.89, M = 42, CONTENT = W - 2 * M;
const navy = rgb(0.09, 0.20, 0.31), teal = rgb(0.04, 0.43, 0.42);
const ink = rgb(0.13, 0.18, 0.23), muted = rgb(0.32, 0.39, 0.44);
const pale = rgb(0.94, 0.96, 0.97), line = rgb(0.84, 0.88, 0.90), white = rgb(1, 1, 1);
const severityColors = { high: rgb(0.66, 0.13, 0.13), medium: rgb(0.57, 0.32, 0.03), low: rgb(0.12, 0.42, 0.25) };
const categories: Record<string, string> = {
  crack: "Crack", water_leak_stain: "Water leak or stain", hollow_or_uneven_tile: "Hollow or uneven tile",
  paint_defect: "Paint defect", door_window_issue: "Door or window issue", plumbing: "Plumbing",
  electrical: "Electrical", ceiling_defect: "Ceiling defect", flooring_defect: "Flooring defect", other: "Other",
};

export async function generateInspectionPdf(inspection: ReportInspection): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(normal.getCharacterSet());
  const supportedBold = new Set(bold.getCharacterSet());
  let replacedCharacters = false;
  // Standard fonts are adequate for English/Malay MVP reports. Never throw on unsupported glyphs.
  function clean(value: string): string {
    return Array.from(value.replace(/\r\n?/g, "\n").replace(/\t/g, " ")).map((c) => {
      if (c === "\n") return c;
      const cp = c.codePointAt(0)!;
      if (supported.has(cp) && supportedBold.has(cp)) return c;
      replacedCharacters = true;
      return "?";
    }).join("");
  }
  function wrap(value: string, font: PDFFont, size: number, width: number): string[] {
    const result: string[] = [];
    for (const paragraph of clean(value).split("\n")) {
      let current = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const candidate = current ? `${current} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= width) { current = candidate; continue; }
        if (current) result.push(current);
        current = "";
        // Also split a single long unbroken word, e.g. a unit reference.
        for (const c of word) {
          if (current && font.widthOfTextAtSize(current + c, size) > width) { result.push(current); current = ""; }
          current += c;
        }
      }
      result.push(current);
    }
    return result.length ? result : [""];
  }
  let page!: PDFPage;
  let y = 0;
  const bottom = 60;
  function text(value: string, x: number, top: number, size = 10, font = normal, color = ink) {
    if (value) page.drawText(clean(value).replace(/\n/g, " "), { x, y: top - size, size, font, color });
  }
  function rect(x: number, top: number, width: number, height: number, color: ReturnType<typeof rgb>) {
    page.drawRectangle({ x, y: top - height, width, height, color });
  }
  function rule(top: number) { page.drawLine({ start: { x: M, y: top }, end: { x: W - M, y: top }, thickness: 0.7, color: line }); }
  function newPage() {
    page = doc.addPage([W, H]);
    rect(0, H, W, 7, teal);
    text("bAIkilah", M, H - 28, 19, bold, navy);
    text("PROPERTY INSPECTION", W - M - 142, H - 34, 10, bold, muted);
    rule(H - 59);
    y = H - 75;
  }
  function ensure(height: number) { if (y - height < bottom) newPage(); }
  function block(value: string, size = 11, font = normal, color = ink, x = M, width = CONTENT) {
    for (const s of wrap(value, font, size, width)) {
      ensure(size + 5);
      text(s, x, y, size, font, color);
      y -= size + 5;
    }
  }
  function field(label: string, value: string | null) {
    if (!value) return;
    ensure(29); block(label, 9, bold, muted); block(value, 11); y -= 8;
  }
  const fixed = inspection.defects.filter((d) => d.status === "fixed").length;
  const count = (severity: string) => inspection.defects.filter((d) => d.severity === severity).length;
  doc.setTitle("bAIkilah Property Inspection Report");
  doc.setAuthor("bAIkilah");
  newPage();
  block("Property inspection report", 25, bold, navy);
  y -= 8;
  block(inspection.propertyName, 17, bold, navy);
  y -= 12;
  const date = new Date(inspection.createdAt);
  field("INSPECTION DATE (MYT)", Number.isNaN(date.getTime()) ? "Not available" : new Intl.DateTimeFormat("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" }).format(date));
  field("INSPECTION ID", inspection.id);
  field("PROPERTY ADDRESS", inspection.address);
  field("INSPECTOR", inspection.inspector);
  field("INSPECTION NOTES", inspection.notes);
  y -= 8;
  ensure(130);
  block("Defect summary", 15, bold, navy);
  const stats = [
    ["TOTAL", inspection.defects.length, navy], ["HIGH", count("high"), severityColors.high],
    ["MEDIUM", count("medium"), severityColors.medium], ["LOW", count("low"), severityColors.low],
  ] as const;
  const tileWidth = (CONTENT - 3 * 8) / 4;
  stats.forEach(([label, value, color], i) => {
    const x = M + i * (tileWidth + 8);
    rect(x, y, tileWidth, 60, pale);
    text(String(value), x + 12, y - 9, 23, bold, color);
    text(label, x + 12, y - 39, 9, bold, muted);
  });
  y -= 71;
  block(`${fixed} of ${inspection.defects.length} defects fixed | ${inspection.defects.filter((d) => d.status !== "fixed").length} open`, 11, bold, teal);
  y -= 7;
  block("This report records user-confirmed observations and AI-assisted suggestions. Severity and recommended work require professional verification where appropriate.", 10, normal, muted);

  const groups = new Map<string, ReportInspection["defects"]>();
  for (const defect of inspection.defects) {
    const room = defect.room.replace(/\s+/g, " ").trim() || "Other";
    const group = groups.get(room) ?? [];
    group.push(defect); groups.set(room, group);
  }
  const rank = (room: string) => { const i = (ROOMS as readonly string[]).indexOf(room); return i < 0 ? ROOMS.length : i; };
  const ordered = [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
  // Reuse embedded images when several defects refer to the same photograph.
  const images = new Map<string, PDFImage | null>();
  async function imageFor(filename: string) {
    if (images.has(filename)) return images.get(filename) ?? null;
    let result: PDFImage | null = null;
    try {
      const photo = await readPhoto(filename);
      if (photo) {
        // Supports JPEG, PNG, WebP, applies EXIF orientation and bounds PDF size.
        const bytes = await sharp(photo.data, { limitInputPixels: 40_000_000 })
          .rotate().resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#ffffff" }).jpeg({ quality: 80 }).toBuffer();
        result = await doc.embedJpg(bytes);
      }
    } catch { /* Missing or invalid photo must not stop the rest of the report. */ }
    images.set(filename, result);
    return result;
  }
  if (!ordered.length) { y -= 10; block("No defects recorded for this inspection.", 12, bold); }
  else newPage();
  let number = 0;
  const photoW = 166, photoH = 124, pad = 12;
  const infoX = M + pad + photoW + 14, infoW = W - M - pad - infoX;
  for (const [room, defects] of ordered) {
    const heading = (continued: boolean) => {
      const lines = wrap(`${room}${continued ? " (continued)" : ` | ${defects.length} defect(s)`}`, bold, 12, CONTENT - 20);
      const h = lines.length * 16 + 12;
      rect(M, y, CONTENT, h, navy);
      lines.forEach((s, i) => text(s, M + 10, y - 6 - i * 16, 12, bold, white));
      y -= h + 10;
    };
    let roomStarted = false;
    for (const d of defects) {
      number++;
      const compact = (value: string) => value.replace(/\s+/g, " ").trim();
      const title = wrap(`D-${String(number).padStart(3, "0")}  ${compact(d.title)}`, bold, 12, infoW);
      const meta = wrap(`${categories[d.category] ?? d.category} | ${d.severity.toUpperCase()} | ${d.status.toUpperCase().replace("_", " ")}`, bold, 9, infoW);
      const desc = wrap(compact(d.description) || "No description provided.", normal, 10, infoW);
      const recommendation = wrap(compact(d.recommendation ?? "") || "Not specified.", normal, 10, infoW);
      const textHeight = title.length * 16 + 4 + meta.length * 13 + 9 + 13 + desc.length * 14 + 8 + 13 + recommendation.length * 14;
      const cardH = Math.max(photoH + 16, textHeight) + 2 * pad;
      const headingHeight = wrap(`${room} (continued)`, bold, 12, CONTENT - 20).length * 16 + 22;
      // With the existing API field limits, one card fits a fresh A4 page.
      if (!roomStarted || y - cardH < bottom) {
        if (y - cardH - headingHeight < bottom) newPage();
        heading(roomStarted); roomStarted = true;
      }
      const top = y;
      page.drawRectangle({ x: M, y: top - cardH, width: CONTENT, height: cardH, borderColor: line, borderWidth: 0.7, color: white });
      rect(M + pad, top - pad, photoW, photoH, pale);
      const photo = await imageFor(d.photo);
      if (photo) {
        const size = photo.scale(Math.min(photoW / photo.width, photoH / photo.height));
        page.drawImage(photo, { x: M + pad + (photoW - size.width) / 2, y: top - pad - (photoH + size.height) / 2, ...size });
      } else text("Photo unavailable", M + pad + 27, top - pad - 55, 10, normal, muted);
      let t = top - pad;
      const write = (lines: string[], size: number, leading: number, font: PDFFont, color = ink) => {
        for (const s of lines) { text(s, infoX, t, size, font, color); t -= leading; }
      };
      write(title, 12, 16, bold, navy); t -= 4;
      write(meta, 9, 13, bold, severityColors[d.severity as keyof typeof severityColors] ?? muted); t -= 9;
      write(["OBSERVATION"], 9, 13, bold, muted);
      write(desc, 10, 14, normal); t -= 8;
      write(["RECOMMENDED ACTION"], 9, 13, bold, muted);
      write(recommendation, 10, 14, normal);
      y -= cardH + 13;
    }
    y -= 6;
  }
  if (replacedCharacters) { y -= 5; block("Some characters are shown as '?' because the report uses standard Latin fonts. The original text remains in the application.", 10, normal, muted); }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 47 }, end: { x: W - M, y: 47 }, color: line, thickness: 0.7 });
    p.drawText("bAIkilah | Inspection record", { x: M, y: 29, size: 9, font: normal, color: muted });
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, { x: W - M - normal.widthOfTextAtSize(label, 9), y: 29, size: 9, font: normal, color: muted });
  });
  return doc.save();
}

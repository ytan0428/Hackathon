import { analyzeImage } from "@/lib/ai";
import { handleError, jsonError } from "@/lib/http";
import { savePhoto, validateImage } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST multipart/form-data with one field: `photo` (JPEG/PNG/WebP, <= 4 MB)
 * -> { photo: "<filename>", defects: [...], aiError?: string }
 *
 * The photo is always saved. If the AI fails we still return 200 with an empty
 * `defects` list and `aiError`, so the user can fill the form in by hand
 * instead of losing the upload.
 */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("photo");
    if (!(file instanceof File)) return jsonError('Send the image in a "photo" field');

    const { buffer, mime } = await validateImage(file);
    const photo = await savePhoto(buffer, mime);

    try {
      const analysis = await analyzeImage(buffer, mime);
      return Response.json({ photo, defects: analysis.defects, provider: analysis.provider });
    } catch (err) {
      console.error("AI analysis failed:", err);
      return Response.json({
        photo,
        defects: [],
        aiError: "AI could not analyse this photo. Please fill in the details manually.",
      });
    }
  } catch (err) {
    return handleError(err);
  }
}

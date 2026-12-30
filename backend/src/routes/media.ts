import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Router } from "express";
import { Readable } from "node:stream";

export const mediaRouter = Router();

function getS3() {
  const rawEp = process.env.S3_ENDPOINT?.trim();
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
  if (!rawEp || !bucket || !accessKeyId || !secretAccessKey) return null;
  const endpoint = /^https?:\/\//i.test(rawEp) ? rawEp : `https://${rawEp}`;

  return {
    bucket,
    client: new S3Client({
      region: "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

// Stream MP3 / PDF từ Private Bucket Backblaze B2 (0đ, không cần thẻ ngân hàng!)
// Hỗ trợ HTTP Range để Safari trên iPhone tua MP3 mượt mà.
mediaRouter.get("/{*key}", async (req, res) => {
  const s3Info = getS3();
  if (!s3Info) {
    res.status(404).json({ error: "Chưa cấu hình kho S3/Backblaze B2." });
    return;
  }

  const rawParam = (req.params as { key?: string | string[] }).key;
  const key = Array.isArray(rawParam) ? rawParam.join("/") : String(rawParam || "");
  if (!key) {
    res.status(400).json({ error: "Thiếu đường dẫn file." });
    return;
  }

  try {
    const range = req.headers.range;
    const out = await s3Info.client.send(
      new GetObjectCommand({
        Bucket: s3Info.bucket,
        Key: key,
        Range: range,
      })
    );

    if (out.ContentType) res.setHeader("Content-Type", out.ContentType);
    if (out.ContentLength !== undefined) res.setHeader("Content-Length", String(out.ContentLength));
    if (out.ContentRange) res.setHeader("Content-Range", out.ContentRange);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.status(out.ContentRange ? 206 : 200);

    if (out.Body instanceof Readable) {
      out.Body.pipe(res);
    } else if (out.Body) {
      const bytes = await out.Body.transformToByteArray();
      res.end(Buffer.from(bytes));
    } else {
      res.end();
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Không tải được file từ B2.";
    res.status(404).json({ error: msg });
  }
});

import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import type { Request, Response } from 'express';
import pool from '../config/database';
import logger from '../config/logger';

/** أقصى حجم مقبول قبل التخزين (5 ميجا) — بعد التصغير بيبقى أصغر بكتير. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** يصغّر الصورة ويحفظها في جدول uploads ويرجّع رابطها /uploads/:id. */
export async function storeImage(
  buffer: Buffer,
  opts: { gymId?: string | null; maxDim: number; preferPng?: boolean },
): Promise<{ id: string; url: string; byteSize: number; mime: string }> {
  const base = sharp(buffer, { failOn: 'none' }).rotate().resize({
    width: opts.maxDim,
    height: opts.maxDim,
    fit: 'inside',
    withoutEnlargement: true,
  });
  const out = opts.preferPng
    ? await base.png({ compressionLevel: 9 }).toBuffer()
    : await base.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  const mime = opts.preferPng ? 'image/png' : 'image/jpeg';
  const id = randomUUID();
  await pool.query(
    'INSERT INTO uploads (id, gym_id, mime, byte_size, data) VALUES ($1, $2, $3, $4, $5)',
    [id, opts.gymId ?? null, mime, out.length, out],
  );
  return { id, url: `/uploads/${id}`, byteSize: out.length, mime };
}

/** GET /uploads/:id — الصورة من القاعدة مع كاش طويل (المحتوى ثابت للـid). */
export async function serveUpload(req: Request, res: Response) {
  const id = String(req.params.id || '');
  if (!UUID_RE.test(id)) { res.status(404).end(); return; }
  const { rows } = await pool.query('SELECT mime, byte_size, data FROM uploads WHERE id = $1', [id]);
  if (!rows.length) { res.status(404).end(); return; }
  res.setHeader('Content-Type', rows[0].mime);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Content-Length', String(rows[0].byte_size));
  res.end(rows[0].data);
}

/** نقل أي صورة قديمة على الـdisk إلى القاعدة — يعمل مرة عند الإقلاع ولا يضر لو المجلد فاضي. */
export async function importLegacyUploads() {
  const root = path.resolve(__dirname, '../../uploads');
  if (!fs.existsSync(root)) return;
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push(full);
    }
  };
  try {
    walk(root);
  } catch (err) {
    logger.warn(`legacy upload scan failed: ${(err as Error).message}`);
    return;
  }
  let moved = 0;
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (!/\.(jpg|jpeg|png|webp)$/.test(ext)) continue;
    try {
      await storeImage(fs.readFileSync(file), { maxDim: 1024, preferPng: ext === '.png' });
      moved += 1;
    } catch (err) {
      logger.warn(`legacy upload import failed (${path.basename(file)}): ${(err as Error).message}`);
    }
  }
  if (moved) logger.info(`imported ${moved} legacy upload(s) into the database`);
}

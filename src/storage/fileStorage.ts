import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { ValidationError } from "../utils/errors";

export interface StoredFile {
  relativePath: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

const ALLOWED_MIME = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/octet-stream",
]);
const ALLOWED_EXT = new Set([".pdf", ".txt", ".md", ".csv"]);

/**
 * Local-disk storage abstraction. The interface is intentionally cloud-ready:
 * a future S3/Azure implementation only needs to replace these three methods.
 */
export const fileStorage = {
  async save(userId: string, file: { originalName: string; mimeType: string; size: number; buffer: Buffer }): Promise<StoredFile> {
    if (file.size > env.MAX_UPLOAD_BYTES) {
      throw new ValidationError(`File exceeds the ${Math.round(env.MAX_UPLOAD_BYTES / 1024 / 1024)}MB limit`);
    }
    const ext = path.extname(file.originalName).toLowerCase();
    if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(file.mimeType)) {
      throw new ValidationError("Only PDF, TXT, MD and CSV files are supported");
    }
    const safeUserId = path.basename(userId).replace(/[^A-Za-z0-9_-]/g, "");
    const relativePath = path.join(safeUserId, `${randomUUID()}${ext}`);
    const absolute = path.resolve(env.UPLOAD_DIR, relativePath);
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, file.buffer, { flag: "wx" });
    return {
      relativePath: relativePath.replace(/\\/g, "/"),
      originalName: path.basename(file.originalName),
      mimeType: file.mimeType,
      sizeBytes: file.size,
    };
  },

  resolvePath(relativePath: string): string {
    const root = path.resolve(env.UPLOAD_DIR);
    const resolved = path.resolve(root, relativePath);
    if (!resolved.startsWith(root + path.sep)) {
      throw new ValidationError("Invalid file path");
    }
    return resolved;
  },

  async read(relativePath: string): Promise<Buffer> {
    return fs.readFile(this.resolvePath(relativePath));
  },

  async remove(relativePath: string | null): Promise<void> {
    if (!relativePath) return;
    try {
      await fs.unlink(this.resolvePath(relativePath));
    } catch {
      // Missing files are not an error for metadata cleanup.
    }
  },
};

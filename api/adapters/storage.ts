import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Where file bytes live. Metadata lives in the database. */
export interface BlobStore {
  put(key: string, content: Buffer): void;
  get(key: string): Buffer | undefined;
  delete(key: string): void;
}

const safeKey = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function checkKey(key: string): string {
  if (!safeKey.test(key) || key.includes("..")) throw new Error(`Unsafe storage key: ${key}`);
  return key;
}

/** Files on local disk, one file per key. Point DATA_DIR at a persistent volume in production. */
export function createDiskStore(dir: string): BlobStore {
  mkdirSync(dir, { recursive: true });
  return {
    put(key, content) {
      writeFileSync(join(dir, checkKey(key)), content);
    },
    get(key) {
      try {
        return readFileSync(join(dir, checkKey(key)));
      } catch {
        return undefined;
      }
    },
    delete(key) {
      rmSync(join(dir, checkKey(key)), { force: true });
    },
  };
}

export function createMemoryStore(): BlobStore {
  const blobs = new Map<string, Buffer>();
  return {
    put(key, content) {
      blobs.set(checkKey(key), Buffer.from(content));
    },
    get(key) {
      const blob = blobs.get(checkKey(key));
      return blob && Buffer.from(blob);
    },
    delete(key) {
      blobs.delete(checkKey(key));
    },
  };
}

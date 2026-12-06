import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { assetKey, remoteAssetUrl, type GameAsset } from '../../src/images/gameAsset.js';
import { writeJsonAtomically } from './xivapi.js';

const root = new URL('../../', import.meta.url);
function cacheDirectory(project: URL) { return new URL('.xivapi-images/', project); }
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
export async function readCachedImage(asset: GameAsset, project = root) {
  const cache = cacheDirectory(project);
  const receiptBytes = await optionalFile(new URL(hash(asset.path) + '.json', cache));
  if (!receiptBytes) return;
  const receipt: Receipt = JSON.parse(receiptBytes.toString());
  if (receipt.version !== asset.version || !/^[a-f0-9]{64}$/.test(receipt.digest)) return;
  return optionalFile(new URL(receipt.digest + '.png', cache));
}

type ImageMode = 'check' | 'cache' | 'vendor';
type Receipt = { version: string; digest: string };

async function optionalFile(file: URL) {
  try { return await readFile(file); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

export async function synchronizeImages(mode: ImageMode, assets: GameAsset[], project = root) {
  const cache = cacheDirectory(project);
  const publicImages = new URL('public/game-images/', project);
  const vendorFile = new URL('src/data/images/vendor.json', project);
  const paths = new Map(assets.map(asset => [assetKey(asset), asset]));
  const vendor: Record<string, string> = JSON.parse(await readFile(vendorFile, 'utf8'));
  await mkdir(cache, { recursive: true });
  if (mode === 'vendor') await mkdir(publicImages, { recursive: true });

  let downloaded = 0;
  let changed = 0;
  const pending = Array.from(paths.values()).values();
  async function sync() {
    for (const asset of pending) {
      // The receipt follows the source path across versions, including same-path art changes.
      const receiptFile = new URL(hash(asset.path) + '.json', cache);
      const receiptBytes = await optionalFile(receiptFile);
      const previous: Receipt | undefined = receiptBytes && JSON.parse(receiptBytes.toString());
      let digest = previous?.digest;
      let bytes = digest && await optionalFile(new URL(digest + '.png', cache));
      if (mode === 'check' || previous?.version !== asset.version || !bytes || hash(bytes) !== digest) {
        const r = await fetch(remoteAssetUrl(asset), { signal: AbortSignal.timeout(45_000) });
        if (!r.ok) throw new Error(`${asset.path}: HTTP ${r.status}`);
        bytes = Buffer.from(await r.arrayBuffer());
        if (!bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) throw new Error(`Invalid PNG for ${asset.path}`);
        digest = hash(bytes);
        const temporary = new URL(randomUUID() + '.tmp', cache);
        try {
          await writeFile(temporary, bytes);
          await rename(temporary, new URL(digest + '.png', cache));
        } finally { await rm(temporary, { force: true }); }
        await writeJsonAtomically(receiptFile, { version: asset.version, digest });
        downloaded++;
        if (previous && digest !== previous.digest) {
          changed++;
          console.log(`Updated image: ${asset.path}`);
        }
      }
      if (mode === 'vendor' && digest) {
        const destination = new URL(digest + '.png', publicImages);
        const existing = await optionalFile(destination);
        if (!existing || hash(existing) !== digest) {
          const tmp = new URL(randomUUID() + '.tmp', publicImages);
          try {
            await copyFile(new URL(digest + '.png', cache), tmp);
            await rename(tmp, destination);
          } finally { await rm(tmp, { force: true }); }
        }
        vendor[assetKey(asset)] = digest;
      }
    }
  }
  const results = await Promise.allSettled(Array.from({ length: 4 }, sync));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
  if (mode === 'vendor') {
    await writeJsonAtomically(vendorFile, Object.fromEntries(Object.entries(vendor).sort(([a], [b]) => a.localeCompare(b))));
  }
  return `${paths.size} unique images processed; ${downloaded} fetched, ${changed} changed since the last cache. Mode: ${mode}.`;
}

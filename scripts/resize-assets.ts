import sharp from "sharp";
import { cpSync, mkdirSync, existsSync, statSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const IMG_DIR = join(ROOT, "assets/images");
const BACKUP_DIR = join(IMG_DIR, ".original");

// Targets per Expo v54 docs
const TARGETS: Record<string, { width: number; height: number; optimizeOnly?: boolean }> = {
  "icon.png": { width: 1024, height: 1024 },
  "android-icon-foreground.png": { width: 1080, height: 1080 },
  "android-icon-background.png": { width: 1080, height: 1080 },
  "android-icon-monochrome.png": { width: 1080, height: 1080 },
  "splash-icon.png": { width: 2048, height: 2048, optimizeOnly: true },
};

const FAVICON_SIZES = [16, 32, 48, 512];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

async function createIcoFromPngs(pngBuffers: Buffer[]): Promise<Buffer> {
  // ICO with PNG embedded (Vista compatible) - works for modern browsers/OS
  const count = pngBuffers.length;
  const headerSize = 6;
  const entrySize = 16;
  const header = Buffer.alloc(headerSize + entrySize * count);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type ICO
  header.writeUInt16LE(count, 4); // count

  let offset = headerSize + entrySize * count;
  for (let i = 0; i < count; i++) {
    const buf = pngBuffers[i];
    // Need to know dimensions - parse PNG IHDR or use known sizes
    // For simplicity we derive from buffer length mapping - caller passes in order 16,32,48
    // We'll read PNG width/height from IHDR
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const entryOffset = headerSize + i * entrySize;
    header.writeUInt8(width === 256 ? 0 : width, entryOffset + 0);
    header.writeUInt8(height === 256 ? 0 : height, entryOffset + 1);
    header.writeUInt8(0, entryOffset + 2); // color palette
    header.writeUInt8(0, entryOffset + 3); // reserved
    header.writeUInt16LE(1, entryOffset + 4); // color planes (0 for PNG but 1 is also accepted)
    header.writeUInt16LE(32, entryOffset + 6); // bits per pixel
    header.writeUInt32LE(buf.length, entryOffset + 8); // size
    header.writeUInt32LE(offset, entryOffset + 12); // offset
    offset += buf.length;
  }
  return Buffer.concat([header, ...pngBuffers]);
}

async function main() {
  console.log("→ Backing up originals to assets/images/.original/");
  mkdirSync(BACKUP_DIR, { recursive: true });

  for (const file of [...Object.keys(TARGETS), "favicon.png"]) {
    const src = join(IMG_DIR, file);
    if (existsSync(src)) {
      const dest = join(BACKUP_DIR, file);
      cpSync(src, dest);
      console.log(`  backed up ${file} (${formatBytes(statSync(src).size)})`);
    }
  }

  console.log("\n→ Resizing assets with sharp...");

  for (const [file, target] of Object.entries(TARGETS)) {
    const input = join(IMG_DIR, file);
    const tmp = input + ".tmp.png";
    if (!existsSync(input)) {
      console.warn(`  skip ${file}: not found`);
      continue;
    }
    const before = statSync(input).size;
    const metaBefore = await sharp(input).metadata();

    if (target.optimizeOnly) {
      // Re-encode at same dimensions with max compression
      await sharp(input)
        .png({ compressionLevel: 9, adaptiveFiltering: true, palette: false })
        .toFile(tmp);
    } else {
      await sharp(input)
        .resize(target.width, target.height, {
          fit: "contain",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toFile(tmp);
    }
    // atomic replace
    cpSync(tmp, input);
    // remove tmp (cp leaves it)
    const { unlinkSync } = await import("fs");
    unlinkSync(tmp);

    const after = statSync(input).size;
    const metaAfter = await sharp(input).metadata();
    console.log(
      `  ${file}: ${metaBefore.width}x${metaBefore.height} (${formatBytes(before)}) → ${metaAfter.width}x${metaAfter.height} (${formatBytes(after)})`,
    );
  }

  // Favicon handling
  console.log("\n→ Generating favicon variants...");
  const faviconSrc = join(IMG_DIR, "favicon.png");
  const faviconBackup = join(BACKUP_DIR, "favicon.png");
  // Use backup as source to get original 2048 quality, fallback to current if backup missing
  const faviconInput = existsSync(faviconBackup) ? faviconBackup : faviconSrc;

  for (const size of FAVICON_SIZES) {
    const out = size === 48 ? faviconSrc : join(IMG_DIR, `favicon-${size}.png`);
    const tmp = out + ".tmp.png";
    await sharp(faviconInput)
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toFile(tmp);
    cpSync(tmp, out);
    const { unlinkSync } = await import("fs");
    unlinkSync(tmp);
    const s = statSync(out).size;
    console.log(
      `  favicon${size === 48 ? ".png" : `-${size}.png`}: ${size}x${size} (${formatBytes(s)})`,
    );
  }

  // Generate favicon.ico with 16,32,48 PNGs embedded
  console.log("\n→ Generating favicon.ico (16,32,48)...");
  const png16 = await sharp(faviconInput)
    .resize(16, 16, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const png32 = await sharp(faviconInput)
    .resize(32, 32, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const png48 = await sharp(faviconInput)
    .resize(48, 48, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const icoBuffer = await createIcoFromPngs([png16, png32, png48]);
  const icoPath = join(IMG_DIR, "favicon.ico");
  const { writeFileSync } = await import("fs");
  writeFileSync(icoPath, icoBuffer);
  console.log(`  favicon.ico: ${formatBytes(icoBuffer.length)} (contains 16,32,48 PNG)`);

  console.log("\n✓ Done. Verify with: identify assets/images/*.png assets/images/*.ico");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

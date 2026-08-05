import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/** Write-temp + rename: a process killed mid-write leaves either the old
 * file intact or the new one complete, on every OS `rename()` supports
 * atomically within the same directory (POSIX and Windows both qualify —
 * this is why the temp file must live next to the target, not in /tmp). */
export async function atomicWriteFile(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmpPath = `${path}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tmpPath, content, "utf-8");
  await rename(tmpPath, path);
}

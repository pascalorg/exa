import { constants } from "node:fs";
import { link, open, realpath, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { ensure, ExaError, MAX_BYTES } from "./contracts.js";

export async function readLocal(
  path: string,
  limit = MAX_BYTES,
  keepBOM = false,
) {
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await file.stat();
    ensure(stat.isFile() && stat.size <= limit, "invalid-file");
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(
        bytes,
        offset,
        bytes.length - offset,
      );
      if (!bytesRead) break;
      offset += bytesRead;
    }
    ensure(offset === stat.size, "file-changed");
    return new TextDecoder("utf8", { fatal: true, ignoreBOM: keepBOM }).decode(
      bytes.subarray(0, offset),
    );
  } finally {
    await file.close();
  }
}
export async function canonical(path: string) {
  const absolute = resolve(path);
  return join(await realpath(dirname(absolute)), basename(absolute));
}

// Create once. A hard link publishes the whole file or fails atomically if
// another run won the race. Never truncate an existing source or destination.
export async function publish(path: string, content: string) {
  const tmp = join(dirname(path), ".exa-" + randomUUID() + ".tmp");
  const file = await open(tmp, "wx", 0o600);
  try {
    try {
      await file.writeFile(content);
      await file.sync();
    } finally {
      await file.close();
    }
    try {
      await link(tmp, path);
      return "created";
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const existing = await readLocal(path, MAX_BYTES * 2, true).catch(() => {
        throw new ExaError("target-exists");
      });
      ensure(existing === content, "target-exists");
      return "unchanged";
    }
  } finally {
    await unlink(tmp);
  }
}

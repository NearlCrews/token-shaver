import fs from 'node:fs';
import path from 'node:path';

const MAX_SETTINGS_BYTES = 8192;

function readBounded(handle) {
  const buffer = Buffer.alloc(MAX_SETTINGS_BYTES + 1);
  let length = 0;
  while (length < buffer.length) {
    const bytesRead = fs.readSync(handle, buffer, length, buffer.length - length, null);
    if (bytesRead === 0) {
      break;
    }
    length += bytesRead;
  }
  if (length > MAX_SETTINGS_BYTES) {
    return null;
  }
  return buffer.toString('utf8', 0, length);
}

export function settingsEnabled(codexHome) {
  const target = path.join(codexHome, 'token-shaver', 'settings.json');
  let handle;
  try {
    const noFollow = fs.constants.O_NOFOLLOW ?? 0;
    handle = fs.openSync(target, fs.constants.O_RDONLY | noFollow);

    const opened = fs.fstatSync(handle);
    const named = fs.lstatSync(target);
    if (
      !opened.isFile()
      || !named.isFile()
      || named.isSymbolicLink()
      || opened.dev !== named.dev
      || opened.ino !== named.ino
      || opened.size > MAX_SETTINGS_BYTES
    ) {
      return true;
    }

    const content = readBounded(handle);
    if (content === null) {
      return true;
    }
    return JSON.parse(content).enabled !== false;
  } catch {
    return true;
  } finally {
    if (handle !== undefined) {
      fs.closeSync(handle);
    }
  }
}

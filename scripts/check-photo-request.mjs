// Generated into both websites by travel-stack-ios/packages/photo-requests-web.
// A site can check its pinned release during build without fetching any other repo.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const files = ['photos.mjs', 'jpeg.mjs', 'retry.mjs', 'controls.css'];
export const slot = /<!-- shared-photo-request ([a-f0-9]+) -->\n([\s\S]*?)    <!-- end-shared-photo-request -->/;

export function revision(form, modules) {
  return createHash('sha256').update([form, ...modules].join('\0')).digest('hex');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = name => readFile(new URL('../public/photos/' + name, import.meta.url), 'utf8');
  const page = await read(process.argv[2]);
  const match = slot.exec(page);
  if (!match || match[1] !== revision(match[2], await Promise.all(files.map(read)))) {
    throw new Error('Guest upload files differ from the pinned release. Run packages/photo-requests-web/sync.mjs in travel-stack-ios.');
  }
}

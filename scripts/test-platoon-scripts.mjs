/**
 * Platoon scripts must parse. A syntax error here hides Home, Calendar, and Locker.
 */
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'platoon-recap-shared.js',
  'platoon-mission-core.js',
  'platoon-hq-records.js',
  'platoons-v15-real.js',
  'past-mission-import.js',
  'dev-v15.5-results.js'
];
let failed = false;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], {encoding: 'utf8'});
  if (result.status !== 0) {
    failed = true;
    console.error(result.stderr || `${file} failed to parse`);
  }
}
if (failed) process.exit(1);
console.log(`All ${files.length} Platoon scripts parse.`);

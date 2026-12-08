import { validateDatabaseManifest } from "./check-database-manifest.mjs";
import { readFile, readdir, writeFile, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const databaseRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../database');
const utilities = join(databaseRoot, 'Utilities');
const output = join(utilities, 'Combined_Setup.sql');
const temporary = `${output}.tmp`;
const marker = /^-- @DEFERRED_FOREIGN_KEYS\s*\r?$/m;
const newline = '\n';
const normalize = (value) => value.replace(/\r?\n/g, newline);

try {
  await validateDatabaseManifest();
  const sequence = JSON.parse(await readFile(join(utilities, 'BuildSequence.json'), 'utf8'));
  const chunks = [(await readFile(join(utilities, 'BuildSupport', 'Preflight.sql'), 'utf8')).trimEnd()];
  for (const { folder, phase } of sequence) {
    if (!/^[A-Za-z]+$/.test(folder) || !['All', 'Main', 'Deferred'].includes(phase)) {
      throw new Error('Invalid SQL build sequence entry.');
    }
    const directory = join(databaseRoot, folder);
    const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT' && ['Types', 'Sequences'].includes(folder)) return [];
      throw error;
    });
    const files = entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.sql'))
      .map((entry) => entry.name).sort();
    if (!files.length && !['Types', 'Sequences'].includes(folder)) {
      throw new Error(`No SQL files in ${folder}.`);
    }
    for (const file of files) {
      const source = await readFile(join(directory, file), 'utf8');
      const parts = source.split(marker);
      if (parts.length > 2) throw new Error(`Duplicate foreign-key marker: ${file}`);
      if (phase === 'Deferred' && parts.length < 2) continue;
      let body = (phase === 'Main' ? parts[0] : phase === 'Deferred' ? parts[1] : source).trim();
      if (!body) continue;
      if (!/^GO\s*$/im.test(body.split(/\r?\n/).at(-1))) body += '\nGO';
      const suffix = phase === 'Deferred' ? ' (deferred foreign keys)' : '';
      chunks.push(`-- Source: ${folder}/${file}${suffix}\n${body}`);
    }
    console.log(`PASS: ${folder} [${phase}]`);
  }
  await writeFile(temporary, '\uFEFF' + chunks.map(normalize).join(newline + newline) + newline, 'utf8');
  await rename(temporary, output);
  console.log('PASS: Combined_Setup.sql rebuilt. Run only against a fresh empty database in SQLCMD mode.');
} catch (error) {
  await rm(temporary, { force: true });
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
}

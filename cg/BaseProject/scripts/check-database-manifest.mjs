import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../database');
export async function validateDatabaseManifest() {
    const manifest = JSON.parse(await readFile(join(root, 'Utilities/DatabaseManifest.json'), 'utf8'));
    const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith('.sql') && file !== join('Utilities', 'Combined_Setup.sql')).map(file => file.replaceAll('\\', '/'));
    const seen = new Set();
    const actions = { Base: 'Reuse', Integration: 'Extend', Project: 'Generate' };
    for (const entry of manifest.objects) {
        if (!files.includes(entry.file) || seen.has(entry.file) || actions[entry.scope] !== entry.generatorAction) throw new Error(`Invalid manifest entry: ${entry.file}`);
        seen.add(entry.file);
        const bytes = await readFile(join(root, entry.file));
        const source = bytes.toString('utf8');
        if (!source.includes(`-- Scope  : ${entry.scope}\n-- Module : ${entry.module}\n`)) throw new Error(`Header mismatch: ${entry.file}`);
        if (entry.scope === 'Base' && createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw new Error(`Protected Base file changed: ${entry.file}`);
        if (entry.file.startsWith('StoredProcedures/')) {
            const name = source.match(/CREATE\s+OR\s+ALTER\s+PROCEDURE\s+dbo\.(\w+)/i)?.[1];
            if (!name?.startsWith('USP_') || entry.file.split('/').at(-1).replace(/^\d+_/, '') !== `${name}.sql`) throw new Error(`Invalid procedure name: ${entry.file}`);
        }
    }
    if (files.some(file => !seen.has(file))) throw new Error('Unclassified SQL files exist.');
    console.log(`PASS: ${seen.size} classified SQL files; Base hashes and procedure names verified.`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await validateDatabaseManifest();

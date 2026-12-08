import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * scripts/verif-publication.mjs : il doit échouer sur un e-mail réel, une clé, un numéro réel, un chemin personnel,
 * un fichier d'environnement ; et passer sur du contenu fictif. On l'essaie dans de petits dépôts jetables.
 * Les « mauvaises » valeurs sont assemblées à l'exécution pour ne pas être elles-mêmes des trouvailles.
 */
const SCRIPT = path.resolve(process.cwd(), 'scripts', 'verif-publication.mjs');
const j = (...p: string[]) => p.join('');
const racines: string[] = [];

function depot(fichiers: Record<string, string>, historique = false): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'verif-pub-'));
  racines.push(dir);
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' });
  git('init', '-q');
  git('config', 'user.name', 'crm-agence');
  git('config', 'user.email', 'crm-agence@example.invalid');
  mkdirSync(path.join(dir, 'scripts'));
  copyFileSync(SCRIPT, path.join(dir, 'scripts', 'verif-publication.mjs'));
  for (const [nom, contenu] of Object.entries(fichiers)) {
    mkdirSync(path.dirname(path.join(dir, nom)), { recursive: true });
    writeFileSync(path.join(dir, nom), contenu);
  }
  git('add', '-A');
  git('commit', '-q', '-m', 'essai');
  if (historique) {
    // un e-mail réel qui n'existe que dans l'historique : retiré du dernier commit
    writeFileSync(path.join(dir, 'fuite.txt'), j('contact : jean.dupont', '@', 'gmail.com\n'));
    git('add', '-A');
    git('commit', '-q', '-m', 'fuite');
    git('rm', '-q', 'fuite.txt');
    git('commit', '-q', '-m', 'retrait');
  }
  return dir;
}
function verif(dir: string, ...args: string[]) {
  const r = spawnSync(process.execPath, [path.join(dir, 'scripts', 'verif-publication.mjs'), ...args], { cwd: dir, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

afterAll(() => {
  for (const d of racines) rmSync(d, { recursive: true, force: true });
});

describe('contrôle de publication', () => {
  it('passe sur du contenu fictif : example.*, *.invalid, numéros 01 99 00', () => {
    const d = depot({
      'README.md': 'Écrire à contact@example.com, demo@entreprise.invalid ou a@b.example.org ; appeler le 01 99 00 12 34.\n',
      'src/a.ts': "export const x = 'rien de personnel';\n",
    });
    const r = verif(d, '--fichiers');
    expect(r.out).toContain('OK');
    expect(r.code).toBe(0);
  });

  it('échoue sur un e-mail réel', () => {
    const d = depot({ 'notes.md': j('écrire à marie.durand', '@', 'orange.fr\n') });
    const r = verif(d, '--fichiers');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('e-mail');
    expect(r.out).toContain('notes.md');
  });

  it('échoue sur chaque motif de clé', () => {
    const cles: Record<string, string> = {
      'openai.txt': j('sk', '-', 'proj', '-', 'a1B2c3D4e5F6g7H8i9J0k1L2'),
      'slack.txt': j('xoxb', '-', '123456789012', '-', 'abcdefghijklmnop'),
      'github.txt': j('ghp', '_', 'abcdefghijklmnopqrstuvwxyz0123456789'),
      'aws.txt': j('AKIA', 'ABCDEFGHIJKLMNOP'),
      'pem.txt': j('-----BEGIN ', 'PRIVATE KEY-----'),
    };
    for (const [nom, valeur] of Object.entries(cles)) {
      const d = depot({ [nom]: `${valeur}\n` });
      const r = verif(d, '--fichiers');
      expect(r.code, nom).not.toBe(0);
      expect(r.out, nom).toContain('clé');
    }
  });

  it('échoue sur un fichier d’environnement suivi et sur un chemin personnel', () => {
    const d = depot({ '.env.local': 'A=1\n', 'doc.md': j('ouvrir C:', '\\', 'Users', '\\', 'jean', '\\Bureau\n') });
    const r = verif(d, '--fichiers');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('fichier interdit');
    expect(r.out).toContain('chemin');
  });

  it('lit aussi l’historique : un e-mail réel retiré du dernier commit fait échouer, --fichiers passe', () => {
    const d = depot({ 'a.md': 'rien\n' }, true);
    expect(verif(d, '--fichiers').code).toBe(0);
    const r = verif(d);
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('e-mail');
  });

  it('accepte l’identité de commit fictive du dépôt', () => {
    const d = depot({ 'a.md': 'rien\n' });
    const r = verif(d);
    expect(r.code).toBe(0);
    expect(r.out).toContain('crm-agence@example.invalid');
  });
});

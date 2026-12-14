import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { loadPersonaRegistry } from '../src/core/personas.js';

// summit-mcp ships no persona packages. These tests build fixture packages
// in a temporary directory and load them through COUNCIL_PERSONAS_DIR,
// exercising the same loader contract users rely on for their own packages.

type FixtureEntry = {
  id: string; name: string; description: string; tags: string[];
  blind_spot: string; verification_note: string;
};

const entry = (id: string): FixtureEntry => ({
  id,
  name: `Persona ${id}`,
  description: `Fictional test persona ${id}.`,
  tags: ['testing'],
  blind_spot: `Blind spot of ${id}.`,
  verification_note: `Verification note of ${id}.`,
});

function writePackage(directory: string, id: string, files: Record<string, string> = {}) {
  const packageDir = join(directory, id);
  mkdirSync(join(packageDir, 'references'), { recursive: true });
  writeFileSync(join(packageDir, 'FIDELITY.md'), files.fidelity ?? `Fidelity of ${id}.\n`);
  writeFileSync(join(packageDir, 'SKILL.md'), files.skill ?? `Skill of ${id}.\n`);
  writeFileSync(join(packageDir, 'references', 'casebook.md'), files.casebook ?? `Casebook of ${id}.\n`);
  writeFileSync(join(packageDir, 'references', 'voice.md'), files.voice ?? `Voice of ${id}.\n`);
}

function fixtureDirectory(ids: string[]): string {
  const directory = mkdtempSync(join(tmpdir(), 'summit-mcp-personas-test-'));
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify(ids.map(entry)));
  for (const id of ids) writePackage(directory, id);
  return directory;
}

test('loads persona packages from COUNCIL_PERSONAS_DIR with their files', () => {
  const directory = fixtureDirectory(['alpha', 'beta']);
  try {
    vi.stubEnv('COUNCIL_PERSONAS_DIR', directory);
    const registry = loadPersonaRegistry();

    expect([...registry.keys()]).toEqual(['alpha', 'beta']);
    expect(registry.get('alpha')).toMatchObject({
      name: 'Persona alpha',
      blind_spot: 'Blind spot of alpha.',
      verification_note: 'Verification note of alpha.',
      skill: expect.stringContaining('Skill of alpha.'),
      casebook: expect.stringContaining('Casebook of alpha.'),
      voice: expect.stringContaining('Voice of alpha.'),
    });
  } finally {
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('logs each skipped package without hiding valid seats', () => {
  const directory = fixtureDirectory(['alpha', 'beta', 'gamma']);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    vi.stubEnv('COUNCIL_PERSONAS_DIR', directory);
    rmSync(join(directory, 'beta', 'references', 'casebook.md'));
    writeFileSync(join(directory, 'gamma', 'SKILL.md'), '');

    const registry = loadPersonaRegistry();

    expect([...registry.keys()]).toEqual(['alpha']);
    expect(log.mock.calls.flat().join(' ')).toContain('beta');
    expect(log.mock.calls.flat().join(' ')).toContain('gamma');
  } finally {
    vi.unstubAllEnvs();
    log.mockRestore();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('returns an empty registry when the personas directory has no manifest', () => {
  const directory = mkdtempSync(join(tmpdir(), 'summit-mcp-personas-empty-'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    // This is the shipped default: no bundled packages, so a missing
    // directory or manifest yields zero personas rather than an error.
    expect(loadPersonaRegistry(directory).size).toBe(0);
    expect(loadPersonaRegistry(join(directory, 'does-not-exist')).size).toBe(0);
  } finally {
    log.mockRestore();
    rmSync(directory, { recursive: true, force: true });
  }
});

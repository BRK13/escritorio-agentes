import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({
  window: { showInformationMessage: vi.fn() },
  workspace: { getConfiguration: vi.fn(() => ({ get: vi.fn() })) },
}));

import { AgentStateStore } from '../src/agentStateStore.js';
import { setHookProvider, startExternalSessionScanning } from '../src/fileWatcher.js';
import { PathSet } from '../src/pathKey.js';
import { claudeProvider } from '../src/providers/hook/claude/claude.js';
import { lerRaizes } from '../src/providers/hook/claude/sessionRoots.js';

const DEFAULT = [{ caminho: path.join(os.homedir(), '.claude', 'projects'), rotulo: '' }];

describe('lerRaizes', () => {
  it('unset or empty falls back to ~/.claude/projects, no label', () => {
    expect(lerRaizes({})).toEqual(DEFAULT);
    expect(lerRaizes({ PIXEL_AGENTS_CLAUDE_ROOTS: '' })).toEqual(DEFAULT);
  });

  it('parses three labeled roots', () => {
    expect(
      lerRaizes({
        PIXEL_AGENTS_CLAUDE_ROOTS:
          'Chefe=/home/orq/.claude-reserva/projects:Conta 1=/home/claude/.claude-1/projects:Conta 2=/x/p',
      }),
    ).toEqual([
      { caminho: '/home/orq/.claude-reserva/projects', rotulo: 'Chefe' },
      { caminho: '/home/claude/.claude-1/projects', rotulo: 'Conta 1' },
      { caminho: '/x/p', rotulo: 'Conta 2' },
    ]);
  });

  it('ignores entries without "=" and splits on the first "=" only', () => {
    expect(lerRaizes({ PIXEL_AGENTS_CLAUDE_ROOTS: 'semigual:A=/a=b:/solto:B=/b' })).toEqual([
      { caminho: '/a=b', rotulo: 'A' },
      { caminho: '/b', rotulo: 'B' },
    ]);
  });

  it('only invalid entries falls back to the default', () => {
    expect(lerRaizes({ PIXEL_AGENTS_CLAUDE_ROOTS: 'abc:def' })).toEqual(DEFAULT);
  });
});

describe('global scan with several labeled roots', () => {
  let tmp: string;
  let rootA: string;
  let rootB: string;
  const saved = process.env.PIXEL_AGENTS_CLAUDE_ROOTS;

  function session(root: string, dir: string, name: string): string {
    const d = path.join(root, dir);
    fs.mkdirSync(d, { recursive: true });
    const f = path.join(d, name);
    fs.writeFileSync(f, '{"type":"assistant"}\n'.padEnd(4096, ' ') + '\n');
    return f;
  }

  function scanOnce(agents: AgentStateStore): void {
    vi.useFakeTimers();
    const timer = startExternalSessionScanning(
      tmp,
      new PathSet(),
      { current: 1 },
      agents,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      () => {},
      { current: true },
      { current: false },
    );
    vi.advanceTimersByTime(60_000);
    clearInterval(timer);
    vi.useRealTimers();
  }

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'roots-test-'));
    rootA = path.join(tmp, 'a', 'projects');
    rootB = path.join(tmp, 'b', 'projects');
    setHookProvider(claudeProvider);
  });

  afterEach(() => {
    if (saved === undefined) delete process.env.PIXEL_AGENTS_CLAUDE_ROOTS;
    else process.env.PIXEL_AGENTS_CLAUDE_ROOTS = saved;
    vi.useRealTimers();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('getAllSessionRoots returns the paths from the env var', () => {
    process.env.PIXEL_AGENTS_CLAUDE_ROOTS = `A=${rootA}:B=${rootB}`;
    expect(claudeProvider.getAllSessionRoots?.()).toEqual([rootA, rootB]);
  });

  it('two roots with the same dirName give two distinct labeled agents; missing root is ignored', () => {
    process.env.PIXEL_AGENTS_CLAUDE_ROOTS = `Chefe=${rootA}:Conta 1=${rootB}:Fantasma=${path.join(tmp, 'nada')}`;
    session(rootA, '-home-claude-proj', 'same-name.jsonl');
    session(rootB, '-home-claude-proj', 'same-name.jsonl');
    const agents = new AgentStateStore();
    expect(() => scanOnce(agents)).not.toThrow();
    const found = [...agents.values()];
    expect(found).toHaveLength(2);
    expect(found.map((a) => a.directoryName).sort()).toEqual(['Chefe', 'Conta 1']);
    expect(new Set(found.map((a) => a.jsonlFile)).size).toBe(2);
  });

  it('without a label keeps the current directory-name behavior', () => {
    delete process.env.PIXEL_AGENTS_CLAUDE_ROOTS;
    // default root lives under the isolated $HOME
    const root = path.join(os.homedir(), '.claude', 'projects');
    session(root, '-home-claude-proj', 's.jsonl');
    const agents = new AgentStateStore();
    scanOnce(agents);
    expect([...agents.values()].map((a) => a.directoryName)).toEqual(['proj']);
    fs.rmSync(path.join(os.homedir(), '.claude'), { recursive: true, force: true });
  });
});

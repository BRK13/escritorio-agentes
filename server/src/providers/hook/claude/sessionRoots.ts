import * as os from 'os';
import * as path from 'path';

export interface SessionRoot {
  caminho: string;
  rotulo: string;
}

export const CLAUDE_ROOTS_ENV = 'PIXEL_AGENTS_CLAUDE_ROOTS';

function expandHome(p: string): string {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return p;
}

/**
 * Session roots from PIXEL_AGENTS_CLAUDE_ROOTS="Label=/path:Label 2=/path2".
 * Entries are split on ':' (Linux target; a Windows drive letter "C:\..." would be
 * split, so Windows paths are not supported here). The first '=' separates label
 * from path; entries without '=' or with an empty path are ignored. Unset or
 * empty (or no valid entry) falls back to ~/.claude/projects with no label.
 */
export function lerRaizes(env: NodeJS.ProcessEnv): SessionRoot[] {
  const raw = env[CLAUDE_ROOTS_ENV];
  const roots: SessionRoot[] = [];
  for (const entry of (raw ?? '').split(':')) {
    const eq = entry.indexOf('=');
    if (eq < 0) continue;
    const caminho = expandHome(entry.slice(eq + 1).trim());
    if (!caminho) continue;
    roots.push({ caminho, rotulo: entry.slice(0, eq).trim() });
  }
  if (roots.length > 0) return roots;
  return [{ caminho: path.join(os.homedir(), '.claude', 'projects'), rotulo: '' }];
}

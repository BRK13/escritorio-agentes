import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import { CliArgsError, parseArgs } from '../src/cli.js';

let tmpBase: string;

vi.mock('os', async () => {
  const actual = await vi.importActual<typeof import('os')>('os');
  return { ...actual, homedir: () => tmpBase };
});

const { PixelAgentsServer } = await import('../src/server.js');
const { AgentStateStore } = await import('../src/agentStateStore.js');
const { normalizeBasePath, stripBasePath } = await import('../src/httpServer.js');

const INDEX_HTML =
  '<!doctype html><script type="module" src="./assets/index-abc.js"></script>' +
  '<link rel="stylesheet" href="./assets/index-abc.css">';

describe('base path (--base-path / PIXEL_AGENTS_BASE_PATH)', () => {
  let server: InstanceType<typeof PixelAgentsServer>;
  let staticDir: string;
  const sockets: WebSocket[] = [];

  beforeEach(() => {
    tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-base-test-'));
    fs.mkdirSync(path.join(tmpBase, '.pixel-agents'), { recursive: true });
    staticDir = path.join(tmpBase, 'webview');
    fs.mkdirSync(path.join(staticDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'index.html'), INDEX_HTML);
    fs.writeFileSync(path.join(staticDir, 'assets', 'index-abc.js'), 'console.log(1)');
    server = new PixelAgentsServer();
  });

  afterEach(() => {
    for (const s of sockets) s.terminate();
    sockets.length = 0;
    server.stop();
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  async function start(basePath?: string): Promise<string> {
    const config = await server.start({
      embedded: false,
      store: new AgentStateStore(),
      staticDir,
      basePath,
    });
    return `127.0.0.1:${config.port.toString()}`;
  }

  function openWs(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      const socket = new WebSocket(url);
      sockets.push(socket);
      const timer = setTimeout(() => resolve(false), 3_000);
      socket.on('open', () => {
        clearTimeout(timer);
        resolve(true);
      });
      socket.on('error', () => {
        clearTimeout(timer);
        resolve(false);
      });
    });
  }

  it('serves the SPA, assets, health and WS under the prefix', async () => {
    const host = await start('/escritorio');

    const html = await fetch(`http://${host}/escritorio/`);
    expect(html.status).toBe(200);
    const body = await html.text();
    expect(body).toContain('./assets/index-abc.js');
    // Relative refs resolve under the prefix, and the file is really there.
    const asset = new URL('./assets/index-abc.js', `http://${host}/escritorio/`);
    expect(asset.pathname).toBe('/escritorio/assets/index-abc.js');
    expect((await fetch(asset)).status).toBe(200);

    const health = await fetch(`http://${host}/escritorio/api/health`);
    expect(health.status).toBe(200);
    expect(((await health.json()) as { status: string }).status).toBe('ok');

    expect(await openWs(`ws://${host}/escritorio/ws`)).toBe(true);
  });

  it('redirects /escritorio to /escritorio/ keeping the query', async () => {
    const host = await start('/escritorio');
    const res = await fetch(`http://${host}/escritorio?token=x`, { redirect: 'manual' });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/escritorio/?token=x');
  });

  it('without the flag nothing changes', async () => {
    const host = await start();
    expect((await fetch(`http://${host}/`)).status).toBe(200);
    expect((await fetch(`http://${host}/api/health`)).status).toBe(200);
    expect(await openWs(`ws://${host}/ws`)).toBe(true);
    // The prefix is not special: it falls to the SPA history fallback, and
    // /escritorio/api/health is not the health route.
    const res = await fetch(`http://${host}/escritorio/api/health`);
    expect(res.headers.get('content-type') ?? '').not.toContain('application/json');
  });

  it('normalizes and strips prefixes', () => {
    expect(normalizeBasePath('/escritorio/')).toBe('/escritorio');
    expect(normalizeBasePath('escritorio')).toBe('/escritorio');
    expect(normalizeBasePath('/')).toBe('');
    expect(normalizeBasePath(undefined)).toBe('');
    expect(stripBasePath('/escritorio/ws?token=a', '/escritorio')).toBe('/ws?token=a');
    expect(stripBasePath('/escritorio', '/escritorio')).toBe('/');
    expect(stripBasePath('/escritoriox/a', '/escritorio')).toBe('/escritoriox/a');
    expect(stripBasePath('/api/health', '/escritorio')).toBe('/api/health');
  });
});

describe('parseArgs base path', () => {
  it('reads --base-path, falls back to the env, defaults to empty', () => {
    expect(parseArgs([], {}).basePath).toBe('');
    expect(parseArgs([], { PIXEL_AGENTS_BASE_PATH: '/escritorio/' }).basePath).toBe('/escritorio');
    expect(parseArgs(['--base-path', 'escritorio'], {}).basePath).toBe('/escritorio');
    expect(parseArgs(['--base-path', '/a'], { PIXEL_AGENTS_BASE_PATH: '/b' }).basePath).toBe('/a');
    expect(() => parseArgs(['--base-path'], {})).toThrow(CliArgsError);
  });
});

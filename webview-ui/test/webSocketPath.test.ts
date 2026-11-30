import { expect, test } from 'vitest';

import { pageRelativePath, webSocketPath } from '../src/transport/webSocketPath.js';

test('webSocketPath follows the directory the SPA is served from', () => {
  expect(webSocketPath('/')).toBe('/ws');
  expect(webSocketPath('/index.html')).toBe('/ws');
  expect(webSocketPath('/escritorio/')).toBe('/escritorio/ws');
  expect(webSocketPath('/escritorio/index.html')).toBe('/escritorio/ws');
});

test('pageRelativePath prefixes terminal paths with the page directory', () => {
  expect(pageRelativePath('/', '/terminal/3')).toBe('/terminal/3');
  expect(pageRelativePath('/escritorio/', '/terminal/3')).toBe('/escritorio/terminal/3');
  expect(pageRelativePath('/escritorio/index.html', '/terminal/3')).toBe('/escritorio/terminal/3');
});

import { expect, test } from 'vitest';

import { webSocketPath } from '../src/transport/webSocketPath.js';

test('webSocketPath follows the directory the SPA is served from', () => {
  expect(webSocketPath('/')).toBe('/ws');
  expect(webSocketPath('/index.html')).toBe('/ws');
  expect(webSocketPath('/escritorio/')).toBe('/escritorio/ws');
  expect(webSocketPath('/escritorio/index.html')).toBe('/escritorio/ws');
});

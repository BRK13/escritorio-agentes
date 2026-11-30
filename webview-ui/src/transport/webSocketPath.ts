/**
 * Path of the WebSocket endpoint, relative to the directory the SPA was served
 * from: '/' -> '/ws', '/escritorio/' -> '/escritorio/ws'. The build uses a
 * relative base ('./'), so the same bundle works at the root or behind a proxy
 * that mounts it under a prefix (server --base-path).
 */
export function webSocketPath(pathname: string): string {
  return `${pathname.replace(/[^/]*$/, '')}ws`;
}

/**
 * Node's child_process IPC channel is described by `NODE_CHANNEL_FD` (and
 * optionally `NODE_CHANNEL_DEBUG`) in the environment. When a child process is
 * spawned from a Node worker that itself has an IPC channel — Vitest test
 * workers, Electron utility processes — inheriting those variables makes the
 * child attach to the parent's channel. When the child exits, the channel is
 * closed and the parent crashes with ERR_IPC_CHANNEL_CLOSED.
 *
 * Desktop-managed processes are plain servers, never IPC peers, so strip these
 * variables before every spawn.
 */
export function withoutNodeIpcEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const childEnv: NodeJS.ProcessEnv = { ...env };
  delete childEnv.NODE_CHANNEL_FD;
  delete childEnv.NODE_CHANNEL_DEBUG;
  return childEnv;
}

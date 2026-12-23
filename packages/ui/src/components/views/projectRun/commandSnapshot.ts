import type { TerminalAPI, TerminalStreamEvent } from '@/lib/api/types';

export async function commandSnapshot(terminal: Pick<TerminalAPI, 'connect'>, cwd: string, sessionId: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(3000)]);
  let subscription: ReturnType<TerminalAPI['connect']> | undefined;
  try {
    return await new Promise<TerminalStreamEvent | undefined>((resolve) => {
      const fallback = () => resolve(undefined);
      timeout.onabort = fallback;
      subscription = terminal.connect(sessionId, {
        onEvent(event) {
          if (event.type === 'snapshot') resolve(event.mode === 'command' ? event : undefined);
          else if (event.type === 'reconnecting') fallback();
        },
        onError: fallback,
      }, cwd);
    });
  } catch {
    return undefined;
  } finally {
    timeout.onabort = null;
    subscription?.close();
  }
}

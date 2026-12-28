export interface EventHub<T> {
  emit(value: T): void;
  subscribe(handler: (value: T) => void): () => void;
}

/**
 * Hands events of the core to the interface as the desktop's IPC does: every subscriber gets its
 * own copy, after the code that sent it has finished. The core changes its objects in place, so
 * sharing them would hide those changes from the interface.
 */
export function createEventHub<T>(name: string): EventHub<T> {
  const handlers = new Set<{ run: (value: T) => void }>();

  return {
    emit(value) {
      const copies = [...handlers].map((handler) => ({ handler, copy: structuredClone(value) }));
      queueMicrotask(() => {
        for (const { handler, copy } of copies) {
          if (!handlers.has(handler)) continue;
          try {
            handler.run(copy);
          } catch (error) {
            console.error(`[BitButler][mobile] A handler of '${name}' failed.`, error);
          }
        }
      });
    },
    subscribe(run) {
      const handler = { run };
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
  };
}

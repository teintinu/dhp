export interface Command { type: string }
export interface Query { type: string }
export interface Event { type: string }

export interface Bus {
  send(command: Command): Promise<void>
  ask<TResult>(query: Query): Promise<TResult>
  publish(event: Event): Promise<void>
  subscribe(type: string, handler: (event: Event) => Promise<void>): () => void
}

export function createBus(): Bus {
  const handlers = new Map<string, Set<(event: Event) => Promise<void>>>()
  const sent: Command[] = []
  return {
    async send(command) { sent.push(command) },
    async ask<TResult>() { return undefined as TResult },
    async publish(event) {
      for (const handler of handlers.get(event.type) ?? []) await handler(event)
    },
    subscribe(type, handler) {
      const set = handlers.get(type) ?? new Set()
      set.add(handler)
      handlers.set(type, set)
      return () => set.delete(handler)
    },
  }
}

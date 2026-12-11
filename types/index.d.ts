export type Task = { id: string; label: string; isDone: boolean }

/** A session the mod has seen: its id, first prompt, folder and last activity (ms). */
export type Recent = { id: string; title: string; cwd: string; at: number }

declare module 'claude-code' {
  interface PluginState {
    'sun-devil': { tasks: Shaped<Task[]>; recent: Shaped<Recent[]> }
  }
}

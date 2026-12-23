/**
 * Dev-gated debug logger.
 *
 * Wraps console output so informational logs are silent in production builds.
 * Only active when `import.meta.env.DEV` is true (Vite dev mode).
 */
export const debugLog = {
  info(message: string, ...args: unknown[]): void {
    if (import.meta.env.DEV) {
      console.info(message, ...args)
    }
  },
  warn(message: string, ...args: unknown[]): void {
    if (import.meta.env.DEV) {
      console.warn(message, ...args)
    }
  },
}

import { debugLog } from '../../../shared/lib/debugLog'

/**
 * Shared logger for editor filesystem-sync events.
 *
 * Centralizes the `[editor-sync]` prefix so it is not duplicated
 * across composables. Callers pass an event name and a detail object.
 * Logs are dev-gated via debugLog.
 */
export function logEditorSync(event: string, detail: Record<string, unknown>) {
  debugLog.info('[editor-sync]', event, detail)
}

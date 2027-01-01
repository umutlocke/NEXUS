import type { Local } from './models'

/** Existing bound for model identifiers in profiles, forms and IPC. */
export const LOCAL_MODEL_MAX_LENGTH = 100

// LM Studio: optional publisher/model, optional @variant and :instance suffix. No path segments.
const studioPattern =
  /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)?(?:@[A-Za-z0-9][A-Za-z0-9._-]*)?(?::[A-Za-z0-9][A-Za-z0-9._-]*)?$/

// Ollama: optional host/namespace, model, optional :tag and @sha256:<64 hex> digest.
const ollamaPattern =
  /^(?:[A-Za-z0-9_][A-Za-z0-9_.:-]*\/)?(?:[A-Za-z0-9_][A-Za-z0-9_-]*\/)?[A-Za-z0-9_][A-Za-z0-9_.-]*(?::[A-Za-z0-9_][A-Za-z0-9_.-]*)?(?:@sha256:[A-Fa-f0-9]{64})?$/

/**
 * Checks a model identifier against the documented local service format.
 * Only printable ASCII from the service-specific grammar is accepted. Paths, control characters,
 * whitespace, Unicode lookalikes and cloud identifiers remain excluded.
 */
export function validLocalModelId(provider: Local, value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > LOCAL_MODEL_MAX_LENGTH ||
    /cloud/i.test(value)
  )
    return false
  return provider === 'studio' ? studioPattern.test(value) : ollamaPattern.test(value)
}

const URL_WITH_CREDENTIALS = /\b([a-z][a-z0-9+.-]*):\/\/[^\s"'/@]+@[^\s"']+/gi;
const CIPHERTEXT = /\b[0-9a-f]{32}:[A-Za-z0-9+/=]{16,}/g;
const JSON_WEB_TOKEN = /\beyJ[\w-]+\.[\w-]+(?:\.[\w-]+)?/g;
const LONG_TOKEN = /\b[\w-]{60,}\b/g;

/**
 * Removes credentials from text that is about to be printed or written to a report:
 * URLs with a user part, Ductape ciphertext, JWTs and other long tokens.
 *
 * @param text - The text to clean.
 * @returns The text with every match replaced by a marker.
 */
export function redact(text: string): string {
  return text
    .replace(URL_WITH_CREDENTIALS, '$1://[redacted]')
    .replace(CIPHERTEXT, '[ciphertext]')
    .replace(JSON_WEB_TOKEN, '[jwt]')
    .replace(LONG_TOKEN, '[token]');
}

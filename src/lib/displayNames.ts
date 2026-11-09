/**
 * Display name utilities: Convert "Avaahan" to "Avahaan" for UI display only.
 * This keeps all source files unchanged while showing the correct branding.
 */

export function toDisplayName(text: string): string {
  if (!text) return text;
  return text.replace(/Avaahan/g, "Avahaan").replace(/avaahan/g, "avahaan");
}

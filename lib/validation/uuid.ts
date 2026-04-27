// Accept any PostgreSQL UUID lexical form. Some seeded records use UUID-shaped
// identifiers that do not encode a specific RFC version nibble, and Postgres
// still stores them in uuid columns successfully.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeUuidInput(
  value: string | null | undefined,
): string | null {
  const normalized = value?.trim() ?? '';
  return normalized ? normalized : null;
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

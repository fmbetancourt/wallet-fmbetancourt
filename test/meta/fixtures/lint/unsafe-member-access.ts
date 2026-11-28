// Fixture: must trigger @typescript-eslint/no-unsafe-member-access.
export function read(input: unknown): unknown {
  const loose = JSON.parse(String(input));
  return loose.field;
}

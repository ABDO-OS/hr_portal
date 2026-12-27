export function decimalValue(input: string, min: number, max: number) {
  if (!/^-?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/u.test(input.trim())) return null;
  const value = Number(input);
  return value >= min && value <= max ? value : null;
}

export function isDateOnly(input: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(input) || input.startsWith("0000")) return false;
  const date = new Date(`${input}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === input;
}

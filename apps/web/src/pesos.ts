export function pesosToCents(value: string) {
  const trimmed = value.trim().replace(/\s/g, '');
  if (!trimmed) return undefined;
  const match = trimmed.match(/^(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/);
  if (!match?.[1]) return undefined;
  const whole = Number(match[1].replace(/\./g, ''));
  const fraction = match[2] ? Number(match[2].padEnd(2, '0')) : 0;
  const cents = whole * 100 + fraction;
  return cents > 0 ? cents : undefined;
}

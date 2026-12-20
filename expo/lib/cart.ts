export type Line = { id: string; size: string; quantity: number };
export function changeCart(lines: Line[], id: string, size: string, delta: number, stock: number) {
  const same = (l: Line) => l.id === id && l.size === size;
  const existing = lines.find(same);
  const quantity = (existing?.quantity ?? 0) + delta;
  const others = lines.filter((l) => l.id === id && !same(l)).reduce((n, l) => n + l.quantity, 0);
  if (!Number.isInteger(quantity) || quantity > 20 || (delta > 0 && others + quantity > stock))
    return lines;
  if (quantity <= 0) return lines.filter((l) => !same(l));
  return existing
    ? lines.map((l) => (same(l) ? { ...l, quantity } : l))
    : [...lines, { id, size, quantity }];
}

// ── Comanda da cozinha (mesmo layout da PonteImpressora.java) ───────────────
type PrintItem = {
  name?: unknown;
  quantity?: unknown;
  notes?: unknown;
  category?: unknown;
};
export type PrintOrder = {
  orderId?: unknown;
  orderLabel?: unknown;
  tableLabel?: unknown;
  observation?: unknown;
  printedAt?: unknown;
  items?: unknown;
};

/** Texto do cliente sem bytes de controle (evita injetar comandos ESC/POS). */
export function sanitizeKitchenText(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value)
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ")
    .replace(/[^ -~ -ÿ]/gu, "?")
    .trim();
}

function nowLabel(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function buildKitchenTicket(order: PrintOrder): Buffer {
  const clean = sanitizeKitchenText;
  const parts: Buffer[] = [];
  const raw = (...bytes: number[]) => parts.push(Buffer.from(bytes));
  const line = (text: string) => parts.push(Buffer.from(`${text}\n`, "latin1"));

  raw(0x1b, 0x40); // ESC @  reset
  raw(0x1b, 0x74, 0x10); // ESC t 16  WPC1252
  raw(0x1b, 0x61, 0x01); // centralizar
  raw(0x1d, 0x21, 0x11); // fonte grande
  line("iServi");
  raw(0x1d, 0x21, 0x00); // fonte normal
  raw(0x1b, 0x61, 0x00); // esquerda

  // O painel já manda "#27"; a versão Java imprimia "##27".
  line(
    `Pedido #${(clean(order.orderLabel) || clean(order.orderId)).replace(/^#/, "")}`,
  );
  const table = clean(order.tableLabel);
  if (table) line(`Mesa: ${table}`);
  line(`Data: ${clean(order.printedAt) || nowLabel()}`);
  line("---------------------");

  const items: PrintItem[] = Array.isArray(order.items) ? order.items : [];
  const totals = new Map<string, number>();
  for (const item of items) {
    const quantity = Number.isInteger(item.quantity)
      ? (item.quantity as number)
      : 0;
    line(`${quantity}x ${clean(item.name)}`);
    const notes = clean(item.notes);
    if (notes) line(`   obs: ${notes}`);
    const category = clean(item.category) || "Outros";
    totals.set(category, (totals.get(category) ?? 0) + quantity);
  }
  line("---------------------");
  if (totals.size > 0) {
    for (const [category, total] of totals) line(`${category}: ${total}`);
    line("---------------------");
  }
  const observation = clean(order.observation);
  if (observation) line(`Obs geral: ${observation}`);

  parts.push(Buffer.from("\n\n\n\n\n"));
  raw(0x1d, 0x56, 0x42, 0x00); // corte parcial
  return Buffer.concat(parts);
}

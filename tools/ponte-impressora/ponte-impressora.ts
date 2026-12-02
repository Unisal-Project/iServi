/**
 * Ponte de impressão em TypeScript: substitui a PonteImpressora.java sem exigir
 * Java. Roda no computador onde a impressora térmica está ligada (USB) e
 * imprime pelo CUPS em modo raw (`lp -o raw`).
 *
 *   - TCP 9100 (raw): recebe bytes ESC/POS prontos. É o destino da CONTA,
 *     enviada pelo backend (PRINTER_HOST aponta para este computador).
 *   - HTTP 9101 POST /print: recebe o JSON da COMANDA da cozinha enviado pelo
 *     painel (VITE_PRINT_URL) e monta o mesmo ticket da versão Java.
 *
 * Uso (Node 22+, sem build):  node tools/ponte-impressora/ponte-impressora.ts
 * Variáveis: PRINTER_NAME (fila do CUPS; vazio = padrão), RAW_PORT, HTTP_PORT,
 *            DRY_RUN_DIR (grava os tickets em arquivos em vez de imprimir).
 */
import { spawn } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { mkdirSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

const PRINTER_NAME = process.env.PRINTER_NAME ?? "";
const RAW_PORT = Number(process.env.RAW_PORT ?? 9100);
const HTTP_PORT = Number(process.env.HTTP_PORT ?? 9101);
const DRY_RUN_DIR = process.env.DRY_RUN_DIR ?? "";
const MAX_BYTES = 256 * 1024;
const RAW_IDLE_MS = 5000;

// ── Impressão (serializada: dois tickets nunca se misturam no papel) ─────────
let queue: Promise<unknown> = Promise.resolve();
let dryRunCount = 0;

function printRaw(data: Buffer): Promise<void> {
  const job = queue.then(() => sendToPrinter(data));
  queue = job.catch(() => undefined);
  return job;
}

function sendToPrinter(data: Buffer): Promise<void> {
  if (DRY_RUN_DIR) {
    mkdirSync(DRY_RUN_DIR, { recursive: true });
    dryRunCount += 1;
    writeFileSync(
      join(DRY_RUN_DIR, `ticket-${Date.now()}-${dryRunCount}.bin`),
      data,
    );
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const args = ["-o", "raw"];
    if (PRINTER_NAME) args.unshift("-d", PRINTER_NAME);
    const lp = spawn("lp", args, { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    lp.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    lp.on("error", reject);
    lp.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`lp saiu com ${code}: ${stderr.trim()}`)),
    );
    lp.stdin.end(data);
  });
}

// ── Comanda da cozinha (mesmo layout da PonteImpressora.java) ───────────────
type PrintItem = {
  name?: unknown;
  quantity?: unknown;
  notes?: unknown;
  category?: unknown;
};
type PrintOrder = {
  orderId?: unknown;
  orderLabel?: unknown;
  tableLabel?: unknown;
  observation?: unknown;
  printedAt?: unknown;
  items?: unknown;
};

/** Texto do cliente sem bytes de controle (evita injetar comandos ESC/POS). */
function clean(value: unknown): string {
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
  const parts: Buffer[] = [];
  const raw = (...bytes: number[]) => parts.push(Buffer.from(bytes));
  const line = (text: string) => parts.push(Buffer.from(`${text}\n`, "latin1"));

  raw(0x1b, 0x40); // ESC @  reset
  raw(0x1b, 0x74, 0x10); // ESC t 16  WPC1252
  raw(0x1b, 0x61, 0x01); // centralizar
  raw(0x1d, 0x21, 0x11); // fonte grande
  line("MESAFLOW");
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

// ── HTTP 9101: comanda vinda do navegador ───────────────────────────────────
const http = createHttpServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  const reply = (status: number, body: object) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };

  if (req.method === "OPTIONS") return void res.writeHead(204).end();
  if (req.url !== "/print")
    return reply(404, { ok: false, erro: "rota inexistente" });
  if (req.method !== "POST")
    return reply(405, { ok: false, erro: "metodo nao permitido" });

  const chunks: Buffer[] = [];
  let size = 0;
  req.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_BYTES) req.destroy();
    else chunks.push(chunk);
  });
  req.on("end", async () => {
    try {
      const order = JSON.parse(
        Buffer.concat(chunks).toString("utf8"),
      ) as PrintOrder;
      const ticket = buildKitchenTicket(order);
      await printRaw(ticket);
      console.log(
        `Comanda #${clean(order.orderLabel) || clean(order.orderId)} impressa (${ticket.length} bytes)`,
      );
      reply(200, { ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`ERRO na comanda: ${message}`);
      reply(error instanceof SyntaxError ? 400 : 500, {
        ok: false,
        erro: message,
      });
    }
  });
});

// ── TCP 9100: bytes prontos (conta do backend, ESP32 cliente, testes) ────────
const raw = createTcpServer((socket) => {
  const origin = socket.remoteAddress ?? "?";
  const chunks: Buffer[] = [];
  let size = 0;
  socket.setTimeout(RAW_IDLE_MS, () => socket.end());
  socket.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_BYTES) socket.destroy();
    else chunks.push(chunk);
  });
  socket.on("error", () => undefined);
  socket.on("end", () => socket.end());
  socket.on("close", async () => {
    const data = Buffer.concat(chunks);
    if (data.length === 0 || size > MAX_BYTES) return;
    try {
      await printRaw(data);
      console.log(`Ticket de ${origin} impresso (${data.length} bytes)`);
    } catch (error) {
      console.error(
        `ERRO ao imprimir: ${error instanceof Error ? error.message : error}`,
      );
    }
  });
});

http.listen(HTTP_PORT, "0.0.0.0");
raw.listen(RAW_PORT, "0.0.0.0", () => {
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === "IPv4" && !net.internal)
    .map((net) => net!.address);
  console.log(
    `Ponte de impressao | impressora: ${DRY_RUN_DIR ? `(simulada em ${DRY_RUN_DIR})` : PRINTER_NAME || "padrao do CUPS"}`,
  );
  console.log(`  conta  (raw)  : porta ${RAW_PORT}`);
  console.log(`  comanda (HTTP): http://<ip>:${HTTP_PORT}/print`);
  console.log(`  IPs: ${ips.join(", ")}`);
});

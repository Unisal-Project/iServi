import assert from "node:assert/strict";
import net from "node:net";
import { EventEmitter, once } from "node:events";
import { test, before, after, beforeEach, afterEach } from "node:test";
import type { FastifyInstance } from "fastify";

// O env é lido na importação do app: a "impressora" precisa existir antes.
const received: Buffer[] = [];
const printerEvents = new EventEmitter();
const printer = net.createServer((socket) => {
  const chunks: Buffer[] = [];
  socket.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
  socket.on("error", () => undefined);
  socket.on("end", () => {
    received.push(Buffer.concat(chunks));
    printerEvents.emit("ticket");
    socket.end();
  });
});
await new Promise<void>((resolve) => printer.listen(0, "127.0.0.1", resolve));
process.env.PRINTER_HOST = "127.0.0.1";
process.env.PRINTER_PORT = String((printer.address() as net.AddressInfo).port);
process.env.PRINTER_TIMEOUT_MS = "1500";

const { createTestApp } = await import("./helpers/app.js");
const { db, disconnectDatabase, cleanupTable } =
  await import("./helpers/database.js");
const { createTable, createCategory, createProduct } =
  await import("./helpers/fixtures.js");
const { createAuthenticatedUser } = await import("./helpers/auth.js");

const BASE_URL = "/api/v1";

let app: FastifyInstance;
let tableId: bigint;
let categoryId: bigint;
let productId: bigint;
let qrToken: string;
let attendanceId: bigint;
let admin: Awaited<ReturnType<typeof createAuthenticatedUser>>;
let employee: Awaited<ReturnType<typeof createAuthenticatedUser>>;
let platform: Awaited<ReturnType<typeof createAuthenticatedUser>>;
let originalRate: string | undefined;

before(async () => {
  app = await createTestApp();
  admin = await createAuthenticatedUser(app, "ADMIN");
  employee = await createAuthenticatedUser(app, "EMPLOYEE");
  platform = await createAuthenticatedUser(app, "PLATFORM_ADMIN");
  const settings = await db.restaurantSettings.findUniqueOrThrow({
    where: { id: 1 },
  });
  originalRate = settings.serviceFeeRate.toString();
  await db.restaurantSettings.update({
    where: { id: 1 },
    data: { serviceFeeRate: 10 },
  });
});

beforeEach(async () => {
  received.length = 0;
  const table = await createTable();
  tableId = table.id;
  qrToken = table.qrToken;
  categoryId = (await createCategory()).id;
  productId = (await createProduct(categoryId)).id;

  // Dois pedidos do mesmo produto na mesma conta (10,00 cada unidade).
  for (const quantity of [2, 1]) {
    const response = await app.inject({
      method: "POST",
      url: `${BASE_URL}/tables/by-token/${qrToken}/orders`,
      payload: {
        customerName: "Cliente \u001bp Teste",
        items: [{ productId: productId.toString(), quantity }],
      },
    });
    assert.equal(response.statusCode, 201, response.body);
    attendanceId = BigInt(response.json().attendanceId);
  }
  // Os pedidos por QR geram duas comandas antes de testar a impressão da conta.
  const signal = AbortSignal.timeout(5000);
  while (received.length < 2) await once(printerEvents, "ticket", { signal });
  assert.equal(received.length, 2);
  for (const ticket of received)
    assert.match(ticket.toString("latin1"), /Pedido #/);
  received.length = 0;
});

afterEach(async () => {
  await cleanupTable(tableId);
  await db.product.delete({ where: { id: productId } });
  await db.category.delete({ where: { id: categoryId } });
});

after(async () => {
  try {
    if (originalRate !== undefined) {
      await db.restaurantSettings.update({
        where: { id: 1 },
        data: { serviceFeeRate: originalRate },
      });
    }
    for (const { user } of [admin, employee, platform]) {
      if (user) await db.user.delete({ where: { id: user.id } });
    }
  } finally {
    printer.close();
    try {
      await app?.close();
    } finally {
      await disconnectDatabase();
    }
  }
});

const printBill = (headers?: { authorization: string }, payload?: object) =>
  app.inject({
    method: "POST",
    url: `${BASE_URL}/attendances/${attendanceId}/print-bill`,
    headers,
    payload,
  });

test("prints the consolidated bill with the 10% fee and records a SENT job", async () => {
  const response = await printBill(admin.headers, {});
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.json().status, "SENT");

  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(received.length, 1);
  const text = received[0].toString("latin1");
  assert.match(text, /^3x Integration Test Product {2,}30,00$/m);
  assert.match(text, /Subtotal {2,}R\$ 30,00/);
  assert.match(text, /Taxa de servico \(10%\) {2,}R\$ 3,00/);
  assert.match(text, /TOTAL {2,}R\$ 33,00/);
  assert.ok(
    received[0].subarray(-4).equals(Buffer.from([0x1d, 0x56, 0x42, 0x00])),
  );

  const job = await db.printJob.findFirstOrThrow({
    where: { attendanceId, type: "BILL" },
  });
  assert.equal(job.status, "SENT");
  assert.ok(job.processedAt);
});

test("prints without the fee when waived", async () => {
  const response = await printBill(employee.headers, {
    serviceFeeWaived: true,
  });
  assert.equal(response.statusCode, 200, response.body);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const text = received[0].toString("latin1");
  assert.doesNotMatch(text, /Taxa de servico/);
  assert.match(text, /TOTAL {2,}R\$ 30,00/);
});

test("prints the paid bill with the fee charged at closing and the payments", async () => {
  const close = await app.inject({
    method: "POST",
    url: `${BASE_URL}/attendances/${attendanceId}/close`,
    headers: admin.headers,
    payload: { payments: [{ method: "PIX", amount: 33 }] },
  });
  assert.equal(close.statusCode, 200, close.body);

  const response = await printBill(admin.headers);
  assert.equal(response.statusCode, 200, response.body);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const text = received[0].toString("latin1");
  assert.match(text, /TOTAL {2,}R\$ 33,00/);
  assert.match(text, /^ {2}Pix {2,}R\$ 33,00$/m);
  assert.doesNotMatch(text, /opcional/);
});

test("customer-controlled text never reaches the printer as a command", async () => {
  await printBill(admin.headers, {});
  await new Promise((resolve) => setTimeout(resolve, 100));
  // "ESC p" (gaveta) foi digitado no nome do cliente: não pode sair no ticket.
  assert.equal(received[0].indexOf(Buffer.from([0x1b, 0x70])), -1);
});

test("requires authentication and a role that operates payments", async () => {
  assert.equal((await printBill()).statusCode, 401);
  assert.equal((await printBill(platform.headers, {})).statusCode, 403);
  assert.equal(received.length, 0);
});

test("unknown attendance is a 404 and an empty account is a 409", async () => {
  const missing = await app.inject({
    method: "POST",
    url: `${BASE_URL}/attendances/999999999/print-bill`,
    headers: admin.headers,
    payload: {},
  });
  assert.equal(missing.statusCode, 404);

  await db.order.updateMany({
    where: { attendanceId },
    data: { status: "CANCELLED" },
  });
  const empty = await printBill(admin.headers, {});
  assert.equal(empty.statusCode, 409);
  assert.equal(received.length, 0);
});

test("an unreachable printer answers 502 and leaves a FAILED job", async () => {
  await new Promise((resolve) => printer.close(resolve));
  const response = await printBill(admin.headers, {});
  assert.equal(response.statusCode, 502, response.body);
  const job = await db.printJob.findFirstOrThrow({
    where: { attendanceId, type: "BILL" },
  });
  assert.equal(job.status, "FAILED");
  assert.match(job.lastError ?? "", /impressora/i);
});

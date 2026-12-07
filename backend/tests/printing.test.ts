import assert from "node:assert/strict";
import net from "node:net";
import { test } from "node:test";
import Fastify from "fastify";
import type { PrismaConnector } from "../src/database/prisma.js";
import type { PrinterTransport } from "../src/modules/printing/transport/printer-transport.js";
import { errorHandler } from "../src/shared/errors/error-handler.js";

const { EscPosBuilder, sanitizeText, wrapText } =
  await import("../src/modules/printing/tickets/escpos.js");
const { buildBillTicket, formatMoney } =
  await import("../src/modules/printing/tickets/bill-ticket.js");
const { TcpPrinterTransport } =
  await import("../src/modules/printing/transport/printer-transport.js");
const { PrintService } =
  await import("../src/modules/printing/print.service.js");
const { printRoutes } = await import("../src/modules/printing/print.routes.js");

const { PrismaPrintRepository } =
  await import("../src/modules/printing/repositories/prisma-print.repository.js");

function createTestService(options: {
  prismaClient: typeof PrismaConnector;
  transport: PrinterTransport | null;
  columns?: number;
  now?: () => Date;
}) {
  return new PrintService(
    new PrismaPrintRepository(options.prismaClient),
    options.transport,
    options.columns ?? COLUMNS,
    options.now,
  );
}

const COLUMNS = 48;
const decode = (buffer: Buffer) => buffer.toString("latin1");
const indexOfBytes = (buffer: Buffer, bytes: number[]) =>
  buffer.indexOf(Buffer.from(bytes));

test("sanitizeText removes control bytes and non Latin-1 characters", () => {
  assert.equal(
    sanitizeText("a\x1b@b\x1dVc\r\nd\x00"),
    "a @b VC d".replace("VC", "Vc"),
  );
  assert.equal(sanitizeText("Café 🍔 ção"), "Café ? ção");
  assert.equal(sanitizeText("  muitos   espaços  "), "muitos espaços");
});

test("line keeps layout spaces but still strips control bytes", () => {
  const out = new EscPosBuilder(20).line("   recuo   e\x1bp  pad").build();
  assert.equal(out.toString("latin1"), "   recuo   e p  pad\n");
});

test("wrapText breaks by word and splits words longer than the line", () => {
  assert.deepEqual(wrapText("um dois tres quatro", 9), [
    "um dois",
    "tres",
    "quatro",
  ]);
  assert.deepEqual(wrapText("abcdefghij", 4), ["abcd", "efgh", "ij"]);
  assert.deepEqual(wrapText("", 10), [""]);
});

test("columnsLine keeps every line within the paper width", () => {
  const ticket = new EscPosBuilder(20)
    .columnsLine("Hambúrguer artesanal de costela", "99,90")
    .columnsLine("Água", "5,00")
    .build();
  const lines = decode(ticket).split("\n").filter(Boolean);
  assert.ok(lines.length >= 3);
  for (const line of lines) assert.ok(line.length <= 20, line);
  assert.ok(lines.some((line) => line.endsWith("99,90")));
  assert.ok(lines.some((line) => /^Água\s+5,00$/.test(line)));
});

test("formatMoney formats cents in the Brazilian style", () => {
  assert.equal(formatMoney(0), "0,00");
  assert.equal(formatMoney(5), "0,05");
  assert.equal(formatMoney(12345), "123,45");
  assert.equal(formatMoney(123456789), "1.234.567,89");
  assert.equal(formatMoney(-250), "-2,50");
});

function assertFullWidth(text: string, pattern: RegExp) {
  const line = text.split("\n").find((candidate) => pattern.test(candidate));
  assert.ok(line, `linha não encontrada: ${pattern}`);
  assert.equal(line.length, COLUMNS, JSON.stringify(line));
}

const sampleBill = (overrides = {}) => ({
  restaurantName: "Bar do Zé",
  address: "Rua das Flores, 10",
  contact: "(11) 99999-0000",
  tableLabel: "Mesa 5",
  attendanceId: "42",
  openedAt: new Date("2026-12-01T22:10:00Z"),
  printedAt: new Date("2026-12-02T00:30:00Z"),
  timezone: "America/Sao_Paulo",
  lines: [
    { name: "Hambúrguer", quantity: 2, unitPriceCents: 2500 },
    { name: "Refrigerante", quantity: 1, unitPriceCents: 600 },
  ],
  subtotalCents: 5600,
  serviceFeeCents: 560,
  serviceFeeRate: 10,
  isPreview: true,
  totalCents: 6160,
  payments: [],
  ...overrides,
});

test("bill ticket starts with reset, ends with a cut and keeps accents in Latin-1", () => {
  const ticket = buildBillTicket(sampleBill(), COLUMNS);
  assert.deepEqual([...ticket.subarray(0, 5)], [0x1b, 0x40, 0x1b, 0x74, 0x10]);
  assert.deepEqual([...ticket.subarray(-4)], [0x1d, 0x56, 0x42, 0x00]);
  // "ú" em WPC1252/Latin-1 é 0xFA (e não os dois bytes do UTF-8).
  assert.ok(ticket.includes(Buffer.from("Hamb\xfarguer", "latin1")));

  const text = decode(ticket);
  assert.match(text, /CONTA - Mesa 5/);
  assert.match(text, /Atendimento #42/);
  // 22:10Z = 19:10 em São Paulo.
  assert.match(text, /Abertura: 01\/12\/2026 19:10/);
  assert.match(text, /Impressao: 01\/12\/2026 21:30/);
  // Valores alinhados à direita: a linha ocupa exatamente a largura do papel.
  assertFullWidth(text, /^2x Hamb.rguer {2,}50,00$/m);
  assertFullWidth(text, /^Subtotal {2,}R\$ 56,00$/m);
  assertFullWidth(text, /^Taxa de servico \(10%\) {2,}R\$ 5,60$/m);
  assert.match(text, /^ {3}2 x 25,00 cada$/m);
  assert.match(text, /TOTAL {2,}R\$ 61,60/);
  assert.match(text, /opcional/);
  for (const line of text.split("\n")) {
    // Linhas de texto (sem bytes de comando) cabem no papel.
    const printable = line.replace(/[\x00-\x1f][^\n]{0,3}/g, "");
    assert.ok(printable.length <= COLUMNS, line);
  }
});

test("bill ticket displays iServi when the restaurant name is missing or uses the former brand", () => {
  for (const restaurantName of [null, "", " MesaFlow "]) {
    const text = decode(
      buildBillTicket(sampleBill({ restaurantName }), COLUMNS),
    );
    assert.match(text, /iServi/);
    assert.doesNotMatch(text, /mesaflow/i);
  }
});

test("bill ticket omits the fee line when waived and lists payments when paid", () => {
  const waived = decode(
    buildBillTicket(
      sampleBill({
        serviceFeeCents: 0,
        serviceFeeRate: null,
        totalCents: 5600,
      }),
      COLUMNS,
    ),
  );
  assert.doesNotMatch(waived, /Taxa de servico/);
  assert.match(waived, /TOTAL\s+R\$ 56,00/);

  const paid = decode(
    buildBillTicket(
      sampleBill({
        isPreview: false,
        payments: [
          { label: "Pix", amountCents: 3000 },
          { label: "Dinheiro", amountCents: 3160 },
        ],
      }),
      COLUMNS,
    ),
  );
  assert.match(paid, /Pagamento:/);
  assertFullWidth(paid, /^ {2}Pix {2,}R\$ 30,00$/m);
  assertFullWidth(paid, /^ {2}Dinheiro {2,}R\$ 31,60$/m);
  assert.doesNotMatch(paid, /opcional/);
});

test("customer text cannot inject printer commands into the bill", () => {
  const hostile = buildBillTicket(
    sampleBill({
      lines: [
        {
          name: "Suco\x1bp\x00\x19\x1d\x56\x00 grande",
          quantity: 1,
          unitPriceCents: 800,
        },
      ],
      restaurantName: "Bar\x1b@",
    }),
    COLUMNS,
  );
  // ESC p (abrir gaveta) e GS V (corte) só podem aparecer onde o código os emite.
  assert.equal(indexOfBytes(hostile, [0x1b, 0x70]), -1);
  const cuts = [...hostile.entries()].filter(
    ([i, byte]) => byte === 0x1d && hostile[i + 1] === 0x56,
  );
  assert.equal(cuts.length, 1);
  assert.match(decode(hostile), /Suco p V grande/);
});

function listen(onConnection: (socket: net.Socket) => void) {
  return new Promise<{ server: net.Server; port: number }>((resolve) => {
    const server = net.createServer(onConnection);
    server.listen(0, "127.0.0.1", () =>
      resolve({ server, port: (server.address() as net.AddressInfo).port }),
    );
  });
}

test("TCP transport delivers the exact bytes to the printer", async () => {
  const received: Buffer[] = [];
  let finish!: () => void;
  const done = new Promise<void>((resolve) => (finish = resolve));
  const { server, port } = await listen((socket) => {
    socket.on("data", (chunk) => received.push(Buffer.from(chunk)));
    socket.on("end", () => {
      socket.end();
      finish();
    });
  });
  const payload = Buffer.from([0x1b, 0x40, 0xe7, 0x0a, 0x1d, 0x56, 0x42, 0x00]);
  await new TcpPrinterTransport({
    host: "127.0.0.1",
    port,
    timeoutMs: 2000,
  }).send(payload);
  await done;
  assert.deepEqual(Buffer.concat(received), payload);
  server.close();
});

test("TCP transport succeeds when the printer never closes after receiving the data", async () => {
  const received: Buffer[] = [];
  const { server, port } = await listen((socket) => {
    socket.on("data", (chunk) => received.push(Buffer.from(chunk)));
    socket.on("error", () => undefined);
  });
  await new TcpPrinterTransport({
    host: "127.0.0.1",
    port,
    timeoutMs: 300,
  }).send(Buffer.from("ola"));
  assert.equal(Buffer.concat(received).toString(), "ola");
  (
    server as net.Server & { closeAllConnections?: () => void }
  ).closeAllConnections?.();
  server.close();
});

test("TCP transport reports an unreachable printer as 502", async () => {
  const { server, port } = await listen(() => undefined);
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(
    new TcpPrinterTransport({ host: "127.0.0.1", port, timeoutMs: 500 }).send(
      Buffer.from("x"),
    ),
    (error: any) => error.statusCode === 502 && /conectar/.test(error.message),
  );
});

// ── PrintService com banco simulado ────────────────────────────────────────
const money = (value: string) => ({ toString: () => value });

function makePrisma(overrides: { attendance?: any; settings?: any } = {}) {
  const jobs: any[] = [];
  const attendance =
    "attendance" in overrides
      ? overrides.attendance
      : {
          id: 42n,
          status: "OPEN",
          openedAt: new Date("2026-12-01T22:10:00Z"),
          serviceFee: money("0.00"),
          table: { number: 5, name: null },
          payments: [],
          orders: [
            {
              items: [
                {
                  productId: 1n,
                  quantity: 1,
                  unitPrice: money("25.00"),
                  product: { name: "Hambúrguer" },
                },
                {
                  productId: 2n,
                  quantity: 1,
                  unitPrice: money("6.00"),
                  product: { name: "Refrigerante" },
                },
              ],
            },
            {
              items: [
                {
                  productId: 1n,
                  quantity: 1,
                  unitPrice: money("25.00"),
                  product: { name: "Hambúrguer" },
                },
              ],
            },
          ],
        };
  const client: any = {
    attendance: { findUnique: async () => attendance },
    restaurantSettings: {
      findUnique: async () =>
        "settings" in overrides
          ? overrides.settings
          : {
              name: "Bar do Zé",
              address: null,
              contact: null,
              timezone: "America/Sao_Paulo",
              serviceFeeRate: money("10.00"),
            },
    },
    printJob: {
      create: async ({ data }: any) => {
        const job = { id: BigInt(jobs.length + 1), ...data };
        jobs.push(job);
        return job;
      },
      update: async ({ where, data }: any) => {
        Object.assign(
          jobs.find((job) => job.id === where.id),
          data,
        );
      },
    },
  };
  return { client, jobs };
}

for (const printerOffline of [false, true]) {
  test(`a new order is sent once and records ${printerOffline ? "FAILED" : "SENT"}`, async () => {
    let attempts = 0;
    const updates: unknown[] = [];
    const tickets: Buffer[] = [];
    const offline = new Error("Ponte desligada");
    const now = new Date("2026-12-02T19:00:00Z");
    const prismaClient = {
      printJob: {
        findFirst: async ({ where }: { where: object }) => {
          assert.deepEqual(where, {
            orderId: 21n,
            type: "ORDER",
            status: "PENDING",
            attempts: 0,
          });
          return { id: 8n };
        },
        updateMany: async ({
          where,
        }: {
          where: { id: bigint; attempts: number };
        }) => {
          assert.equal(where.id, 8n);
          if (where.attempts !== attempts) return { count: 0 };
          attempts += 1;
          return { count: 1 };
        },
        update: async ({ data }: { data: unknown }) => {
          updates.push(data);
        },
      },
      order: {
        findUniqueOrThrow: async () => ({
          id: 21n,
          dailyNumber: 3,
          status: "PENDING",
          notes: "Levar junto",
          createdAt: now,
          attendance: { table: { number: 4, name: "Varanda" } },
          items: [
            {
              quantity: 2,
              notes: "Sem gelo",
              product: { name: "Água", category: { name: "Bebidas" } },
            },
          ],
        }),
      },
      restaurantSettings: {
        findUnique: async () => ({ timezone: "America/Sao_Paulo" }),
      },
    };
    const options = {
      prismaClient: prismaClient as unknown as typeof PrismaConnector,
      transport: {
        send: async (ticket: Buffer) => {
          tickets.push(ticket);
          if (printerOffline) throw offline;
        },
      },
      now: () => now,
    };
    const results = await Promise.allSettled([
      createTestService(options).printOrder(21n),
      createTestService(options).printOrder(21n),
    ]);

    assert.equal(attempts, 1);
    assert.equal(tickets.length, 1);
    assert.match(decode(tickets[0]), /Pedido #3\nMesa: 04 \(Varanda\)/);
    assert.match(decode(tickets[0]), /2x Água\n   obs: Sem gelo/);
    assert.match(decode(tickets[0]), /Bebidas: 2/);
    assert.match(decode(tickets[0]), /Obs geral: Levar junto/);
    assert.deepEqual(updates, [
      printerOffline
        ? { status: "FAILED", processedAt: now, lastError: offline.message }
        : { status: "SENT", processedAt: now },
    ]);
    assert.deepEqual(
      results.filter((result) => result.status === "rejected"),
      printerOffline ? [{ status: "rejected", reason: offline }] : [],
    );
  });
}

test("printBill merges equal items, applies the fee and records a SENT job", async () => {
  const { client, jobs } = makePrisma();
  const sent: Buffer[] = [];
  const service = createTestService({
    prismaClient: client,
    transport: { send: async (data) => void sent.push(data) },
    columns: COLUMNS,
  });
  const result = await service.printBill(42n);
  assert.deepEqual(result, { jobId: "1", status: "SENT" });
  assert.equal(jobs[0].type, "BILL");
  assert.equal(jobs[0].status, "SENT");
  assert.equal(jobs[0].attempts, 1);
  const text = decode(sent[0]);
  assertFullWidth(text, /^2x Hamb.rguer {2,}50,00$/m);
  assertFullWidth(text, /^Subtotal {2,}R\$ 56,00$/m);
  assert.match(text, /R\$ 5,60/);
  assert.match(text, /TOTAL {2,}R\$ 61,60/);
});

test("printBill honours serviceFeeWaived on an open account", async () => {
  const { client } = makePrisma();
  const sent: Buffer[] = [];
  const service = createTestService({
    prismaClient: client,
    transport: { send: async (data) => void sent.push(data) },
  });
  await service.printBill(42n, { serviceFeeWaived: true });
  const text = decode(sent[0]);
  assert.doesNotMatch(text, /Taxa de servico/);
  assert.match(text, /TOTAL\s+R\$ 56,00/);
});

test("printBill on a closed account prints the stored fee and payments", async () => {
  const { client } = makePrisma({
    attendance: {
      id: 42n,
      status: "CLOSED",
      openedAt: new Date("2026-12-01T22:10:00Z"),
      // 5% cobrado no fechamento, mesmo com a configuração atual em 10%.
      serviceFee: money("2.50"),
      table: { number: 5, name: "Varanda" },
      payments: [{ method: "PIX", amount: money("52.50") }],
      orders: [
        {
          items: [
            {
              productId: 1n,
              quantity: 2,
              unitPrice: money("25.00"),
              product: { name: "Hambúrguer" },
            },
          ],
        },
      ],
    },
  });
  const sent: Buffer[] = [];
  const service = createTestService({
    prismaClient: client,
    transport: { send: async (data) => void sent.push(data) },
  });
  await service.printBill(42n, { serviceFeeWaived: true });
  const text = decode(sent[0]);
  assert.match(text, /Mesa 5 \(Varanda\)/);
  assert.match(text, /Taxa de servico \(5%\)\s+R\$ 2,50/);
  assert.match(text, /TOTAL\s+R\$ 52,50/);
  assert.match(text, /Pix\s+R\$ 52,50/);
});

test("printBill marks the job FAILED and rethrows when the printer is unreachable", async () => {
  const { client, jobs } = makePrisma();
  const service = createTestService({
    prismaClient: client,
    transport: {
      send: async () => {
        throw new Error("sem rota");
      },
    },
  });
  await assert.rejects(service.printBill(42n), /sem rota/);
  assert.equal(jobs[0].status, "FAILED");
  assert.equal(jobs[0].lastError, "sem rota");
});

test("printBill validates configuration, existence and content", async () => {
  await assert.rejects(
    createTestService({
      prismaClient: makePrisma().client,
      transport: null,
    }).printBill(1n),
    (error: any) => error.statusCode === 503,
  );
  const transport = { send: async () => undefined };
  await assert.rejects(
    createTestService({
      prismaClient: makePrisma({ attendance: null }).client,
      transport,
    }).printBill(1n),
    (error: any) => error.statusCode === 404,
  );
  await assert.rejects(
    createTestService({
      prismaClient: makePrisma({
        attendance: {
          id: 1n,
          status: "CANCELLED",
          orders: [],
          payments: [],
          table: { number: 1, name: null },
        },
      }).client,
      transport,
    }).printBill(1n),
    (error: any) => error.statusCode === 409,
  );
  await assert.rejects(
    createTestService({
      prismaClient: makePrisma({
        attendance: {
          id: 1n,
          status: "OPEN",
          openedAt: new Date(),
          serviceFee: money("0"),
          orders: [],
          payments: [],
          table: { number: 1, name: null },
        },
      }).client,
      transport,
    }).printBill(1n),
    (error: any) => error.statusCode === 409 && /itens/.test(error.message),
  );
});

test("concurrent bills are sent one at a time, in order", async () => {
  const { client } = makePrisma();
  const log: string[] = [];
  let active = 0;
  const service = createTestService({
    prismaClient: client,
    transport: {
      send: async () => {
        active += 1;
        log.push(`start:${active}`);
        await new Promise((resolve) => setTimeout(resolve, 20));
        log.push("end");
        active -= 1;
      },
    },
  });
  await Promise.all([
    service.printBill(1n),
    service.printBill(2n),
    service.printBill(3n),
  ]);
  assert.deepEqual(log, ["start:1", "end", "start:1", "end", "start:1", "end"]);
});

test("print-bill route validates the id and answers with the job", async () => {
  const { client } = makePrisma();
  const sent: Buffer[] = [];
  const app = Fastify();
  app.setErrorHandler(errorHandler);
  await app.register(printRoutes, {
    service: createTestService({
      prismaClient: client,
      transport: { send: async (data) => void sent.push(data) },
    }),
  });

  const ok = await app.inject({
    method: "POST",
    url: "/attendances/42/print-bill",
  });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.json(), { jobId: "1", status: "SENT" });
  assert.equal(ok.headers["cache-control"], "no-store");

  const waived = await app.inject({
    method: "POST",
    url: "/attendances/42/print-bill",
    payload: { serviceFeeWaived: true },
  });
  assert.equal(waived.statusCode, 200);
  assert.doesNotMatch(decode(sent[1]), /Taxa de servico/);

  for (const url of [
    "/attendances/nope/print-bill",
    "/attendances/0/print-bill",
  ]) {
    assert.equal(
      (await app.inject({ method: "POST", url })).statusCode,
      400,
      url,
    );
  }
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/attendances/42/print-bill",
        payload: { serviceFeeWaived: "sim" },
      })
    ).statusCode,
    400,
  );
  await app.close();
});

test("a failure while recording the job never changes the print outcome", async () => {
  const { client } = makePrisma();
  client.printJob.update = async () => {
    throw new Error("banco fora do ar");
  };
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    const sent = createTestService({
      prismaClient: client,
      transport: { send: async () => undefined },
    });
    assert.deepEqual(await sent.printBill(42n), { jobId: "1", status: "SENT" });

    const failing = createTestService({
      prismaClient: client,
      transport: {
        send: async () => {
          throw new Error("impressora sem papel");
        },
      },
    });
    await assert.rejects(failing.printBill(42n), /impressora sem papel/);
  } finally {
    console.warn = warn;
  }
});

test("a long restaurant name wraps within half the width in double size", () => {
  const text = decode(
    buildBillTicket(
      sampleBill({
        restaurantName: "Restaurante e Choperia Bar do Zé Gourmet",
      }),
      COLUMNS,
    ),
  );
  const title = text
    .split("\n")
    .slice(0, 3)
    .map((l) => l.replace(/[\x00-\x1f][^\n]{0,2}/g, ""));
  assert.ok(title.length >= 2);
  for (const line of title.filter(Boolean))
    assert.ok(line.length <= COLUMNS / 2, line);
});

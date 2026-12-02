import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, orders;
const previousFetch = globalThis.fetch;
const previousWindow = globalThis.window;
const previousStorage = globalThis.localStorage;

before(async () => {
  globalThis.window = { location: { protocol: "http:", hostname: "localhost" } };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  orders = await server.ssrLoadModule("/src/services/orders.service.ts");
});
after(async () => {
  await server?.close();
  globalThis.fetch = previousFetch;
  globalThis.window = previousWindow;
  globalThis.localStorage = previousStorage;
});

test("imprimir conta faz POST /attendances/:id/print-bill com JSON", async () => {
  globalThis.fetch = async (url, options) => {
    assert.match(url, /\/api\/v1\/attendances\/42\/print-bill$/);
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), {});
    return Response.json({ jobId: "7", status: "SENT" });
  };
  assert.deepEqual(await orders.printAttendanceBill("42"), {
    jobId: "7",
    status: "SENT",
  });
});

test("imprimir conta repassa a dispensa da taxa de serviço", async () => {
  globalThis.fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), { serviceFeeWaived: true });
    return Response.json({ jobId: "8", status: "SENT" });
  };
  await orders.printAttendanceBill("42", { serviceFeeWaived: true });
});

test("falha da impressora aparece com a mensagem do servidor", async () => {
  globalThis.fetch = async () =>
    Response.json(
      { message: "Não foi possível conectar à impressora em 10.0.0.5:9100." },
      { status: 502 },
    );
  await assert.rejects(
    orders.printAttendanceBill("42"),
    /conectar à impressora/,
  );
});

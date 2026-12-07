// Popula o ambiente de TESTE pela API, como a equipe usaria o painel:
//   - 30 dias de histórico (contas fechadas e pagas) para dashboard/relatórios;
//   - pedidos cancelados;
//   - hoje: mesas abertas com pedidos, uma pedindo a conta e um chamado de garçom.
// O histórico é criado agora e depois "datado" no passado via SQL.
//
// Uso: node demo/popular.mjs   (API_URL e DB_CONTAINER opcionais)
import bcrypt from "bcrypt";
import { execFileSync } from "node:child_process";

const API = process.env.API_URL ?? "http://localhost:3333/api/v1";
const DB_CONTAINER = process.env.DB_CONTAINER ?? "iservi-demo-database-1";
const DAYS = Number(process.env.DAYS ?? 30);

// Aleatório com semente fixa: o mesmo comando gera os mesmos dados.
let seed = 20261202;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => min + Math.floor(rand() * (max - min + 1));

let token;
async function call(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new Error(
      `${method} ${path} -> ${res.status} ${JSON.stringify(data)}`,
    );
  return data;
}

function sql(statements) {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      DB_CONTAINER,
      "sh", "-c",
      'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb -u"$MARIADB_USER" "$MARIADB_DATABASE" -N',
    ],
    { input: statements, encoding: "utf8" },
  );
}

const password = process.env.DEMO_ADMIN_PASSWORD;
if (!password || password.length < 12) {
  throw new Error("Defina DEMO_ADMIN_PASSWORD com pelo menos 12 caracteres.");
}
const credentials = { email: "admin@example.invalid", password };
const hash = await bcrypt.hash(password, 12);
// Em execuções seguintes, preserve a senha já cadastrada.
sql(`INSERT IGNORE INTO users (name, email, password_hash, role)
     VALUES ('Admin Demo', 'admin@example.invalid', '${hash}', 'ADMIN');`);

const already = Number(sql("SELECT COUNT(*) FROM attendances;").trim());
if (already > 0) {
  console.log(
    `Banco já tem ${already} atendimentos: nada a fazer (recrie o banco para repopular).`,
  );
  process.exit(0);
}

token = (
  await call("/auth/login", {
    method: "POST",
    body: credentials,
  })
).accessToken;

const products = await call("/products");
const tables = await call("/tables");
const byName = new Map(products.map((p) => [p.name, p]));
const notes = [
  "sem cebola",
  "ao ponto",
  "bem passado",
  "sem gelo",
  "molho à parte",
  "sem açúcar",
];

const mains = products.filter((p) =>
  /Hamb|Smash|X-Bacon|Parmegiana|Caesar/.test(p.name),
);
const sides = products.filter((p) => /Batata|Onion|Isca/.test(p.name));
const drinks = products.filter((p) =>
  /Refri|Suco|Água|Chopp|Caipirinha/.test(p.name),
);
const desserts = products.filter((p) => /Petit|Pudim/.test(p.name));

function randomItems(people) {
  const items = new Map();
  const add = (product, quantity, note) => {
    const current = items.get(product.id);
    if (current) current.quantity += quantity;
    else
      items.set(product.id, {
        productId: String(product.id),
        quantity,
        ...(note ? { notes: note } : {}),
      });
  };
  for (let i = 0; i < people; i++) {
    add(pick(mains), 1, rand() < 0.25 ? pick(notes) : undefined);
    add(pick(drinks), between(1, 2));
  }
  if (rand() < 0.6) add(pick(sides), 1);
  if (rand() < 0.35) add(pick(desserts), between(1, 2));
  return [...items.values()];
}

const cents = (value) => Math.round(Number(value) * 100);

async function placeOrder(table, people, orderNotes) {
  return call(`/tables/${table.id}/orders`, {
    method: "POST",
    body: {
      items: randomItems(people),
      ...(orderNotes ? { notes: orderNotes } : {}),
    },
  });
}

async function closeAttendance(attendanceId, subtotalCents) {
  const waived = rand() < 0.15;
  const total = subtotalCents + (waived ? 0 : Math.round(subtotalCents * 0.1));
  const method = pick(["PIX", "PIX", "CREDIT_CARD", "DEBIT_CARD", "CASH"]);
  let payments;
  if (rand() < 0.25 && total > 4000) {
    // Conta dividida em duas formas de pagamento.
    const first = Math.round(total / 2);
    payments = [
      { method: "PIX", amount: first / 100 },
      {
        method: pick(["CREDIT_CARD", "DEBIT_CARD"]),
        amount: (total - first) / 100,
      },
    ];
  } else if (method === "CASH") {
    const received = Math.ceil(total / 1000) * 10;
    payments = [{ method, amount: total / 100, receivedAmount: received }];
  } else {
    payments = [{ method, amount: total / 100 }];
  }
  return call(`/attendances/${attendanceId}/close`, {
    method: "POST",
    body: { serviceFeeWaived: waived, payments },
  });
}

// ── Histórico ────────────────────────────────────────────────────────────────
const history = []; // { attendanceId, daysAgo, hour }
let cancelledHistory = 0;
for (let daysAgo = DAYS; daysAgo >= 1; daysAgo--) {
  const weekday = new Date(Date.now() - daysAgo * 86_400_000).getDay();
  const busy = weekday === 5 || weekday === 6 ? 2 : weekday === 1 ? -2 : 0; // sex/sáb cheios, seg fraca
  const count = Math.max(2, between(4, 7) + busy);
  for (let i = 0; i < count; i++) {
    const table = tables[i % tables.length];
    const rounds = between(1, 3);
    let subtotal = 0;
    let attendanceId;
    for (let r = 0; r < rounds; r++) {
      const order = await placeOrder(
        table,
        between(1, 4),
        rand() < 0.1 ? "Aniversário na mesa" : undefined,
      );
      attendanceId = order.attendance.id;
      if (r > 0 && rand() < 0.08) {
        await call(`/orders/${order.id}/cancel`, {
          method: "POST",
          body: { reason: "Cliente desistiu do pedido", restoreStock: true },
        });
        cancelledHistory++;
        continue;
      }
      subtotal += order.items.reduce(
        (sum, item) => sum + item.quantity * cents(item.unitPrice),
        0,
      );
    }
    await closeAttendance(attendanceId, subtotal);
    history.push({
      attendanceId,
      daysAgo,
      hour: between(12, 22),
      minutes: between(0, 59),
    });
  }
  process.stdout.write(`\rHistórico: ${DAYS - daysAgo + 1}/${DAYS} dias`);
}
console.log();

// Data cada atendimento no passado (horário local -03:00 → UTC +3h) e
// renumera os pedidos por dia de operação (corte às 5h).
const values = history
  .map(
    ({ attendanceId, daysAgo, hour, minutes }) =>
      `(${attendanceId}, ${daysAgo}, ${hour}, ${minutes})`,
  )
  .join(",\n");
sql(`
CREATE TEMPORARY TABLE h (attendance_id BIGINT UNSIGNED PRIMARY KEY, days_ago INT, h INT, m INT);
INSERT INTO h VALUES ${values};
CREATE TEMPORARY TABLE t AS
  SELECT h.attendance_id,
         TIMESTAMP(DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '-03:00')) - INTERVAL h.days_ago DAY,
                   MAKETIME(h.h, h.m, 0)) + INTERVAL 3 HOUR AS opened_utc
  FROM h;
UPDATE attendances a JOIN t ON t.attendance_id = a.id
  SET a.opened_at = t.opened_utc, a.created_at = t.opened_utc,
      a.closed_at = t.opened_utc + INTERVAL 75 MINUTE, a.updated_at = t.opened_utc + INTERVAL 75 MINUTE;
UPDATE orders o JOIN t ON t.attendance_id = o.attendance_id
  SET o.created_at = t.opened_utc + INTERVAL (o.id % 40) MINUTE,
      o.updated_at = t.opened_utc + INTERVAL (o.id % 40) MINUTE,
      o.cancelled_at = IF(o.cancelled_at IS NULL, NULL, t.opened_utc + INTERVAL 50 MINUTE),
      o.daily_number = o.daily_number + 100000;
UPDATE order_items oi JOIN orders o ON o.id = oi.order_id JOIN t ON t.attendance_id = o.attendance_id
  SET oi.created_at = o.created_at;
UPDATE payments p JOIN t ON t.attendance_id = p.attendance_id
  SET p.paid_at = t.opened_utc + INTERVAL 75 MINUTE, p.created_at = t.opened_utc + INTERVAL 75 MINUTE;
UPDATE stock_movements s JOIN orders o ON o.id = s.order_id JOIN t ON t.attendance_id = o.attendance_id
  SET s.created_at = o.created_at;
UPDATE print_jobs pj JOIN orders o ON o.id = pj.order_id JOIN t ON t.attendance_id = o.attendance_id
  SET pj.created_at = o.created_at, pj.status = 'PRINTED', pj.processed_at = o.created_at;
UPDATE orders o JOIN t ON t.attendance_id = o.attendance_id
  SET o.business_date = DATE(CONVERT_TZ(o.created_at, '+00:00', '-03:00') - INTERVAL 5 HOUR);
UPDATE orders o JOIN (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY business_date ORDER BY created_at, id) AS n
    FROM orders WHERE daily_number > 100000
  ) r ON r.id = o.id
  SET o.daily_number = r.n;
DELETE FROM order_daily_counters;
INSERT INTO order_daily_counters (business_date, last_number)
  SELECT business_date, MAX(daily_number) FROM orders GROUP BY business_date;
`);

// ── Hoje: operação em andamento ─────────────────────────────────────────────
const openTables = tables.slice(0, 6);
const today = [];
for (const [index, table] of openTables.entries()) {
  const rounds = index < 2 ? 2 : 1;
  let order;
  for (let r = 0; r < rounds; r++) {
    order = await placeOrder(
      table,
      between(1, 4),
      r === 0 && index === 0 ? "Cliente com pressa" : undefined,
    );
  }
  today.push({
    table,
    attendanceId: order.attendance.id,
    lastOrderId: order.id,
  });
}
// Um pedido do cliente pelo QR Code (sem login), na mesa 7.
const qrTable = tables[6];
const burger = byName.get("Hambúrguer Clássico");
const juice = byName.get("Suco de Laranja");
token = undefined;
const qr = await call(
  `/tables/by-token/${qrTable.qrToken ?? "teste-mesa-7"}/orders`,
  {
    method: "POST",
    body: {
      customerName: "Maria",
      items: [
        { productId: String(burger.id), quantity: 2, notes: "um sem tomate" },
        { productId: String(juice.id), quantity: 2 },
      ],
    },
  },
);
// Mesa 8 chama o garçom.
await call(`/tables/by-token/teste-mesa-8/call-waiter`, {
  method: "POST",
  body: {},
}).catch((e) => console.warn(`Chamado de garçom não criado: ${e.message}`));
token = (
  await call("/auth/login", {
    method: "POST",
    body: credentials,
  })
).accessToken;
// Mesa 3 pede a conta; um pedido de hoje é cancelado.
await call(`/attendances/${today[2].attendanceId}/request-closing`, {
  method: "PATCH",
});
await call(`/orders/${today[1].lastOrderId}/cancel`, {
  method: "POST",
  body: { reason: "Item em falta na cozinha", restoreStock: true },
});

const summary = sql(`
SELECT CONCAT('Contas fechadas: ', COUNT(*), ' | faturamento: R$ ',
              FORMAT((SELECT SUM(amount) FROM payments WHERE status = 'PAID'), 2, 'pt_BR'))
FROM attendances WHERE status = 'CLOSED';
SELECT CONCAT('Pedidos: ', COUNT(*), ' (', SUM(status = 'CANCELLED'), ' cancelados)') FROM orders;
SELECT CONCAT('Atendimentos abertos hoje: ', COUNT(*)) FROM attendances WHERE status <> 'CLOSED' AND status <> 'CANCELLED';
`);
console.log(summary.trim());
console.log(`Pedido via QR (mesa 7): atendimento ${qr.attendanceId}`);

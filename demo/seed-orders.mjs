// Cria pedidos de teste pela API (como a equipe faria no painel).
const API = process.env.API_URL ?? "http://localhost:3333/api/v1";

async function call(path, options = {}, token) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(body)}`);
  return body;
}

const login = await call("/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "admin@admin.com", password: "admin" }),
});
const token = login.token ?? login.accessToken;
const products = await call("/products");
const byName = (name) => products.find((p) => p.name === name)?.id;
const tables = await call("/tables", {}, token);
const tableId = (number) => tables.find((t) => t.number === number).id;

const orders = [
  [1, [["Hambúrguer Clássico", 2, "sem cebola"], ["Batata Frita Grande", 1]], "Cliente com pressa"],
  [1, [["Refrigerante Lata", 2], ["Hambúrguer Clássico", 1]]],
  [2, [["X-Bacon Artesanal", 1, "ao ponto"], ["Suco de Laranja", 1, "sem açúcar"]]],
  [3, [["Hambúrguer Vegetariano", 2], ["Onion Rings", 1], ["Água com Gás", 2]]],
];
for (const [mesa, items, notes] of orders) {
  const created = await call(
    `/tables/${tableId(mesa)}/orders`,
    {
      method: "POST",
      body: JSON.stringify({
        items: items.map(([name, quantity, itemNotes]) => ({
          productId: String(byName(name)),
          quantity,
          ...(itemNotes ? { notes: itemNotes } : {}),
        })),
        ...(notes ? { notes } : {}),
      }),
    },
    token,
  );
  console.log(`Mesa ${mesa}: pedido #${created.dailyNumber} (atendimento ${created.attendance.id})`);
}

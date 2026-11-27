const base = `${process.env.REPRO_BASE_URL || "http://127.0.0.1:4000"}/api`;
const login = await fetch(`${base}/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "admin@pos.com", password: "password123" }),
});
const loginBody = await login.json();
console.log("login", login.status, JSON.stringify(loginBody).slice(0, 200));
const token = loginBody.accessToken;
const auth = { authorization: `Bearer ${token}`, "content-type": "application/json" };
const branches = await (await fetch(`${base}/branches`, { headers: auth })).json();
const items = await (await fetch(`${base}/menu-items`, { headers: auth })).json();
console.log("branches", branches.length, "items", items.length);
const item = items[0];
const body = {
  branchId: branches[0].id,
  type: "DINE_IN",
  items: [{
    menuItemId: item.id,
    addonIds: [],
    quantity: 1,
    unitPriceMinor: Math.round(item.price * 100),
    addonTotalMinor: 0,
    taxRule: {
      cgstRate: (item.taxRate ?? 0) / 2,
      sgstRate: (item.taxRate ?? 0) / 2,
      igstRate: 0,
      mode: "EXCLUSIVE",
      interState: false,
    },
  }],
  idempotencyKey: crypto.randomUUID(),
};
const response = await fetch(`${base}/orders`, {
  method: "POST",
  headers: { ...auth, "Idempotency-Key": crypto.randomUUID() },
  body: JSON.stringify(body),
});
console.log("order", response.status, (await response.text()).slice(0, 2000));

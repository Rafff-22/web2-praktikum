// Pengujian otomatis otorisasi API Modul 7 (REST + tRPC).
// Jalankan dari root proyek saat `npm run dev` dan MySQL menyala:
//   node scripts/test-modul7-api.mjs
// Password dibaca dari variabel lingkungan, tidak ditulis di berkas ini.

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ORIGIN = new URL(BASE).origin;
const adminEmail = process.env.ADMIN_EMAIL ?? "admin@umkm.local";
const customerEmail = process.env.CUSTOMER_EMAIL ?? "customer@umkm.local";
const adminPassword = process.env.ADMIN_PASSWORD;
const customerPassword = process.env.CUSTOMER_PASSWORD;

if (!adminPassword || !customerPassword) {
  console.error("Isi ADMIN_PASSWORD dan CUSTOMER_PASSWORD terlebih dahulu.");
  process.exit(1);
}

function parseSetCookies(res) {
  const lines =
    typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const cookies = {};

  for (const line of lines) {
    const pair = line.split(";")[0];
    const index = pair.indexOf("=");

    if (index > 0) {
      cookies[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
    }
  }

  return cookies;
}

function toCookieHeader(cookies) {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

async function login(email, password) {
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  const csrfCookies = parseSetCookies(csrfRes);
  const { csrfToken } = await csrfRes.json();

  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: toCookieHeader(csrfCookies),
    },
    body: new URLSearchParams({
      csrfToken,
      email,
      password,
      callbackUrl: `${BASE}/akun`,
    }),
  });

  const cookies = { ...csrfCookies, ...parseSetCookies(res) };
  const hasSession = Object.keys(cookies).some((name) =>
    name.endsWith("session-token"),
  );

  if (!hasSession) {
    throw new Error(
      `Login gagal untuk ${email} (status ${res.status}). Periksa email, password, dan server.`,
    );
  }

  return toCookieHeader(cookies);
}

async function call(method, path, { cookie, body } = {}) {
  const headers = {};
  let payload;

  if (method === "POST" || method === "PATCH" || method === "DELETE") {
    headers.Origin = ORIGIN;
  }

  if (cookie) {
    headers.Cookie = cookie;
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: payload,
    redirect: "manual",
  });

  const text = await res.text();
  let json = null;

  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return { status: res.status, json };
}

const results = [];

function record(scenario, request, expected, actual, extraOk = true) {
  results.push({
    scenario,
    request,
    expected,
    actual,
    pass: actual === expected && extraOk,
  });
}

const validBody = {
  name: "Produk Uji Otorisasi",
  description: "Produk untuk pengujian otorisasi Modul 7.",
  price: 10000,
  category: "Aksesori",
};

let createdId = null;
let deleted = false;
let adminCookie = "";

try {
  adminCookie = await login(adminEmail, adminPassword);
  const customerCookie = await login(customerEmail, customerPassword);

  // --- POST /api/products ---
  let r = await call("POST", "/api/products", { body: validBody });
  record("Tanpa cookie", "POST /api/products", 401, r.status,
    r.json?.error?.code === "UNAUTHENTICATED");

  r = await call("POST", "/api/products", { cookie: customerCookie, body: validBody });
  record("Cookie customer", "POST /api/products", 403, r.status,
    r.json?.error?.code === "FORBIDDEN");

  r = await call("POST", "/api/products", { cookie: adminCookie, body: validBody });
  createdId = r.json?.id ?? null;
  record("Cookie admin", "POST /api/products (body valid)", 201, r.status,
    Boolean(createdId));

  if (!createdId) {
    throw new Error("Produk uji tidak terbuat, pengujian PATCH dan DELETE dibatalkan.");
  }

  const target = `/api/products/${createdId}`;

  // --- PATCH ---
  r = await call("PATCH", target, { body: { price: 55000 } });
  record("Tanpa cookie", "PATCH /api/products/{id}", 401, r.status,
    r.json?.error?.code === "UNAUTHENTICATED");

  r = await call("PATCH", target, { cookie: customerCookie, body: { price: 55000 } });
  record("Cookie customer", "PATCH /api/products/{id}", 403, r.status,
    r.json?.error?.code === "FORBIDDEN");

  r = await call("PATCH", target, { cookie: adminCookie, body: { price: 55000 } });
  record("Cookie admin", "PATCH /api/products/{id} {price:55000}", 200, r.status,
    r.json?.price === 55000);

  // --- DELETE ---
  r = await call("DELETE", target);
  record("Tanpa cookie", "DELETE /api/products/{id}", 401, r.status,
    r.json?.error?.code === "UNAUTHENTICATED");

  r = await call("DELETE", target, { cookie: customerCookie });
  record("Cookie customer", "DELETE /api/products/{id}", 403, r.status,
    r.json?.error?.code === "FORBIDDEN");

  r = await call("DELETE", target, { cookie: adminCookie });
  deleted = r.status === 204;
  record("Cookie admin", "DELETE /api/products/{id}", 204, r.status);

  // --- GET publik ---
  r = await call("GET", "/api/products");
  record("Tanpa cookie", "GET /api/products", 200, r.status, Array.isArray(r.json));

  // --- tRPC addProduct ---
  r = await call("POST", "/api/trpc/addProduct", { body: validBody });
  record("Tanpa cookie", "POST /api/trpc/addProduct", 401, r.status);

  r = await call("POST", "/api/trpc/addProduct", { cookie: customerCookie, body: validBody });
  record("Cookie customer", "POST /api/trpc/addProduct", 403, r.status);

  r = await call("POST", "/api/trpc/addProduct", { cookie: adminCookie, body: validBody });
  const trpcId = r.json?.result?.data?.id ?? null;
  record("Cookie admin", "POST /api/trpc/addProduct", 200, r.status, Boolean(trpcId));

  if (trpcId) {
    await call("DELETE", `/api/products/${trpcId}`, { cookie: adminCookie });
  }
} catch (error) {
  console.error(`\nPengujian dihentikan: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (createdId && !deleted && adminCookie) {
    try {
      await call("DELETE", `/api/products/${createdId}`, { cookie: adminCookie });
    } catch {
      console.error(`Hapus manual produk uji dengan id ${createdId}.`);
    }
  }
}

if (results.length > 0) {
  console.log("\n| No | Skenario | Request | Diharapkan | Hasil | Status |");
  console.log("|---|---|---|---|---|---|");

  results.forEach((item, index) => {
    console.log(
      `| ${index + 1} | ${item.scenario} | ${item.request} | ${item.expected} | ${item.actual} | ${item.pass ? "LULUS" : "GAGAL"} |`,
    );
  });

  const failed = results.filter((item) => !item.pass).length;
  console.log(`\nTotal: ${results.length} skenario, ${results.length - failed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

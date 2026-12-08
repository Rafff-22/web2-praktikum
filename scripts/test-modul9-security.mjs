// Pengujian otomatis keamanan Modul 9 (Origin, auth, validasi, mass assignment, 404).
// Jalankan dari root proyek saat `npm run dev` dan MySQL menyala:
//   node scripts/test-modul9-security.mjs
// Password dibaca dari variabel lingkungan, tidak ditulis di berkas ini.
// CSP dan header keamanan TIDAK diuji di sini: itu hanya aktif pada build produksi (lihat Langkah 15).

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ORIGIN = new URL(BASE).origin;
const OTHER_ORIGIN = "https://situs-lain.example";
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

// origin: string = kirim header Origin itu; null = jangan kirim Origin sama sekali.
// rawBody: kirim string mentah (untuk uji JSON tidak valid).
async function call(method, path, { cookie, body, rawBody, origin = ORIGIN } = {}) {
  const headers = {};
  let payload;

  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;

  if (rawBody !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = rawBody;
  } else if (body !== undefined) {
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

function record(scenario, request, expected, r, check = () => true, note = "") {
  const code = r.json?.error?.code ?? "";
  results.push({
    scenario,
    request,
    expected,
    actual: code ? `${r.status} ${code}` : String(r.status),
    // Jika "expected" memuat kode (mis. "403 FORBIDDEN"), kode harus cocok; jika hanya status, bandingkan status saja.
    pass: expected.startsWith(String(r.status)) && (!expected.includes(" ") || expected.includes(code)) && check(r),
    note,
  });
}

function bodyOf(r) {
  return r.json?.data ?? r.json;
}

const createdIds = [];
let adminCookie = "";

try {
  adminCookie = await login(adminEmail, adminPassword);
  const customerCookie = await login(customerEmail, customerPassword);

  // Pakai kategori yang benar-benar ada di data pengguna (bukan angka tebakan).
  const list = await call("GET", "/api/products");
  const items = Array.isArray(list.json) ? list.json : list.json?.data ?? [];
  const category = items[0]?.category;

  if (!category) {
    throw new Error("Tidak ada produk di GET /api/products untuk mengambil kategori yang valid.");
  }

  const validBody = {
    name: "Produk Uji Keamanan",
    description: "Produk untuk pengujian keamanan Modul 9.",
    price: 15000,
    category,
  };

  // ---------- Urutan pemeriksaan: Origin -> 401 -> 403 ----------
  let r = await call("POST", "/api/products", { body: validBody });
  record("Belum login, Origin sah", "POST /api/products", "401 UNAUTHENTICATED", r);

  r = await call("POST", "/api/products", { body: validBody, origin: OTHER_ORIGIN });
  record("Origin berbeda, tanpa login", "POST /api/products", "403 CROSS_ORIGIN_REQUEST", r,
    () => true, "Origin dicek sebelum session");

  r = await call("POST", "/api/products", { body: validBody, origin: null });
  record("Tanpa header Origin, tanpa login", "POST /api/products", "403 ORIGIN_REQUIRED", r);

  r = await call("POST", "/api/products", { cookie: adminCookie, body: validBody, origin: OTHER_ORIGIN });
  record("Admin sah tetapi Origin berbeda", "POST /api/products", "403 CROSS_ORIGIN_REQUEST", r);

  r = await call("POST", "/api/products", { cookie: adminCookie, body: validBody, origin: null });
  record("Admin sah tetapi tanpa Origin", "POST /api/products", "403 ORIGIN_REQUIRED", r);

  r = await call("POST", "/api/products", { cookie: customerCookie, body: validBody });
  record("Customer, Origin sah", "POST /api/products", "403 FORBIDDEN", r);

  // ---------- Admin membuat produk (dasar untuk PATCH/DELETE) ----------
  r = await call("POST", "/api/products", { cookie: adminCookie, body: validBody });
  const createdId = bodyOf(r)?.id ?? null;
  if (createdId) createdIds.push(createdId);
  record("Admin, Origin sah", "POST /api/products", "201", r, () => Boolean(createdId));

  if (!createdId) {
    throw new Error("Produk uji tidak terbuat; pengujian PATCH dan DELETE dibatalkan.");
  }

  const target = `/api/products/${createdId}`;

  // ---------- PATCH ----------
  r = await call("PATCH", target, { body: { price: 20000 } });
  record("Belum login", "PATCH /api/products/{id}", "401 UNAUTHENTICATED", r);

  r = await call("PATCH", target, { cookie: customerCookie, body: { price: 20000 } });
  record("Customer", "PATCH /api/products/{id}", "403 FORBIDDEN", r);

  r = await call("PATCH", target, { cookie: adminCookie, body: { price: 20000 }, origin: OTHER_ORIGIN });
  record("Admin, Origin berbeda", "PATCH /api/products/{id}", "403 CROSS_ORIGIN_REQUEST", r);

  r = await call("PATCH", target, { cookie: adminCookie, body: { price: 20000 }, origin: null });
  record("Admin, tanpa Origin", "PATCH /api/products/{id}", "403 ORIGIN_REQUIRED", r);

  r = await call("PATCH", target, { cookie: adminCookie, body: { price: 20000 } });
  record("Admin, Origin sah", "PATCH /api/products/{id} {price:20000}", "200", r,
    (x) => Number(bodyOf(x)?.price) === 20000);

  // ---------- DELETE ditolak (produk uji tetap ada) ----------
  r = await call("DELETE", target);
  record("Belum login", "DELETE /api/products/{id}", "401 UNAUTHENTICATED", r);

  r = await call("DELETE", target, { cookie: customerCookie });
  record("Customer", "DELETE /api/products/{id}", "403 FORBIDDEN", r);

  r = await call("DELETE", target, { cookie: adminCookie, origin: OTHER_ORIGIN });
  record("Admin, Origin berbeda", "DELETE /api/products/{id}", "403 CROSS_ORIGIN_REQUEST", r);

  r = await call("DELETE", target, { cookie: adminCookie, origin: null });
  record("Admin, tanpa Origin", "DELETE /api/products/{id}", "403 ORIGIN_REQUIRED", r);

  // ---------- Validasi, JSON, mass assignment ----------
  r = await call("POST", "/api/products", {
    cookie: adminCookie,
    body: { ...validBody, name: "", price: -1000 },
  });
  record("Input tidak valid (name kosong, price -1000)", "POST /api/products", "400 VALIDATION_ERROR", r);

  r = await call("POST", "/api/products", { cookie: adminCookie, rawBody: "{ bukan json" });
  record("Body bukan JSON", "POST /api/products", "400 INVALID_JSON", r);

  r = await call("POST", "/api/products", {
    cookie: adminCookie,
    body: { ...validBody, id: "id-palsu", role: "admin" },
  });
  const massId = bodyOf(r)?.id ?? null;
  if (massId) createdIds.push(massId);
  record("Field tambahan id dan role", "POST /api/products", "201", r,
    (x) => Boolean(massId) && massId !== "id-palsu" && bodyOf(x)?.role === undefined,
    "id dibuat server, role dibuang");

  // ---------- ID tidak ditemukan ----------
  r = await call("PATCH", "/api/products/id-tidak-ada", { cookie: adminCookie, body: { price: 1000 } });
  record("Admin, ID tidak ada", "PATCH /api/products/id-tidak-ada", "404 PRODUCT_NOT_FOUND", r);

  r = await call("DELETE", "/api/products/id-tidak-ada", { cookie: adminCookie });
  record("Admin, ID tidak ada", "DELETE /api/products/id-tidak-ada", "404 PRODUCT_NOT_FOUND", r);

  // ---------- Pembersihan + admin berhasil DELETE ----------
  r = await call("DELETE", target, { cookie: adminCookie });
  if (r.status === 204) createdIds.splice(createdIds.indexOf(createdId), 1);
  record("Admin, Origin sah", "DELETE /api/products/{id}", "204", r);

  r = await call("DELETE", target, { cookie: adminCookie });
  record("Admin, ID sama dihapus lagi", "DELETE /api/products/{id}", "404 PRODUCT_NOT_FOUND", r);

  // ---------- GET publik ----------
  r = await call("GET", "/api/products", { origin: null });
  record("Pengunjung, tanpa Origin", "GET /api/products", "200", r,
    (x) => (Array.isArray(x.json) ? x.json : x.json?.data ?? []).length > 0);

  // ---------- tRPC addProduct ----------
  r = await call("POST", "/api/trpc/addProduct", { body: validBody });
  record("Belum login", "POST /api/trpc/addProduct", "401", r);

  r = await call("POST", "/api/trpc/addProduct", { cookie: customerCookie, body: validBody });
  record("Customer", "POST /api/trpc/addProduct", "403", r);

  r = await call("POST", "/api/trpc/addProduct", { cookie: adminCookie, body: validBody, origin: OTHER_ORIGIN });
  record("Admin, Origin berbeda", "POST /api/trpc/addProduct", "403 CROSS_ORIGIN_REQUEST", r);

  r = await call("POST", "/api/trpc/addProduct", { cookie: adminCookie, body: validBody });
  const trpcId = r.json?.result?.data?.id ?? r.json?.result?.data?.json?.id ?? null;
  if (trpcId) createdIds.push(trpcId);
  record("Admin, Origin sah", "POST /api/trpc/addProduct", "200", r, () => Boolean(trpcId));
} catch (error) {
  console.error(`\nPengujian dihentikan: ${error.message}`);
  process.exitCode = 1;
} finally {
  // Hapus semua produk uji yang tersisa.
  for (const id of createdIds) {
    try {
      await call("DELETE", `/api/products/${id}`, { cookie: adminCookie });
    } catch {
      console.error(`Hapus manual produk uji dengan id ${id}.`);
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
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, mocks = {}, globals = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  vm.runInNewContext(js, { exports, Response, ...globals, require: name => { if (!(name in mocks)) throw Error(name); return mocks[name]; } });
  return exports;
}
const { createOverviewRefresh } = load("src/lib/planning/refresh.ts");
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test("background reads coalesce and reuse a recent private browser snapshot across wallet navigation", async () => {
  let now = 0, calls = 0;
  const wait = deferred(), values = [];
  const c = createOverviewRefresh(() => { calls++; return wait.promise; }, v => values.push(v), () => now);
  const a = c.refresh(), b = c.refresh();
  assert.equal(a,b); assert.equal(calls,1);
  wait.resolve("fresh"); await a;
  now = 29000; await c.refresh(); assert.equal(calls,1);
  now = 30001; await c.refresh(); assert.equal(calls,2);
  assert.equal(values.length,2);
});
test("fresh page data prevents another mount fetch and supersedes an older background response", async () => {
  const wait = deferred(), values = [];
  let calls = 0;
  const c = createOverviewRefresh(() => { calls++; return wait.promise; }, v => values.push(v));
  const old = c.refresh(); c.hydrate("new page data"); wait.resolve("stale balance"); await old;
  assert.deepEqual(values,["new page data"]); assert.equal(c.value(),"new page data");
  await c.refresh(); assert.equal(calls,1);
});
test("mutation invalidation suppresses stale balances and coalesces into one fresh follow-up", async () => {
  const old = deferred(), fresh = deferred(), values = [];
  let calls = 0;
  const c = createOverviewRefresh(() => ++calls === 1 ? old.promise : fresh.promise, v => values.push(v));
  const pending = c.refresh(); c.refresh(true); c.refresh(true);
  old.resolve("before mutation");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls,2); assert.equal(values.length,0);
  fresh.resolve("after mutation"); await pending;
  assert.deepEqual(values,["after mutation"]);
});
test("failed reads do not leave a permanent in-flight lock", async () => {
  let calls = 0;
  const c = createOverviewRefresh(async () => { if (++calls === 1) throw Error("Offline"); return "recovered"; }, () => {});
  await assert.rejects(c.refresh(),/Offline/); await c.refresh(); assert.equal(c.value(),"recovered");
});
test("failed overview responses can retry immediately instead of being retained as fresh data", async () => {
  let calls = 0;
  const c = createOverviewRefresh(async () => ({ status: ++calls === 1 ? "error" : "ready" }), () => {}, Date.now, 30000, v => v.status !== "error");
  await c.refresh(); await c.refresh(); assert.equal(calls,2); assert.equal(c.value().status,"ready");
});

function routeFixture({ signedIn = true, role = "USER", status = "ACTIVE", permissionsError = false } = {}) {
  const calls = [];
  const { GET } = load("src/app/dashboard/overview/route.ts", {
    "@/lib/supabase/server": { createClient: async () => ({ auth: { getClaims: async () => ({ data: signedIn ? { claims: { sub: "owner", role: "authenticated" } } : null, error: null }) } }) },
    "@/lib/auth/roles": { readAccountAccess: async () => { calls.push("access"); if (permissionsError) throw Error("Unavailable"); return { role, status }; } },
    "@/lib/planning/data": { loadOverview: async () => { calls.push("overview"); return { status: "ready", data: { unread: 0, balances: [], notifications: [] } }; } },
  });
  return { GET, calls };
}
test("overview GET is private and uncached with no Server Action dispatcher", async () => {
  const f = routeFixture(), response = await f.GET();
  assert.equal(response.status,200); assert.match(response.headers.get("cache-control"),/private, no-store/);
  assert.equal(response.headers.get("vary"),"Cookie"); assert.equal((await response.json()).status,"ready");
  assert.deepEqual(f.calls,["access","overview"]);
});
test("overview endpoint denies signed-out, suspended and admin callers before private reads", async () => {
  for (const [options,status] of [[{ signedIn: false },401],[{ status: "SUSPENDED" },403],[{ role: "ADMIN" },403],[{ permissionsError: true },503]]) {
    const f = routeFixture(options), response = await f.GET();
    assert.equal(response.status,status); assert.equal(f.calls.includes("overview"),false);
    assert.match(response.headers.get("cache-control"),/no-store/);
  }
});

const { selectSnapshotPage } = load("src/lib/finance/pagination.ts");
test("small-wallet pagination selects already-validated rows and clamps invalid page numbers", () => {
  const records = Array.from({ length: 23 }, (_, i) => ({ transaction_id: String(i) }));
  const snapshot = { transactions: records.slice(0,10), cachedTransactions: records, page: 1, pageSize: 10, pages: 3, count: 23 };
  assert.equal(selectSnapshotPage(snapshot,"2").transactions[0].transaction_id,"10");
  assert.equal(selectSnapshotPage(snapshot,"999").transactions.length,3);
  assert.equal(selectSnapshotPage(snapshot,"bad").page,1);
  assert.equal(selectSnapshotPage(snapshot,null).page,1);
  const large = { ...snapshot, cachedTransactions: undefined, page: 2 };
  assert.equal(selectSnapshotPage(large,"3"),large);
});
test("small history links avoid prefetch/server navigation and preserve modified clicks", () => {
  const jsx = (type,props) => ({ type,props }); const pushed = [];
  const History = load("src/components/finance/TransactionHistory.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx }, "next/link": { default: "next-link" }, "lucide-react": {},
    "@/lib/finance/money": { formatDate: v => v, formatMoney: v => v },
  }, { window: { history: { pushState: (_s,_t,url) => pushed.push(url) } } }).default;
  const snapshot = { transactions: [], cachedTransactions: [], count: 20, page: 1, pages: 2, pageSize: 10 };
  function findPageLink(node) {
    if (!node || typeof node !== "object") return null;
    if (typeof node.type === "function" && node.props.label === "Next transactions page") return node.type(node.props);
    for (const child of [node.props?.children].flat(Infinity)) { const found = findPageLink(child); if (found) return found; }
    return null;
  }
  const local = findPageLink(History({ bankId: "wallet", snapshot, disabled: false }));
  assert.equal(local.type,"a");
  local.props.onClick({ button: 0, ctrlKey: true, preventDefault() { throw Error("Modified clicks must open normally"); } });
  assert.equal(pushed.length,0);
  let prevented = false;
  local.props.onClick({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented,true); assert.equal(pushed[0],"/dashboard?bank=wallet&page=2");
  const server = findPageLink(History({ bankId: "wallet", snapshot: { ...snapshot, cachedTransactions: undefined }, disabled: false }));
  assert.equal(server.type,"next-link");
});

test("login preparation is bounded, ignores user data and tolerates unavailable services", async () => {
  const requests = [];
  const { HEAD } = load("src/app/login/prepare/route.ts", {}, {
    URL, AbortSignal, process: { env: {
      NEXT_PUBLIC_SUPABASE_URL: "https://auth.example", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "public",
      KV_REST_API_URL: "https://redis.example", KV_REST_API_TOKEN: "private",
    } },
    fetch: async (url, options) => {
      requests.push([url.href, options]);
      throw Error("offline");
    },
  });
  const request = site => new Request("https://site.example/login/prepare?ignored=value", {
    method: "HEAD", headers: { "sec-fetch-site": site, cookie: "unused=true" },
  });
  await HEAD(request("cross-site"));
  assert.equal(requests.length, 0);
  const [response] = await Promise.all([HEAD(request("same-origin")), HEAD(request("same-origin"))]);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(requests.map(([url]) => url), ["https://redis.example/ping", "https://auth.example/auth/v1/health"]);
  for (const [, options] of requests) {
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.cookie, undefined);
    assert.equal(options.body, undefined);
  }
});

test("UI preparation runs once across touch, pointer and keyboard and retries after failure", async () => {
  const { preloadOnIntent } = load("src/lib/preload.ts");
  let attempts = 0;
  const intent = preloadOnIntent(async () => { if (++attempts === 1) throw Error("offline"); });
  intent.onPointerEnter();
  intent.onPointerDown();
  assert.equal(attempts, 1);
  await new Promise(resolve => setImmediate(resolve));
  intent.onFocus();
  intent.onPointerEnter();
  assert.equal(attempts, 2);
});

test("notifications reuse only a complete first page from the overview", async () => {
  const jsx = (type, props) => ({ type, props });
  for (const [count, page, expected] of [[0, 1, 0], [19, 1, 0], [20, 1, 1], [19, 2, 1]]) {
    let reads = 0;
    const query = { select: () => query, eq: () => query, order: () => query,
      range: async () => { reads++; return { data: [], count }; } };
    const user = { id: "owner" };
    const Page = load("src/app/dashboard/notifications/page.tsx", {
      "react/jsx-runtime": { jsx, jsxs: jsx }, "next/link": {},
      "@/components/banks/BankHeader": {}, "@/components/planning/NotificationList": {},
      "@/lib/auth/roles": { loadUserPageData: async read => ({ user, data: await read({ user, supabase: { from: () => query } }) }) },
      "@/lib/planning/data": { loadOverview: async () => ({ status: "ready", data: { notifications: Array(count).fill({ id: "notice" }) } }), parseNotice: v => v },
    }).default;
    await Page({ searchParams: Promise.resolve({ page: String(page) }) });
    assert.equal(reads, expected);
  }
});

test("returning to the directory after a transaction bypasses the old balance without an immediate read", async () => {
  let calls = 0;
  const c = createOverviewRefresh(async () => ++calls, () => {});
  await c.refresh();
  c.invalidate();
  assert.equal(c.value(), undefined);
  assert.equal(calls, 1);
  await Promise.all([c.refresh(), c.refresh()]);
  assert.equal(calls, 2);
  assert.equal(c.value(), 2);
});

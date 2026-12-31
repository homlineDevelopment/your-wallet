import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

test("wallet tabs reuse loaded data, preserve pagination and support browser navigation", () => {
  let params = new URLSearchParams("bank=wallet-id&page=3");
  let navigations = 0;
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    "@/lib/preload": { preloadOnIntent: () => ({}) },
    react: { useState: initial => [initial, () => {}], useTransition: () => [false, () => {}], useEffect: () => {} },
    "@/components/planning/PlanningProvider": { usePlanning: () => ({ refresh: async () => {} }) },
    "@/lib/finance/pagination": { selectSnapshotPage: snapshot => snapshot },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "next/link": { default: "link" },
    "next/dynamic": { default: () => "summary" },
    "next/navigation": {
      useSearchParams: () => params,
      useRouter: () => ({ refresh: () => { throw Error("Unexpected server request"); } }),
    },
    "lucide-react": {},
  };
  const js = ts.transpileModule(fs.readFileSync("src/components/finance/BankWorkspace.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(js, {
    exports, URLSearchParams,
    window: { history: { pushState: (_state, _title, url) => {
      navigations++;
      params = new URL(url, "https://example.com").searchParams;
    } } },
    require: name => dependencies[name] ?? { default: name },
  });
  const props = { bank: { id: "wallet-id", name: "Personal" }, username: "owner", snapshot: null, today: "2026-12-15" };
  function tabs(tree) {
    if (!tree || typeof tree !== "object") return [];
    if (tree.type === "nav" && tree.props["aria-label"] === "Wallet views") return tree.props.children;
    return [tree.props?.children].flat(Infinity).flatMap(tabs);
  }
  const render = () => tabs(exports.default(props));
  let links = render();
  assert.equal(links[0].props["aria-current"], "page");
  let prevented = false;
  links[1].props.onClick({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(navigations, 1);
  assert.equal(params.get("tab"), "summary");
  assert.equal(params.get("page"), "3");
  links = render();
  assert.equal(links[1].props["aria-current"], "page");
  // Next's history integration exposes restored search params on back/forward.
  params = new URLSearchParams("bank=wallet-id&page=3");
  assert.equal(render()[0].props["aria-current"], "page");
  render()[1].props.onClick({ button: 0, ctrlKey: true, preventDefault() { throw Error("Modified click must open normally"); } });
  assert.equal(navigations, 1);
});

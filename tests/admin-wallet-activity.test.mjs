import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const jsx = (type, props) => ({ type, props });
function find(node, type) {
  if (!node || typeof node !== "object") return;
  if (node.type === type) return node.props;
  for (const child of [node.props?.children].flat(Infinity)) {
    const match = find(child, type);
    if (match) return match;
  }
}

function fixture(ok) {
  const states = [], calls = [], tasks = [];
  let index = 0;
  const dependencies = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useRef: value => ({ current: value }),
      useState(value) {
        const key = index++;
        if (!(key in states)) states[key] = value;
        return [states[key], next => { states[key] = next; }];
      },
      useTransition: () => [false, run => tasks.push(run())],
    },
    "next/navigation": { unstable_rethrow: error => { throw error; } },
    "@/app/admin/actions": { changeAccountStatus: async input => {
      calls.push({ ...input });
      return { ok, message: ok ? "Updated" : "Denied" };
    } },
    "@/components/finance/FinanceDialog": { default: "dialog" },
    "./AdminDirectory": { default: "directory" },
    "./Admin.module.css": { default: {} },
  };
  const source = fs.readFileSync("src/components/admin/AdminWalletActivity.tsx", "utf8");
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: name => dependencies[name] });
  const render = () => { index = 0; return exports.default({ filters: {}, activity: [] }); };
  return { render, calls, tasks };
}

test("activity changes access only after confirmation, trims the reason and prevents duplicate requests", async () => {
  for (const status of ["ACTIVE", "SUSPENDED"]) {
    const { render, calls, tasks } = fixture(true);
    find(render(), "directory").onStatus({ user_id: "member", status });
    find(render(), "textarea").onChange({ target: { value: "   " } });
    find(render(), "form").action();
    assert.equal(calls.length, 0);
    find(render(), "textarea").onChange({ target: { value: "  Review  " } });
    const submit = find(render(), "form").action;
    submit();
    submit();
    await Promise.all(tasks);
    assert.deepEqual(calls, [{ userId: "member", status: status === "ACTIVE" ? "SUSPENDED" : "ACTIVE", reason: "Review" }]);
    assert.equal(find(render(), "dialog"), undefined);
    assert.equal(find(render(), "p").role, "status");
  }
});

test("cancel does not write and failure keeps the reason visible", async () => {
  const { render, calls, tasks } = fixture(false);
  const account = { user_id: "member", status: "ACTIVE" };
  find(render(), "directory").onStatus(account);
  find(render(), "dialog").onClose();
  assert.equal(calls.length, 0);
  find(render(), "directory").onStatus(account);
  find(render(), "textarea").onChange({ target: { value: "Review" } });
  find(render(), "form").action();
  await Promise.all(tasks);
  assert.equal(find(render(), "textarea").value, "Review");
  assert.equal(find(render(), "p").role, "alert");
});

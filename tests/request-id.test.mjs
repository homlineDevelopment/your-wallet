import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(crypto) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync("src/lib/request-id.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(js, { exports, crypto });
  return exports.createRequestId;
}

test("HTTP preview without randomUUID generates valid, distinct v4 request IDs", () => {
  const generate = load({ getRandomValues: bytes => webcrypto.getRandomValues(bytes) });
  const ids = Array.from({ length: 100 }, () => generate());
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(new Set(ids).size, ids.length);
});

test("uses native randomUUID when available", () => {
  const expected = "01234567-89ab-4def-8123-456789abcdef";
  assert.equal(load({ randomUUID: () => expected })(), expected);
});

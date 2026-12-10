import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

test("password toggle reveals and hides the same value without submitting or blurring", () => {
  let visible = false;
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    react: { forwardRef: render => render, useState: () => [visible, update => { visible = update(visible); }] },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "lucide-react": { Eye: "eye", EyeOff: "eye-off", Lock: "lock" },
    "./TextField": { default: "input-field" },
  };
  const js = ts.transpileModule(fs.readFileSync("src/components/ui/PasswordField.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(js, { exports, require: name => dependencies[name] });
  const props = { id: "test-password", value: "example-value", disabled: false };
  const render = () => exports.default(props, null);
  let field = render();
  assert.equal(field.props.type, "password");
  assert.equal(field.props.trailing.props.type, "button");
  let prevented = false;
  field.props.trailing.props.onPointerDown({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  field.props.trailing.props.onClick();
  field = render();
  assert.equal(field.props.type, "text");
  assert.equal(field.props.value, props.value);
  assert.equal(field.props.trailing.props["aria-label"], "Hide password");
  assert.equal(field.props.trailing.props["aria-pressed"], true);
  field.props.trailing.props.onClick();
  field = render();
  assert.equal(field.props.type, "password");
  assert.equal(field.props.value, props.value);
  assert.equal(exports.default({ ...props, disabled: true }, null).props.trailing.props.disabled, true);
});

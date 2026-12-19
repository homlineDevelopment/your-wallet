import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
function load(file, mocks) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,"utf8"), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText, {exports,require:name=>{if(name in mocks)return mocks[name];throw Error(name);}});
  return exports;
}
const jsx = (type, props) => ({type,props});
function find(tree, predicate) {
  if(!tree || typeof tree!=="object")return null;
  if(predicate(tree))return tree;
  for(const child of [tree.props?.children].flat(Infinity)){const found=find(child,predicate);if(found)return found;}
  return null;
}
test("wallet dialog blocks missing typed confirmation and duplicate deletion submissions", async()=>{
  for(const confirmation of ["", "wrong", "DELETE", "delete"]){
    let index=0,deleted=0; const calls=[],tasks=[];
    const Dialog=load("src/components/banks/DeleteWalletDialog.tsx",{
      "react/jsx-runtime":{jsx,jsxs:jsx},
      react:{useRef:value=>({current:value}),useState:initial=>[index++===0?confirmation:initial,()=>{}],useTransition:()=>[false,cb=>tasks.push(cb())]},
      "next/navigation":{unstable_rethrow:e=>{throw e}},"lucide-react":{},
      "@/components/ui/TextField":{default:"field"},"@/components/finance/FinanceDialog":{default:"dialog"},
      "@/app/dashboard/wallet-actions":{deleteWallet:async input=>{calls.push(input);return {ok:true,message:"Deleted"}}},
    }).default;
    const tree=Dialog({wallet:{id:"wallet",name:"Personal"},onClose(){},onDeleted(){deleted++}});
    const button=find(tree,n=>n.type==="button"&&n.props.onClick?.name==="remove");
    assert.equal(button.props.disabled,confirmation!=="delete");
    assert.equal(find(tree,n=>n.type==="field").props.label,'Type "delete" to confirm');
    button.props.onClick();button.props.onClick();await Promise.all(tasks);
    assert.equal(calls.length,confirmation==="delete"?1:0);
    assert.equal(deleted,confirmation==="delete"?1:0);
    if(calls.length)assert.equal(JSON.stringify(calls[0]),JSON.stringify({walletId:"wallet",confirmation:"delete"}));
  }
});
test("signup form propagates a successful server redirect instead of displaying it as an error",async()=>{
  const redirect={digest:"NEXT_REDIRECT"};let requests=0;
  const Form=load("src/components/auth/RegisterForm.tsx",{
    "react/jsx-runtime":{jsx,jsxs:jsx},react:{useState:value=>[value,()=>{}]},"next/link":{default:"link"},"lucide-react":{},
    "next/navigation":{unstable_rethrow:e=>{if(e===redirect)throw e}},
    "@/app/auth/actions":{register:async()=>{requests++;throw redirect}},
    "@/components/ui/TextField":{default:"field"},"@/components/ui/PasswordField":{default:"password"},"@/components/ui/SubmitButton":{default:"submit"},
    "@/lib/auth/validation":{validPassword:()=>true},"@/lib/auth/phone":{normalizePhone:()=>"+919876543210"},
  }).default;
  const form=find(Form(),n=>n.type==="form");const data=new FormData();
  for(const [key,value] of Object.entries({fullName:"Alice",email:"alice@example.invalid",phone:"9876543210",password:"abcdef",confirm:"abcdef"}))data.set(key,value);
  await assert.rejects(form.props.action(data),e=>e===redirect);assert.equal(requests,1);
});

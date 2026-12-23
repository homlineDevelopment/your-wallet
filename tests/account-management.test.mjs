import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const actor = "aaaaaaaa-0000-4000-8000-000000000001", member = "bbbbbbbb-0000-4000-8000-000000000002";
function load(path, deps) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, URL, process: { env: { NEXT_PUBLIC_SITE_URL: "https://wallet.example.invalid" } }, require: name => { if (!(name in deps)) throw Error(name); return deps[name]; } });
  return exports;
}
function fixture(options = {}) {
  const calls = [];
  const supabase = { rpc: async (name, args) => { calls.push(["rpc",name,args]); return { data: "member@example.invalid", error: options.targetDenied ? {} : null }; } };
  const deps = {
    "next/cache": { revalidatePath: path => calls.push(["refresh",path]) },
    "@/lib/auth/roles": { requireAdmin: async () => { calls.push(["guard"]); if (options.denied) throw Error("denied"); return { user: { id:actor }, supabase }; },
      requireSession: async () => { calls.push(["guard"]); if (options.denied) throw Error("denied"); return { user: { id:actor }, supabase }; } },
    "@/lib/auth/rate-limit": { allowAuth: async () => !options.limited },
    "@/lib/finance/validation": { validUuid: value => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value) },
    "@/lib/banks/validation": { normalizeWalletName: value => typeof value === "string" ? value.trim() : null },
    "@/lib/supabase/admin": { createAdminClient: () => { calls.push(["privileged"]); return { auth: {
      admin: { deleteUser: async (...args) => { calls.push(["delete",...args]); return { error: options.authError ? {} : null }; } },
      resetPasswordForEmail: async (...args) => { calls.push(["email",...args]); return { error: options.authError ? {} : null }; },
    } }; } },
  };
  return { calls, actions: load("src/app/admin/account-actions.ts",deps), wallets: load("src/app/dashboard/wallet-actions.ts",deps) };
}
test("account operations guard before privileged work and reject invalid, self, unconfirmed and unauthorized targets", async () => {
  const input = { userId:member, action:"delete", confirmed:true };
  const denied = fixture({ denied:true });
  await assert.rejects(denied.actions.manageUserAccount(input));
  assert.deepEqual(denied.calls,[["guard"]]);
  for (const value of [{ ...input,userId:actor },{ ...input,userId:"invalid" },{ ...input,confirmed:false },{ ...input,action:"promote" }]) {
    const f=fixture(); assert.equal((await f.actions.manageUserAccount(value)).ok,false);
    assert.equal(f.calls.some(c=>c[0]==="privileged"),false);
  }
  for (const opts of [{limited:true},{targetDenied:true}]) {
    const f=fixture(opts); assert.equal((await f.actions.manageUserAccount(input)).ok,false);
    assert.equal(f.calls.some(c=>c[0]==="privileged"),false);
  }
});
test("account deletion uses Auth hard deletion; recovery email uses canonical target email and a fixed site callback", async () => {
  const f=fixture();
  assert.equal((await f.actions.manageUserAccount({userId:member,action:"delete",confirmed:true})).ok,true);
  assert.deepEqual(f.calls.find(c=>c[0]==="delete"),["delete",member,false]);
  const reset=fixture();
  assert.equal((await reset.actions.manageUserAccount({userId:member,action:"reset-password",confirmed:true,email:"attacker@example.invalid"})).ok,true);
  assert.equal(JSON.stringify(reset.calls.find(c=>c[0]==="email")),JSON.stringify(["email","member@example.invalid",{redirectTo:"https://wallet.example.invalid/auth/recovery"}]));
  assert.equal(reset.calls.some(c=>c[0]==="delete"),false);
  assert.equal((await fixture({authError:true}).actions.manageUserAccount({userId:member,action:"delete",confirmed:true})).ok,false);
});
test("wallet action requires confirmation and delegates ownership to the guarded RPC without accepting an owner", async () => {
  const f=fixture();
  for (const confirmation of [undefined, "", "DELETE", " delete", "wrong", true]) {
    assert.equal((await f.wallets.deleteWallet({walletId:member,confirmation,confirmed:true})).ok,false);
  }
  assert.equal(f.calls.some(c=>c[0]==="rpc"),false);
  assert.equal((await f.wallets.deleteWallet({walletId:member,confirmation:"delete",userId:"spoof"})).ok,true);
  assert.equal(JSON.stringify(f.calls.find(c=>c[0]==="rpc")),JSON.stringify(["rpc","delete_own_wallet",{p_wallet_id:member}]));
});

function recovery(options={}) {
  const calls=[];
  const actions=load("src/app/auth/recovery/actions.ts",{
    "next/navigation":{redirect:path=>{throw Error(path)}},
    "@/lib/auth/validation":{validPassword:value=>typeof value==="string"&&value==="StrongPassword1!"},
    "@/lib/auth/rate-limit":{allowAuth:async()=>!options.limited},
    "@/lib/supabase/server":{createClient:async()=>({auth:{
      verifyOtp:async args=>{calls.push(["verify",args]);return {error:options.invalid?{}:null,data:{user:{email_confirmed_at:"yes",is_anonymous:false}}}},
      updateUser:async args=>{calls.push(["update",args]);return {error:options.updateError ?? (options.failed?{}:null)}},
      signOut:async args=>{calls.push(["signout",args]);return {error:null}},
    }})},
  });
  return {calls,actions};
}
const recoveryInput={tokenHash:"a".repeat(64),password:"StrongPassword1!",confirm:"StrongPassword1!"};
test("recovery requires a valid token and strong matching password before updates, then signs out globally",async()=>{
  for(const options of [{invalid:true},{limited:true}]){
    const f=recovery(options);await f.actions.resetRecoveredPassword(recoveryInput);
    assert.equal(f.calls.some(c=>c[0]==="update"),false);
  }
  const invalid=recovery();await invalid.actions.resetRecoveredPassword({...recoveryInput,confirm:"wrong"});
  assert.equal(invalid.calls.length,0);
  const f=recovery();
  await assert.rejects(f.actions.resetRecoveredPassword(recoveryInput),e=>e.message==="/login?status=password-reset");
  assert.equal(JSON.stringify(f.calls[0]),JSON.stringify(["verify",{token_hash:recoveryInput.tokenHash,type:"recovery"}]));
  assert.equal(JSON.stringify(f.calls.at(-1)),JSON.stringify(["signout",{scope:"global"}]));
});

test("recovery explains provider rejections and clears the recovery session without claiming success", async () => {
  for (const [code, expected] of [
    ["same_password", /different from your current password/],
    ["weak_password", /password security requirements/],
    ["over_request_rate_limit", /Wait a few minutes/],
    ["reauthentication_needed", /additional verification/],
    ["unexpected_failure", /password service could not complete/],
  ]) {
    const f = recovery({ updateError: { code, status: 422, message: "private provider details" } });
    const result = await f.actions.resetRecoveredPassword(recoveryInput);
    assert.match(result.message, expected);
    assert.match(result.message, /new reset email/);
    assert.doesNotMatch(result.message, /private provider details/);
    assert.equal(JSON.stringify(f.calls.at(-1)), JSON.stringify(["signout", { scope: "local" }]));
    assert.equal(f.calls.filter(call => call[0] === "update").length, 1);
  }
});

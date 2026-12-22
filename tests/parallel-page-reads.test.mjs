import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}};
function fixture({signedIn=true,role='USER',status='ACTIVE',accessError=false}={}) {
  const access=deferred(),data=deferred(),calls=[],exports={};let claims=0;
  const supabase={auth:{getClaims:async()=>{claims++;return {data:{claims:signedIn?{sub:'owner',role:'authenticated'}:null},error:null}}},rpc:()=>({maybeSingle:async()=>{calls.push('access-start');await access.promise;return {data:{role,status},error:accessError?{}:null}}})};
  const deps={'server-only':{},react:{cache:fn=>{let promise;return (...args)=>promise??=fn(...args)}},'next/navigation':{redirect:path=>{throw {redirect:path}}},'@/lib/supabase/server':{createClient:async()=>supabase}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/auth/roles.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:n=>deps[n]});
  const read=async session=>{calls.push('data-start');assert.equal(session.user.id,'owner');return data.promise};
  return {...exports,read,access,data,calls,claims:()=>claims};
}
test('protected page reads overlap live access verification and share one verified identity',async()=>{
  const f=fixture();let settled=false;
  const pending=f.loadUserPageData(f.read).then(v=>{settled=true;return v});
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(f.calls.sort(),['access-start','data-start']);assert.equal(f.claims(),1);
  f.data.resolve('private rows');await new Promise(r=>setImmediate(r));assert.equal(settled,false);
  f.access.resolve();const result=await pending;assert.equal(result.data,'private rows');assert.equal(result.role,'USER');
});
test('signed-out pages never start protected reads',async()=>{
  const f=fixture({signedIn:false});await assert.rejects(f.loadUserPageData(f.read),e=>e.redirect==='/login');assert.equal(f.calls.length,0);
});
test('suspended, admin and failed-access pages never expose concurrent read values',async()=>{
  for(const [options,destination] of [[{status:'SUSPENDED'},'/account-unavailable'],[{role:'ADMIN'},'/admin/dashboard'],[{accessError:true},null]]){
    const f=fixture(options);const pending=f.loadUserPageData(f.read);
    f.data.resolve({balance:'must not escape'});f.access.resolve();
    await assert.rejects(pending,e=>destination?e.redirect===destination:/Unable to verify/.test(e.message));
  }
});
test('a protected read error is only surfaced after successful current access verification',async()=>{
  for(const options of [{},{status:'SUSPENDED'},{role:'ADMIN'}]){
    const f=fixture(options);const pending=f.loadUserPageData(async()=>{throw Error('private read error')});f.access.resolve();
    await assert.rejects(pending,e=>options.status?e.redirect==='/account-unavailable':options.role?e.redirect==='/admin/dashboard':e.message==='private read error');
  }
});

test('admin routing does not wait for a slower owner-scoped data read',async()=>{
  const f=fixture({role:'ADMIN'});let rejected;
  const pending=f.loadUserPageData(f.read).catch(error=>{rejected=error});
  await new Promise(r=>setImmediate(r));f.access.resolve();
  await new Promise(r=>setImmediate(r));
  assert.equal(rejected?.redirect,'/admin/dashboard');
  f.data.resolve('discarded');await pending;
});

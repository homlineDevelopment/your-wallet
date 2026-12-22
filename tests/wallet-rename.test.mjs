import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(file,mocks={}) {
  const exports={};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:name=>{if(name in mocks)return mocks[name];throw Error(name)}});
  return exports;
}
const validation=load('src/lib/banks/validation.ts');
const id='dddddddd-0000-4000-8000-000000000004';
function fixture({data={id,name:'Travel'},error=null,throws=false}={}) {
  const calls=[];
  const query={update(row){calls.push(['update',row]);return this},eq(k,v){calls.push(['eq',k,v]);return this},is(k,v){calls.push(['is',k,v]);return this},select(){return this},async maybeSingle(){if(throws)throw Error('private detail');return {data,error}}};
  const actions=load('src/app/dashboard/wallet-actions.ts',{
    'next/cache':{revalidatePath:path=>calls.push(['refresh',path])},
    '@/lib/auth/roles':{requireActiveAccount:async()=>{calls.push(['auth']);return {user:{id:'owner'},supabase:{from:table=>{calls.push(['from',table]);return query}}}}},
    '@/lib/finance/validation':{validUuid:v=>v===id},
    '@/lib/auth/rate-limit':{},'@/lib/banks/validation':validation,
  });
  return {rename:actions.renameWallet,calls};
}
test('rename trims names and updates only the selected active wallet belonging to the session owner',async()=>{
  const {rename,calls}=fixture();
  assert.equal((await rename({walletId:id,name:'  Travel  ',user_id:'intruder'})).ok,true);
  assert.equal(JSON.stringify(calls.find(c=>c[0]==='update')[1]),JSON.stringify({name:'Travel'}));
  assert.ok(calls.some(c=>c[0]==='eq'&&c[1]==='id'&&c[2]===id));
  assert.ok(calls.some(c=>c[0]==='eq'&&c[1]==='user_id'&&c[2]==='owner'));
  assert.ok(calls.some(c=>c[0]==='is'&&c[1]==='archived_at'&&c[2]===null));
  assert.deepEqual(calls.filter(c=>c[0]==='from').map(c=>c[1]),['banks']);
  assert.equal(calls.filter(c=>c[0]==='update').length,1);
  assert.equal(calls.filter(c=>c[0]==='refresh').length,4);
});
test('rename rejects invalid input before accessing the database',async()=>{
  for(const input of [null,{walletId:'bad',name:'Travel'},...['',' ', 'x'.repeat(81),'a\nb',null].map(name=>({walletId:id,name}))]){
    const {rename,calls}=fixture();assert.equal((await rename(input)).ok,false);assert.equal(calls.length,0);
  }
});
test('rename reports missing wallets, duplicate names and database failures without false success',async()=>{
  for(const options of [{data:null},{data:null,error:{code:'23505'}},{data:null,error:{code:'42501',message:'private detail'}},{throws:true}]){
    const {rename,calls}=fixture(options);const result=await rename({walletId:id,name:'Travel'});
    assert.equal(result.ok,false);assert.equal(result.message.includes('private detail'),false);
    assert.equal(calls.some(c=>c[0]==='refresh'),false);
    if(options.error?.code==='23505')assert.match(result.message,/already exists/);
  }
});
const jsx=(type,props)=>({type,props});
function find(node,predicate){if(!node||typeof node!=='object')return null;if(predicate(node))return node;for(const child of [node.props?.children].flat(Infinity)){const match=find(child,predicate);if(match)return match;}return null;}
test('rename dialog starts with current name, avoids unchanged writes and coalesces duplicate submits',async()=>{
  for(const name of ['Personal','  Travel  ',' ']) {
    let index=0,closed=0,saved=0;const tasks=[],calls=[];
    const Dialog=load('src/components/banks/RenameWalletDialog.tsx',{
      'react/jsx-runtime':{jsx,jsxs:jsx},react:{useRef:v=>({current:v}),useState:v=>[index++===0?name:v,()=>{}],useTransition:()=>[false,cb=>tasks.push(cb())]},
      'next/navigation':{unstable_rethrow:e=>{throw e}},'lucide-react':{},
      '@/app/dashboard/wallet-actions':{renameWallet:async value=>{calls.push(value);return {ok:true,message:'Wallet renamed.'}}},
      '@/lib/banks/validation':validation,'@/components/ui/TextField':{default:'field'},'@/components/finance/FinanceDialog':{default:'dialog'},
    }).default;
    const tree=Dialog({wallet:{id,name:'Personal'},onClose:()=>closed++,onRenamed:()=>saved++});
    assert.equal(find(tree,n=>n.type==='field').props.value,name);
    const submit=find(tree,n=>n.type==='form').props.onSubmit;
    submit({preventDefault(){}});submit({preventDefault(){}});await Promise.all(tasks);
    assert.equal(calls.length,name.trim()==='Travel'?1:0);
    assert.equal(saved,name.trim()==='Travel'?1:0);
    if(calls.length)assert.equal(calls[0].name,'Travel');
    if(name==='Personal')assert.ok(closed>0);
  }
});

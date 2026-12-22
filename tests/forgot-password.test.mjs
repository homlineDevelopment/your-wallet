import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(file,deps,env={NEXT_PUBLIC_SITE_URL:'https://pockwall.example.invalid',NODE_ENV:'production'}) {
  const exports={};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,URL,process:{env},require:name=>{if(name in deps)return deps[name];throw Error(name)}});
  return exports;
}
const validation=load('src/lib/auth/validation.ts',{});
function fixture(options={}){
  const calls=[];
  const actions=load('src/app/forgot-password/actions.ts',{
    '@/lib/auth/validation':validation,
    '@/lib/auth/rate-limit':{allowAuth:async(...args)=>{calls.push(['limit',...args]);return !options.limited}},
    '@/lib/supabase/config':{getSupabaseConfig:()=>({url:'https://auth.example.invalid',publishableKey:'public-test-key'})},
    '@supabase/supabase-js':{createClient:(...args)=>{calls.push(['client',...args]);return {auth:{resetPasswordForEmail:async(...input)=>{calls.push(['email',...input]);if(options.throws)throw Error('private detail');return {error:options.error??null}}}}}},
  },options.env);
  return {calls,request:actions.requestPasswordReset};
}
test('public reset validates email before contacting rate storage or Auth',async()=>{
  for(const input of [null,{}, {email:'not-an-email'}, {email:'x'.repeat(255)+'@example.invalid'}]){
    const f=fixture();assert.equal((await f.request(input)).ok,false);assert.equal(f.calls.length,0);
  }
});
test('reset normalizes email and sends through a stateless public client to the fixed configured recovery route',async()=>{
  const f=fixture();const result=await f.request({email:'  Owner@Example.invalid ',redirectTo:'https://attacker.invalid'});
  assert.equal(result.ok,true);
  assert.equal(JSON.stringify(f.calls.find(c=>c[0]==='limit')),JSON.stringify(['limit','password-reset-request','owner@example.invalid']));
  assert.equal(JSON.stringify(f.calls.find(c=>c[0]==='email')),JSON.stringify(['email','owner@example.invalid',{redirectTo:'https://pockwall.example.invalid/auth/recovery'}]));
  assert.equal(f.calls.find(c=>c[0]==='client')[2],'public-test-key');
  assert.equal(JSON.stringify(f.calls.find(c=>c[0]==='client')[3]),JSON.stringify({auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}));
});
test('unknown and unconfirmed accounts receive the same neutral response as a successful request',async()=>{
  const success=await fixture().request({email:'owner@example.invalid'});
  for(const code of ['user_not_found','email_not_confirmed']){
    const result=await fixture({error:{code,message:'private identity'}}).request({email:'unknown@example.invalid'});
    assert.equal(JSON.stringify(result),JSON.stringify(success));
  }
});
test('rate limiting and insecure production origins prevent sending emails',async()=>{
  for(const options of [{limited:true},{env:{NEXT_PUBLIC_SITE_URL:'http://pockwall.example.invalid',NODE_ENV:'production'}}]){
    const f=fixture(options);assert.equal((await f.request({email:'owner@example.invalid'})).ok,false);
    assert.equal(f.calls.some(c=>c[0]==='email'),false);
  }
});
test('mail service failures give a retry message without leaking provider details or claiming delivery',async()=>{
  for(const options of [{error:{code:'unexpected_failure',message:'private detail'}},{error:{code:'over_email_send_rate_limit'}},{throws:true}]){
    const result=await fixture(options).request({email:'owner@example.invalid'});
    assert.equal(result.ok,false);assert.equal(result.message.includes('private detail'),false);assert.match(result.message,/try again/i);
  }
});
const jsx=(type,props)=>({type,props});
function find(node,predicate){if(!node||typeof node!=='object')return null;if(predicate(node))return node;for(const child of [node.props?.children].flat(Infinity)){const match=find(child,predicate);if(match)return match;}return null;}
test('forgot-password form prevents duplicate submissions and renders request feedback',async()=>{
  const tasks=[],calls=[],states=[];
  const Form=load('src/components/auth/ForgotPasswordForm.tsx',{
    react:{useState:v=>[v,next=>states.push(next)],useRef:v=>({current:v}),useTransition:()=>[false,cb=>tasks.push(cb())]},
    'react/jsx-runtime':{jsx,jsxs:jsx},'next/navigation':{unstable_rethrow:e=>{throw e}},'next/link':{default:'link'},
    '@/app/forgot-password/actions':{requestPasswordReset:async input=>{calls.push(input);return {ok:true,message:'Check your inbox'}}},
    '@/components/ui/TextField':{default:'field'},'@/components/ui/SubmitButton':{default:'submit'},
  }).default;
  const tree=Form();const data=new FormData();data.set('email','owner@example.invalid');
  const submit=find(tree,n=>n.type==='form').props.action;submit(data);submit(data);await Promise.all(tasks);
  assert.equal(calls.length,1);assert.equal(calls[0].email,'owner@example.invalid');assert.equal(states.at(-1).ok,true);
  assert.equal(find(tree,n=>n.type==='link').props.href,'/login');
});

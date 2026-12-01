'use strict';
// Actual DOM handlers with disposable nodes, fake time and no network capability.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','auth-utilities.js'),'utf8');
function fixture({cloud=null,recovery=false}={}){
 const callbacks=new Map(),timers=new Map(),replaced=[],logs=[];let now=100000,timerId=0;
 function node(id){return {id,value:'',hidden:true,disabled:false,textContent:'',style:{},handlers:new Map(),addEventListener(name,callback){this.handlers.set(name,callback);},focus(){}};}
 const nodes=Object.fromEntries(['authMessage','authEmail','authPassword','forgotPasswordBtn','authRecoveryPanel','authRecoveryPassword','authRecoveryConfirm','authRecoverySubmit'].map(id=>[id,node(id)]));
 nodes.authEmail.value='qa@example.invalid';nodes.authRecoveryPassword.value='disposable-new-password';nodes.authRecoveryConfirm.value='disposable-new-password';
 const card={classList:{add(){},remove(){}}},navigator={userAgent:'Disposable QA',standalone:false},location={origin:'https://example.invalid',hostname:'example.invalid',pathname:'/language-miner/',search:'',hash:recovery?'#type=recovery&access_token=qa-private-recovery-token':''};
 class Clock extends Date{static now(){return now;}}
 const context={Date:Clock,URLSearchParams,location,navigator,history:{replaceState:(...args)=>replaced.push(args)},console:{log:(...args)=>logs.push(args),warn:(...args)=>logs.push(args),error:(...args)=>logs.push(args)},
  setTimeout:(callback,delay)=>{timers.set(++timerId,{callback,at:now+delay});return timerId;},clearTimeout:id=>timers.delete(id),
  document:{getElementById:id=>nodes[id]||null,querySelector:selector=>selector==='.auth-card'?card:null,querySelectorAll:()=>[]},
  window:{navigator,languageMinerCloudAuth:cloud,matchMedia:()=>({matches:false}),addEventListener:(name,callback)=>callbacks.set(name,callback)}};
 vm.createContext(context);vm.runInContext(source,context,{filename:'auth-utilities.js'});callbacks.get('DOMContentLoaded')();
 return {nodes,timers,replaced,logs,context,clickForgot:()=>nodes.forgotPasswordBtn.handlers.get('click')(),clickRecovery:()=>nodes.authRecoverySubmit.handlers.get('click')(),advance(ms){now+=ms;for(const [id,timer]of [...timers])if(timer.at<=now){timers.delete(id);timer.callback();}}};
}
let scenarios=0;async function check(label,run){await run();scenarios++;console.log('PASS '+label);}
(async()=>{
 await check('an unavailable account module cannot claim to send recovery mail',async()=>{
  const f=fixture();await f.clickForgot();assert.match(f.nodes.authMessage.textContent,/Account help is unavailable/);assert(!/email sent|request accepted/i.test(f.nodes.authMessage.textContent));assert.equal(f.nodes.forgotPasswordBtn.disabled,false);
 });
 await check('empty or invalid email is validated before any account call',async()=>{
  let calls=0;const f=fixture({cloud:{resetPassword:async()=>{calls++;return true;}}});f.nodes.authEmail.value='not-an-email';await f.clickForgot();assert.equal(calls,0);assert.match(f.nodes.authMessage.textContent,/Enter the email address/);
 });
 await check('undefined module results cannot become a fake successful request',async()=>{
  const f=fixture({cloud:{resetPassword:async()=>undefined}});await f.clickForgot();assert.match(f.nodes.authMessage.textContent,/did not confirm/);assert.equal(f.nodes.forgotPasswordBtn.disabled,false);
 });
 await check('accepted recovery is neutral about account existence/delivery and has a local cooldown',async()=>{
  let calls=0;const f=fixture({cloud:{resetPassword:async()=>{calls++;return true;}}});await f.clickForgot();assert.equal(calls,1);assert.equal(f.nodes.authMessage.textContent,'Reset request accepted. If that address has a Language Miner account, check its inbox and spam folder for a reset link.');assert(!/email sent/i.test(f.nodes.authMessage.textContent));assert.equal(f.nodes.forgotPasswordBtn.disabled,true);assert.match(f.nodes.forgotPasswordBtn.textContent,/60s/);await f.clickForgot();assert.equal(calls,1);f.advance(60000);assert.equal(f.nodes.forgotPasswordBtn.disabled,false);assert.equal(calls,1,'Cooldown never automatically sends another request');
 });
 await check('rapid duplicate activation shares the one in-flight recovery attempt',async()=>{
  let calls=0,resolve;const f=fixture({cloud:{resetPassword:async()=>{calls++;return new Promise(done=>resolve=done);}}}),first=f.clickForgot();assert.equal(f.nodes.forgotPasswordBtn.disabled,true);await f.clickForgot();assert.equal(calls,1);resolve(true);await first;assert.equal(calls,1);
 });
 await check('transport failures explain reachability without claiming account deletion and permit an explicit retry',async()=>{
  let calls=0;const f=fixture({cloud:{resetPassword:async()=>{calls++;throw new TypeError('Failed to fetch https://qa.invalid/?access_token=qa-private');}}});await f.clickForgot();assert.match(f.nodes.authMessage.textContent,/service could not be reached/);assert.match(f.nodes.authMessage.textContent,/does not mean your account is missing/);assert(!f.nodes.authMessage.textContent.includes('qa-private'));assert.equal(f.nodes.forgotPasswordBtn.disabled,false);assert.equal(calls,1);assert.equal(f.logs.length,0);
 });
 await check('rate-limited recovery waits for Retry-After and never automatically resends',async()=>{
  let calls=0;const error=Object.assign(new Error('Sensitive upstream response'),{kind:'rate_limited',retryAfterMs:30000});
  const f=fixture({cloud:{resetPassword:async()=>{calls++;throw error;},errorMessage:()=> 'Too many account requests. Please wait before trying again.'}});await f.clickForgot();assert.equal(f.nodes.forgotPasswordBtn.disabled,true);assert.match(f.nodes.forgotPasswordBtn.textContent,/30s/);assert(!f.nodes.authMessage.textContent.includes('Sensitive'));f.advance(29000);assert.equal(f.nodes.forgotPasswordBtn.disabled,true);await f.clickForgot();assert.equal(calls,1);f.advance(1000);assert.equal(f.nodes.forgotPasswordBtn.disabled,false);assert.equal(calls,1);
 });
 await check('missing password-update support cannot clear the recovery link or announce a change',async()=>{
  const f=fixture({recovery:true});await f.clickRecovery();assert.match(f.nodes.authMessage.textContent,/Password recovery is unavailable/);assert.equal(f.nodes.authRecoveryPanel.hidden,false);assert.equal(f.replaced.length,0);assert.equal(f.nodes.authRecoveryPassword.value,'disposable-new-password');assert.equal(f.logs.length,0);
 });
 await check('unconfirmed password-update results cannot announce success or erase remembered credentials',async()=>{
  let cleared=0;const f=fixture({recovery:true,cloud:{updatePassword:async()=>undefined,clearRememberedAccount:()=>cleared++}});await f.clickRecovery();assert.match(f.nodes.authMessage.textContent,/did not confirm the password change/);assert.equal(cleared,0);assert.equal(f.replaced.length,0);assert.equal(f.nodes.authRecoveryPanel.hidden,false);
 });
 await check('confirmed password changes clear only private recovery UI and remembered login after success',async()=>{
  let cleared=0,calls=0;const f=fixture({recovery:true,cloud:{updatePassword:async(token,password)=>{calls++;assert.equal(token,'qa-private-recovery-token');assert.equal(password,'disposable-new-password');return true;},clearRememberedAccount:()=>cleared++}});await f.clickRecovery();assert.equal(calls,1);assert.equal(cleared,1);assert.equal(f.replaced.length,1);assert.equal(f.nodes.authRecoveryPanel.hidden,true);assert.equal(f.nodes.authRecoveryPassword.value,'');assert.equal(f.nodes.authRecoveryConfirm.value,'');assert.equal(f.nodes.authPassword.value,'');assert.match(f.nodes.authMessage.textContent,/Password updated/);assert(!f.nodes.authMessage.textContent.includes('qa-private'));assert.equal(f.logs.length,0);
 });
 await check('failed password updates preserve the recovery UI and token for a later manual retry',async()=>{
  let cleared=0,calls=0;const f=fixture({recovery:true,cloud:{updatePassword:async()=>{calls++;throw new TypeError('Failed to fetch');},clearRememberedAccount:()=>cleared++}});await f.clickRecovery();assert.equal(calls,1);assert.equal(cleared,0);assert.equal(f.replaced.length,0);assert.equal(f.nodes.authRecoveryPanel.hidden,false);assert.equal(f.nodes.authRecoverySubmit.disabled,false);assert.match(f.nodes.authMessage.textContent,/could not be reached/);
 });
 console.log(`${scenarios} password recovery UI scenarios passed`);
})().catch(error=>{console.error(error);process.exitCode=1;});

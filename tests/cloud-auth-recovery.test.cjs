'use strict';
// Run the actual account client with disposable storage and controlled HTTP only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','cloud-auth.js'),'utf8');
const saved={accessToken:'qa-access-private',refreshToken:'qa-refresh-private',expiresAt:1,user:{id:'qa-account',email:'qa@example.invalid'}};
const refreshed={access_token:'qa-new-access',refresh_token:'qa-new-refresh',expires_at:9999999999,user:saved.user};
function response(status,payload={},headers={}){return {ok:status>=200&&status<300,status,headers:{get:name=>headers[name.toLowerCase()]??null},json:async()=>payload};}
function fixture({remembered=saved,responder=async()=>response(200,refreshed)}={}){
 const records=new Map([['jm_profiles','[{"id":"qa-local","name":"QA"}]'],['jm_profile_qa-local','{"level":42,"gems":987}']]),requests=[],events=[],logs=[],timers=new Map();let nextTimer=0,now=1700000000000;
 if(remembered)records.set('lm_cloud_session_v2',JSON.stringify(remembered));
 class Clock extends Date{static now(){return now;}}
 const context={Date:Clock,AbortController,URLSearchParams,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},location:{origin:'https://example.invalid',pathname:'/language-miner/'},
  console:{log:(...args)=>logs.push(args),warn:(...args)=>logs.push(args),error:(...args)=>logs.push(args)},
  setTimeout:(callback,delay)=>{timers.set(++nextTimer,{callback,delay});return nextTimer;},clearTimeout:id=>timers.delete(id),
  localStorage:{getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,String(value)),removeItem:key=>records.delete(key),key:index=>[...records.keys()][index],get length(){return records.size;}},
  window:{JAPANESE_MINER_PATREON_CONFIG:{enabled:true,supabaseUrl:'https://qa.supabase.co',supabaseAnonKey:'qa-public-key-at-least-thirty-characters'},dispatchEvent:event=>events.push(event)},
  fetch:async(url,options)=>{requests.push({url,options});return responder(url,options);}};
 vm.createContext(context);vm.runInContext(source,context,{filename:'cloud-auth.js'});
 return {context,records,requests,events,logs,timers,auth:context.window.languageMinerCloudAuth,fireTimeout(){const timer=[...timers.values()].find(item=>item.delay===15000);assert(timer,'Bounded request timer exists');timer.callback();},setResponder(next){responder=next;},setNow(value){now=value;}};
}
let scenarios=0;
async function check(label,run){await run();scenarios++;console.log('PASS '+label);}
function unchangedPlayerData(f){assert.equal(f.records.get('jm_profiles'),'[{"id":"qa-local","name":"QA"}]');assert.equal(f.records.get('jm_profile_qa-local'),'{"level":42,"gems":987}');}
async function rejectsKind(promise,kind){await assert.rejects(promise,error=>{assert.equal(error.name,'LanguageMinerAuthError');assert.equal(error.kind,kind);assert(!/qa-(?:access|refresh)-private|disposable-password|access_token=/.test(error.message),'No credentials in user-facing errors');return true;});}
(async()=>{
 await check('remembered credentials remain inactive until the player explicitly logs in',async()=>{
  const f=fixture();assert.equal(f.auth.getSession(),null);assert.equal(await f.auth.bootstrap(),null);assert.equal(await f.auth.validSession(),null);assert.equal(f.requests.length,0);assert.equal(f.events.length,0);assert(f.auth.rememberedAccount().canResume);
 });
 for(const [label,error]of [['browser network/CORS',new TypeError('Failed to fetch https://qa.invalid/?access_token=qa-access-private')],['Safari network',Object.assign(new Error('Load failed'),{name:'NetworkError'})]])await check(label+' failure preserves the exact remembered tokens and player saves',async()=>{
  const f=fixture({responder:async()=>{throw error;}}),before=f.records.get('lm_cloud_session_v2');await rejectsKind(f.auth.resumeRememberedAccount(saved.user.email),'network');assert.equal(f.auth.getSession(),null,'An expired token cannot become an activated login');assert.equal(f.records.get('lm_cloud_session_v2'),before);assert(f.auth.rememberedAccount().canResume);assert.equal(f.auth.rememberedAccount().email,saved.user.email);assert(!f.events.some(event=>event.detail?.authenticated));unchangedPlayerData(f);assert.equal(f.logs.length,0);
 });
 await check('temporary service errors retain an explicitly active remembered session for a later retry',async()=>{
  const f=fixture({responder:async()=>response(503,{message:'Internal proxy text qa-refresh-private'})});f.auth.saveSession(saved);const before=f.records.get('lm_cloud_session_v2');await rejectsKind(f.auth.validSession(),'service_unavailable');assert.equal(f.records.get('lm_cloud_session_v2'),before);assert.equal(f.auth.getSession().user.id,saved.user.id);unchangedPlayerData(f);
 });
 await check('rate limits retain refresh credentials and carry the server Retry-After delay',async()=>{
  const f=fixture({responder:async()=>response(429,{message:'backend-only detail'},{'retry-after':'45'})});await assert.rejects(f.auth.resumeRememberedAccount(saved.user.email),error=>error.kind==='rate_limited'&&error.retryAfterMs===45000&&error.retryable);assert(f.auth.rememberedAccount().canResume);assert.equal(f.requests.length,1,'No automatic POST retry');unchangedPlayerData(f);
 });
 await check('a gateway API-key rejection is a service problem and cannot erase a saved account',async()=>{
  const f=fixture({responder:async()=>response(401,{message:'Invalid API key'})});await rejectsKind(f.auth.resumeRememberedAccount(saved.user.email),'service_unavailable');assert(f.auth.rememberedAccount().canResume);unchangedPlayerData(f);
 });
 await check('a definitive invalid refresh response clears only obsolete credentials and retains the email and saves',async()=>{
  const f=fixture({responder:async()=>response(400,{error_code:'refresh_token_not_found',msg:'Refresh Token Not Found'})});await rejectsKind(f.auth.resumeRememberedAccount(saved.user.email),'session_expired');assert.equal(f.auth.getSession(),null);assert.equal(f.records.has('lm_cloud_session_v2'),false);assert.equal(f.auth.rememberedAccount().canResume,false);assert.equal(f.auth.rememberedAccount().email,saved.user.email);unchangedPlayerData(f);
 });
 await check('unknown 400/401/403 proxy or permission failures cannot invalidate remembered refresh credentials',async()=>{
  for(const status of [400,401,403]){const f=fixture({responder:async()=>response(status,{code:'gateway_access_denied',message:'Request denied by an upstream policy'})}),before=f.records.get('lm_cloud_session_v2');await rejectsKind(f.auth.resumeRememberedAccount(saved.user.email),'request_failed');assert.equal(f.records.get('lm_cloud_session_v2'),before);assert(f.auth.rememberedAccount().canResume);assert.equal(f.auth.getSession(),null);unchangedPlayerData(f);}
 });
 await check('documented revoked or expired session codes still require a fresh login',async()=>{
  for(const code of ['refresh_token_already_used','session_not_found','session_expired','invalid_grant']){const f=fixture({responder:async()=>response(400,{error_code:code})});await rejectsKind(f.auth.resumeRememberedAccount(saved.user.email),'session_expired');assert.equal(f.auth.rememberedAccount().canResume,false);assert.equal(f.auth.rememberedAccount().email,saved.user.email);unchangedPlayerData(f);}
 });
 await check('wrong password HTTP errors remain distinct from a connectivity outage',async()=>{
  const f=fixture({responder:async()=>response(400,{error_code:'invalid_credentials',msg:'Invalid login credentials'})}),before=f.records.get('lm_cloud_session_v2');await rejectsKind(f.auth.signIn(saved.user.email,'disposable-password'),'invalid_credentials');assert.equal(f.auth.errorMessage(new TypeError('Failed to fetch')).includes('does not mean your account is missing'),true);assert.equal(f.records.get('lm_cloud_session_v2'),before);assert(f.auth.rememberedAccount().canResume);unchangedPlayerData(f);
 });
 await check('malformed successful refresh responses retain credentials instead of signing the player out',async()=>{
  const f=fixture({responder:async()=>response(200,{})});await rejectsKind(f.auth.resumeRememberedAccount(saved.user.email),'invalid_response');assert(f.auth.rememberedAccount().canResume);assert.equal(f.auth.getSession(),null);
 });
 await check('auth timeouts abort the single attempt and preserve remembered data',async()=>{
  const f=fixture({responder:async()=>new Promise(()=>{})}),pending=f.auth.resumeRememberedAccount(saved.user.email);f.fireTimeout();await rejectsKind(pending,'timeout');assert.equal(f.requests.length,1);assert.equal(f.requests[0].options.signal.aborted,true);assert(f.auth.rememberedAccount().canResume);assert.equal(f.auth.getSession(),null);assert.equal(f.timers.size,0);unchangedPlayerData(f);
 });
 await check('the timeout also bounds a stalled response body without replaying recovery mail',async()=>{
  const f=fixture({responder:async()=>({...response(200),json:async()=>new Promise(()=>{})})}),pending=f.auth.resetPassword(saved.user.email);f.fireTimeout();await rejectsKind(pending,'timeout');assert.equal(f.requests.length,1);assert.match(f.requests[0].url,/\/recover\?/);assert(f.auth.rememberedAccount().canResume);
 });
 await check('concurrent explicit resume attempts share one refresh and activate only its successful result',async()=>{
  let resolve;const f=fixture({responder:async()=>new Promise(done=>resolve=done)}),first=f.auth.resumeRememberedAccount(saved.user.email),second=f.auth.resumeRememberedAccount(saved.user.email);assert.equal(f.requests.length,1);assert.equal(f.auth.getSession(),null);resolve(response(200,refreshed));const both=await Promise.all([first,second]);assert.equal(both[0].accessToken,refreshed.access_token);assert.equal(both[1].accessToken,refreshed.access_token);assert.equal(f.events.filter(event=>event.detail?.authenticated).length,1);assert.equal(f.timers.size,0);
 });
 await check('logging out during a refresh cannot resurrect the old remembered session',async()=>{
  let resolve;const f=fixture({responder:async()=>new Promise(done=>resolve=done)}),pending=f.auth.resumeRememberedAccount(saved.user.email);await f.auth.signOut();resolve(response(200,refreshed));await rejectsKind(pending,'session_changed');assert.equal(f.auth.getSession(),null);assert.equal(f.auth.rememberedAccount().canResume,false);unchangedPlayerData(f);
 });
 await check('a rejected recovery request is never converted to success or a claim that the account is missing',async()=>{
  const f=fixture({responder:async()=>{throw new TypeError('Failed to fetch');}});await rejectsKind(f.auth.resetPassword(saved.user.email),'network');assert.equal(f.requests.length,1);assert(f.auth.rememberedAccount().canResume);unchangedPlayerData(f);
 });
 await check('HTTP success is required for reset acceptance and leaves all remembered/profile data untouched',async()=>{
  const f=fixture({responder:async()=>response(200,{})}),before=[...f.records];assert.equal(await f.auth.resetPassword(saved.user.email),true);assert.deepEqual([...f.records],before);assert.equal(f.events.length,0);assert.equal(f.requests.length,1);
 });
 await check('unexpected recovery HTML is not treated as a confirmed password-reset request',async()=>{
  const f=fixture({responder:async()=>({...response(200),json:async()=>{throw new SyntaxError('Unexpected HTML');}})});await rejectsKind(f.auth.resetPassword(saved.user.email),'invalid_response');
 });
 await check('server Retry-After dates are bounded and secret-bearing unexpected error text stays private',async()=>{
  const f=fixture({responder:async()=>response(429,{}, {'retry-after':new Date(1700000000000+90000).toUTCString()})});await assert.rejects(f.auth.resetPassword(saved.user.email),error=>error.retryAfterMs===90000);assert.equal(f.auth.errorMessage(new Error('qa-refresh-private'),'Safe fallback'),'Safe fallback');assert.equal(f.logs.length,0);
 });
 console.log(`${scenarios} account recovery and transport scenarios passed`);
})().catch(error=>{console.error(error);process.exitCode=1;});

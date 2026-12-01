'use strict';
// Exercise the actual sign-in/recovery UI. Every account and auth response is
// disposable; all remote requests are intercepted before they can reach a host.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.AUTH_OUTAGE_REPORT_DIR||path.join(root,'work/auth-outage'));
const email='auth-outage-disposable@example.invalid',profileId='cloud-auth-outage-disposable',userId='auth-outage-disposable';
const user={id:userId,email,user_metadata:{display_name:'Disposable Outage QA',account_role:'adult_guardian',terms_version:'2026-10-14-v2',privacy_version:'2026-10-14-v2'}};
const savedGame={xp:321,level:7,hearts:3,maxHearts:3,onboardingComplete:true,placementTestCompleted:true,voiceEnabled:false,autoSpeak:false,soundEnabled:false,studyDates:['2026-11-20','2026-11-21'],questionStats:{'qa-word':{attempts:5,correct:4}},n5AcademyMastery:{'vocab:0':75},v6:{beginnerTutorial:{version:2,completed:true,exempt:false,languageSelected:true,step:0,visited:[]}}};
const remembered={accessToken:'disposable-expired-access',refreshToken:'disposable-refresh-token',expiresAt:Math.floor(Date.now()/1000)-3600,user};
const results=[],fixtures=[];let base,server,browser;
fs.mkdirSync(out,{recursive:true});
async function localServer(){
 if(process.env.AUTH_OUTAGE_TEST_URL){const target=new URL(process.env.AUTH_OUTAGE_TEST_URL);assert(['127.0.0.1','localhost','[::1]'].includes(target.hostname),'This suite accepts local test servers only');return target.href.replace(/\/?$/,'/');}
 server=http.createServer((request,response)=>{
  let relative;try{relative=decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname);}catch{response.writeHead(400).end();return;}
  const file=path.resolve(root,'.'+(relative.endsWith('/')?relative+'index.html':relative)),within=path.relative(root,file);
  if(!within||within.startsWith('..')||path.isAbsolute(within)){response.writeHead(403).end();return;}
  fs.readFile(file,(error,bytes)=>{if(error){response.writeHead(404).end();return;}response.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.ico':'image/x-icon'})[path.extname(file)]||'application/octet-stream');response.setHeader('Cache-Control','no-store');response.end(bytes);});
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});return 'http://127.0.0.1:'+server.address().port+'/';
}
async function fixture(width,{missingModule=false,rememberedLogin=false,unexpiredRemembered=false,mode='network'}={}){
 const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'}),controls={mode},requests=[],errors=[],blocked=[];
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname.endsWith('.supabase.co')){
   requests.push({method:request.method(),path:url.pathname,grant:url.searchParams.get('grant_type')});
   if(controls.mode==='network'){await route.abort('failed');return;}
   const headers={'access-control-allow-origin':new URL(base).origin,'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,GET,PUT,OPTIONS'};
   if(request.method()==='OPTIONS'){await route.fulfill({status:204,headers,body:''});return;}
   if(controls.mode==='service'){await route.fulfill({status:503,headers,contentType:'application/json',body:JSON.stringify({message:'Invalid login credentials (disposable unavailable proxy)'})});return;}
   if(controls.mode==='credentials'){await route.fulfill({status:400,headers,contentType:'application/json',body:JSON.stringify({error_code:'invalid_credentials',error_description:'Invalid login credentials'})});return;}
   if(controls.mode==='accepted'&&url.pathname.endsWith('/auth/v1/recover')){assert.equal(request.postDataJSON().email,email);await route.fulfill({status:200,headers,contentType:'application/json',body:'{}'});return;}
   await route.fulfill({status:500,headers,contentType:'application/json',body:'{"message":"Unexpected disposable test request"}'});return;
  }
  if(url.origin!==new URL(base).origin){blocked.push(url.origin);await route.abort();return;}
  if(missingModule&&url.pathname.endsWith('/cloud-auth.js')){await route.fulfill({status:200,contentType:'text/javascript',body:'// Deliberately unavailable account helper in this disposable fixture.'});return;}
  await route.continue();
 });
 await context.addInitScript(({email,profileId,userId,savedGame,remembered,rememberedLogin})=>{
  localStorage.setItem('jm_profiles',JSON.stringify([{id:profileId,name:'Disposable Outage QA',cloudUserId:userId,createdAt:1}]));
  localStorage.setItem('jm_profile_'+profileId,JSON.stringify(savedGame));
  localStorage.setItem('lm_multilingual_functional_preview_v1:cloud:'+userId,JSON.stringify({known:'en',learning:'ja',placements:{ja:{status:'tested'}},progress:{ja:{answered:11,correct:9}}}));
  if(rememberedLogin){localStorage.setItem('lm_cloud_session_v2',JSON.stringify(remembered));localStorage.setItem('lm_remembered_email_v1',JSON.stringify(email));}
  const original=window.fetch.bind(window);window.__authPreflightFailure=false;window.__authPreflightAttempts=0;
  window.fetch=function(input,options){const url=new URL(typeof input==='string'?input:input.url,location.href);if(window.__authPreflightFailure&&url.hostname.endsWith('.supabase.co')){window.__authPreflightAttempts++;return Promise.reject(new TypeError('Failed to fetch'));}return original(input,options);};
 },{email,profileId,userId,savedGame,remembered:{...remembered,expiresAt:unexpiredRemembered?9999999999:remembered.expiresAt},rememberedLogin});
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base+'index.html');await page.waitForFunction(()=>window.LanguageMinerInstall&&document.getElementById('authSubmitBtn'));
 await page.locator('#authOverlay').waitFor({state:'visible'});await page.locator('#authEmail').fill(email);
 const record={context,page,controls,requests,errors,blocked,width};fixtures.push(record);return record;
}
const text=page=>page.locator('#authMessage').innerText();
async function waitMessage(page,expression){await page.waitForFunction(source=>new RegExp(source,'i').test(document.getElementById('authMessage')?.textContent||''),expression.source);return text(page);}
async function fit(page,width){
 const geometry=await page.evaluate(()=>{const selectors=['.auth-card','#authMessage','#authSubmitBtn','#forgotPasswordBtn'];return {scrollWidth:document.documentElement.scrollWidth,items:selectors.map(selector=>{const node=document.querySelector(selector),r=node.getBoundingClientRect();return {selector,left:r.left,right:r.right,visible:!!node.getClientRects().length};})};});
 assert(geometry.scrollWidth<=width+1,'The phone page has no horizontal overflow');for(const item of geometry.items)if(item.visible)assert(item.left>=-1&&item.right<=width+1,item.selector+' fits '+width+'px');
}
async function storage(page){return page.evaluate(({profileId,userId})=>Object.fromEntries(['lm_cloud_session_v2','lm_remembered_email_v1','jm_profiles','jm_profile_'+profileId,'lm_multilingual_functional_preview_v1:cloud:'+userId].map(key=>[key,localStorage.getItem(key)])),{profileId,userId});}
async function check(width,name,options,run){
 let f;try{f=await fixture(width,options);await run(f);await fit(f.page,width);assert.deepEqual(f.errors,[],'No unhandled UI errors');results.push({name,width,passed:true,requests:f.requests,preflightAttempts:await f.page.evaluate(()=>window.__authPreflightAttempts),externalNetworkContacted:false});console.log('PASS '+width+'px '+name);}
 catch(error){results.push({name,width,passed:false,error:error.stack});console.error('FAIL '+width+'px '+name+': '+error.message);if(f?.page&&!f.page.isClosed())await f.page.screenshot({path:path.join(out,'failure-'+width+'-'+results.length+'.png'),fullPage:true}).catch(()=>{});}
 finally{if(f)await f.context.close();}
}
(async()=>{
 base=await localServer();browser=await chromium.launch({headless:true,channel:process.env.AUTH_OUTAGE_BROWSER_CHANNEL||'msedge'});
 try{for(const width of [390,320]){
  await check(width,'login network failure and recovery preflight failure explain account-service outage',{},async f=>{
   const before=await storage(f.page);assert.equal(f.requests.length,0,'No account request before explicit action');
   await f.page.locator('#authPassword').fill('Disposable-only-password-123!');await f.page.locator('#authSubmitBtn').click();
   let message=await waitMessage(f.page,/account service could not be reached/);assert.match(message,/does not mean your account is missing/i);assert.doesNotMatch(message,/incorrect|failed to fetch/i);assert(await f.page.locator('#authSubmitBtn').isEnabled());
   assert(f.requests.some(request=>request.grant==='password'));assert.deepEqual(await storage(f.page),before);
   // Browsers expose a rejected DNS/CORS preflight as the same TypeError. Mock
   // that result without making an OPTIONS/POST request to a real account host.
   await f.page.evaluate(()=>{document.getElementById('authMessage').textContent='';window.__authPreflightFailure=true;});
   await f.page.locator('#forgotPasswordBtn').click();message=await waitMessage(f.page,/account service could not be reached/);
   assert.match(message,/does not mean your account is missing/i);assert.doesNotMatch(message,/email sent|incorrect|failed to fetch/i);assert.equal(await f.page.evaluate(()=>window.__authPreflightAttempts),1);assert(await f.page.locator('#forgotPasswordBtn').isEnabled());assert.deepEqual(await storage(f.page),before);
   await f.page.screenshot({path:path.join(out,'service-unreachable-'+width+'.png'),fullPage:true});
  });
  await check(width,'accepted reset uses neutral account wording and enforces cooldown',{mode:'accepted'},async f=>{
   const before=await storage(f.page);await f.page.locator('#forgotPasswordBtn').click();const message=await waitMessage(f.page,/reset request accepted/i);
   assert.match(message,/if that address has a Language Miner account/i);assert.match(message,/inbox and spam/i);assert.doesNotMatch(message,/email sent|email delivered/i);assert(await f.page.locator('#forgotPasswordBtn').isDisabled());
   await f.page.locator('#forgotPasswordBtn').evaluate(button=>{for(let i=0;i<4;i++)button.click();});assert.equal(f.requests.filter(request=>request.path.endsWith('/recover')&&request.method==='POST').length,1,'No duplicate recovery request while cooling down');assert.deepEqual(await storage(f.page),before);
   await f.page.screenshot({path:path.join(out,'reset-accepted-'+width+'.png'),fullPage:true});
  });
  await check(width,'missing account module cannot claim a reset email was sent',{missingModule:true},async f=>{
   assert.equal(await f.page.evaluate(()=>window.languageMinerCloudAuth),undefined);await f.page.locator('#forgotPasswordBtn').click();const message=await waitMessage(f.page,/unavailable|reload|could not be started/i);
   assert.doesNotMatch(message,/reset request accepted|email sent|email delivered|password updated/i);assert.equal(f.requests.length,0);assert(await f.page.locator('#forgotPasswordBtn').isEnabled());
  });
  await check(width,'missing recovery method cannot return a false successful result',{},async f=>{
   await f.page.evaluate(()=>{window.languageMinerCloudAuth={...window.languageMinerCloudAuth,resetPassword:undefined};});await f.page.locator('#forgotPasswordBtn').click();const message=await waitMessage(f.page,/unavailable|reload|could not be started/i);assert.doesNotMatch(message,/reset request accepted|email sent|email delivered/i);assert.equal(f.requests.length,0);assert(await f.page.locator('#forgotPasswordBtn').isEnabled());
  });
  await check(width,'transient remembered-session refresh keeps credentials and saved gameplay',{rememberedLogin:true},async f=>{
   assert.equal(await f.page.locator('#authPassword').inputValue(),'');const before=await storage(f.page);
   await f.page.locator('#authSubmitBtn').click();await waitMessage(f.page,/account service could not be reached/);assert.deepEqual(await storage(f.page),before,'Network failure preserves expired remembered tokens, email and exact local progress');assert.equal(await f.page.evaluate(()=>languageMinerCloudAuth.getSession()),null);assert.equal(await f.page.evaluate(()=>languageMinerCloudAuth.rememberedAccount().canResume),true);assert(await f.page.locator('#authOverlay').isVisible());
   f.controls.mode='service';await f.page.evaluate(()=>{document.getElementById('authMessage').textContent='';});await f.page.locator('#authSubmitBtn').click();const message=await waitMessage(f.page,/account service is temporarily unavailable/);assert.doesNotMatch(message,/incorrect|disposable unavailable proxy/i);assert.deepEqual(await storage(f.page),before,'HTTP503 also preserves remembered credentials and game_state');assert.equal(await f.page.evaluate(()=>languageMinerCloudAuth.getSession()),null);assert(f.requests.every(request=>request.grant==='refresh_token'));assert(await f.page.locator('#authSubmitBtn').isEnabled());
  });
  await check(width,'unexpired remembered login classifies raw REST transport failure safely',{rememberedLogin:true,unexpiredRemembered:true},async f=>{
   assert.equal(await f.page.locator('#authPassword').inputValue(),'');const before=await storage(f.page);await f.page.locator('#authSubmitBtn').click();const message=await waitMessage(f.page,/account service could not be reached/);
   assert.match(message,/does not mean your account is missing/i);assert.doesNotMatch(message,/failed to fetch|incorrect/i);assert(f.requests.some(request=>request.path.startsWith('/rest/v1/')),'The remembered account reaches the real profile/admin REST load');assert(!f.requests.some(request=>request.path.startsWith('/auth/v1/')),'An unexpired remembered account does not request new auth tokens');assert.deepEqual(await storage(f.page),before,'Raw profile-load failure preserves remembered tokens and exact saved gameplay');assert(await f.page.locator('#authOverlay').isVisible());assert(await f.page.locator('#authSubmitBtn').isEnabled());assert.equal(await f.page.evaluate(()=>!!window.japaneseMinerActiveProfile?.()),false,'A failed profile load cannot expose a signed-in game');await f.page.screenshot({path:path.join(out,'remembered-rest-outage-'+width+'.png'),fullPage:true});
  });
  await check(width,'definitive invalid credentials remain distinct from transport failure',{mode:'credentials'},async f=>{
   await f.page.locator('#authPassword').fill('Disposable-only-password-123!');await f.page.locator('#authSubmitBtn').click();const message=await waitMessage(f.page,/email or password is incorrect/);assert.doesNotMatch(message,/could not be reached|temporarily unavailable/);assert(await f.page.locator('#authSubmitBtn').isEnabled());
  });
 }}finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
 const files=['index.html','game-6460.js','cloud-auth.js','auth-utilities.js'];const report={checkedAt:new Date().toISOString(),passed:results.length===14&&results.every(result=>result.passed),scope:'Actual rendered local login and recovery UI with disposable responses; fetch failures represent unavailable service and rejected CORS preflight',cases:results.length,results,sourceSha256:Object.fromEntries(files.map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')])),realAccountsAccessed:false,realEmailSent:false,realCredentialsUsed:false,externalNetworkContacted:false,physicalDeviceTested:false};fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');if(!report.passed)process.exitCode=1;
})().catch(async error=>{console.error(error.stack);if(browser)await browser.close().catch(()=>{});if(server)server.close();process.exitCode=1;});

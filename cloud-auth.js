// Language Miner v6.4.179 - Supabase accounts and owner-selected administrator privileges.
(()=>{
"use strict";
const CONFIG=window.JAPANESE_MINER_PATREON_CONFIG||{};
const SESSION_KEY="lm_cloud_session_v2";
const REMEMBERED_EMAIL_KEY="lm_remembered_email_v1";
const LEGACY_SESSION_PREFIX="jm_patreon_session_v1:";

function enabled(){return CONFIG.enabled===true&&/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(String(CONFIG.supabaseUrl||""))&&String(CONFIG.supabaseAnonKey||"").length>30;}
function authUrl(path){return `${String(CONFIG.supabaseUrl).replace(/\/$/,"")}/auth/v1/${path}`;}
function restUrl(path){return `${String(CONFIG.supabaseUrl).replace(/\/$/,"")}/rest/v1/${path}`;}
function functionUrl(path){return `${String(CONFIG.supabaseUrl).replace(/\/$/,"")}/functions/v1/${path}`;}
function readJson(key){try{return JSON.parse(localStorage.getItem(key)||"null");}catch{return null;}}
function writeJson(key,value){try{if(value==null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));}catch{}}
function normalizeSession(payload){
  if(!payload?.access_token)return null;
  return {accessToken:payload.access_token,refreshToken:payload.refresh_token||"",expiresAt:Number(payload.expires_at)||Math.floor(Date.now()/1000)+Number(payload.expires_in||3600),user:payload.user||null};
}
function migrateLegacySession(){
  const current=readJson(SESSION_KEY);
  if(current?.accessToken)return current;
  try{
    for(let index=0;index<localStorage.length;index++){
      const key=localStorage.key(index);
      if(!String(key||"").startsWith(LEGACY_SESSION_PREFIX))continue;
      const legacy=readJson(key);
      if(legacy?.accessToken){
        const migrated=Object.assign({},legacy,{migratedProfileId:key.slice(LEGACY_SESSION_PREFIX.length)});
        writeJson(SESSION_KEY,migrated);
        return migrated;
      }
    }
  }catch{}
  return null;
}
// A remembered account is available only after the player clicks Log in.
// Keeping it separate also prevents other cloud consumers from signing in at boot.
let rememberedSession=migrateLegacySession(),session=null,sessionEpoch=0,refreshFlight=null;
function rememberedAccount(){
  const email=String(rememberedSession?.user?.email||readJson(REMEMBERED_EMAIL_KEY)||"").trim();
  return {email,canResume:!!(rememberedSession?.accessToken&&email)};
}
function clearLegacySessions(){try{for(let index=localStorage.length-1;index>=0;index--){const key=localStorage.key(index);if(String(key||"").startsWith(LEGACY_SESSION_PREFIX))localStorage.removeItem(key);}}catch{}}
function clearRememberedAccount(){saveSession(null);writeJson(REMEMBERED_EMAIL_KEY,null);clearLegacySessions();}

function announce(){window.dispatchEvent(new CustomEvent("lm-cloud-session-changed",{detail:{authenticated:!!session,user:session?.user||null}}));}
function saveSession(next){const email=next?.user?.email||session?.user?.email||rememberedSession?.user?.email;sessionEpoch++;session=next||null;rememberedSession=session;writeJson(SESSION_KEY,session);if(email)writeJson(REMEMBERED_EMAIL_KEY,String(email).trim());announce();return session;}
function getSession(){return session;}
const AUTH_REQUEST_TIMEOUT_MS=15000;
const AUTH_MESSAGES=Object.freeze({
  network:"Language Miner's account service could not be reached. This does not mean your account is missing. Please try again shortly.",
  timeout:"Language Miner's account service did not respond in time. This does not mean your account is missing. Please try again.",
  service_unavailable:"Language Miner's account service is temporarily unavailable. This does not mean your account is missing. Please try again later.",
  rate_limited:"Too many account requests. Please wait before trying again.",
  invalid_credentials:"Email or password is incorrect.",
  session_expired:"Your saved login expired. Enter your password to sign in again.",
  invalid_response:"The account service did not confirm this request. Please try again.",
  not_configured:"Online account access is unavailable in this copy of Language Miner. Reload the official game and try again.",
  email_confirmation:"Confirm your email address, then try logging in again.",
  weak_password:"Choose a stronger password and try again.",
  session_changed:"The selected account changed. Please try logging in again.",
  request_failed:"The account request could not be completed. Please try again."
});
function accountError(kind,{status=0,retryAfterMs=0}={}){
  const error=new Error(AUTH_MESSAGES[kind]||AUTH_MESSAGES.request_failed);
  error.name="LanguageMinerAuthError";error.kind=kind;error.status=Number(status)||0;
  error.retryable=['network','timeout','service_unavailable','rate_limited','invalid_response','request_failed'].includes(kind);
  error.sessionInvalid=kind==='session_expired';error.retryAfterMs=Math.max(0,Number(retryAfterMs)||0);return error;
}
function accountErrorMessage(error,fallback=AUTH_MESSAGES.request_failed){
  if(error?.name==='LanguageMinerAuthError'&&Object.prototype.hasOwnProperty.call(AUTH_MESSAGES,error.kind))return AUTH_MESSAGES[error.kind];
  if(error?.name==='AbortError'||error?.name==='TimeoutError')return AUTH_MESSAGES.timeout;
  if(error?.name==='TypeError'||error?.name==='NetworkError'||/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(String(error?.message||'')))return AUTH_MESSAGES.network;
  return fallback;
}
function retryAfter(response){
  const value=response.headers?.get?.('Retry-After');if(!value)return 60000;
  const seconds=Number(value),milliseconds=Number.isFinite(seconds)?seconds*1000:Date.parse(value)-Date.now();
  return Math.max(1000,Math.min(900000,Number.isFinite(milliseconds)?milliseconds:60000));
}
function responseError(path,response,payload){
  const status=Number(response.status)||0,code=String(payload?.error_code||payload?.code||payload?.error||''),description=String(payload?.error_description||payload?.msg||payload?.message||'');
  // Server text is used only to classify a failure. Never echo credentials,
  // request bodies, URLs, or arbitrary upstream/proxy text into the interface.
  if(status===429||/rate_limit|too_many_requests/i.test(code))return accountError('rate_limited',{status,retryAfterMs:retryAfter(response)});
  const rejectedRefresh=['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired','invalid_refresh_token','invalid_grant'].includes(code.toLowerCase())||!code&&/saved login expired|invalid refresh token|refresh token(?: is)? (?:invalid|expired|not found|already used)/i.test(description);
  if(path.includes('grant_type=refresh_token')&&[0,400,401,403].includes(status)&&rejectedRefresh)return accountError('session_expired',{status});
  if(status>=500||status===0||status===408||status===425||['request_timeout','unexpected_failure'].includes(code)||/invalid api key|no api key|project.*(?:paused|unavailable)/i.test(description))return accountError('service_unavailable',{status});
  if(/email_not_confirmed/i.test(code))return accountError('email_confirmation',{status});
  if(path.includes('grant_type=password')&&[400,401].includes(status))return accountError('invalid_credentials',{status});
  if(/weak_password/i.test(code))return accountError('weak_password',{status});
  return accountError('request_failed',{status});
}
async function request(path,{method="POST",body=null,token=null}={}){
  if(!enabled())throw accountError('not_configured');
  const headers={apikey:String(CONFIG.supabaseAnonKey||""),Accept:"application/json"};
  if(body!=null)headers["Content-Type"]="application/json";
  if(token)headers.Authorization=`Bearer ${token}`;
  const controller=typeof AbortController==='function'?new AbortController():null;let timer=null;
  const operation=(async()=>{
    const response=await fetch(authUrl(path),{method,headers,body:body==null?undefined:JSON.stringify(body),...(controller?{signal:controller.signal}:{})});
    let payload={},invalidJson=false;try{payload=await response.json();}catch{invalidJson=true;}
    if(!response.ok)throw responseError(path,response,payload);
    if(invalidJson&&response.status!==204)throw accountError('invalid_response');
    return payload;
  })();
  try{
    // One bounded attempt; password recovery is never automatically replayed.
    if(typeof setTimeout!=='function')return await operation;
    const timeout=new Promise((resolve,reject)=>{timer=setTimeout(()=>{reject(accountError('timeout'));controller?.abort();},AUTH_REQUEST_TIMEOUT_MS);});
    return await Promise.race([operation,timeout]);
  }catch(error){
    if(error?.name==='LanguageMinerAuthError')throw error;
    if(error?.name==='TypeError'||error?.name==='NetworkError'||error?.name==='AbortError'||/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(String(error?.message||'')))throw accountError('network');
    throw accountError('request_failed');
  }finally{if(timer!==null&&typeof clearTimeout==='function')clearTimeout(timer);}
}
async function refresh(candidate=session){
  if(!candidate?.refreshToken)throw accountError('session_expired');
  if(refreshFlight?.candidate===candidate&&refreshFlight.epoch===sessionEpoch)return refreshFlight.promise;
  const flight={candidate,epoch:sessionEpoch};
  flight.promise=(async()=>{
    const payload=await request("token?grant_type=refresh_token",{body:{refresh_token:candidate.refreshToken}}),next=normalizeSession(payload);
    if(!next)throw accountError('invalid_response');
    if(flight.epoch!==sessionEpoch)throw accountError('session_changed');
    if(candidate.migratedProfileId)next.migratedProfileId=candidate.migratedProfileId;
    return saveSession(next);
  })();
  refreshFlight=flight;
  try{return await flight.promise;}finally{if(refreshFlight===flight)refreshFlight=null;}
}
function rejectExpiredSession(candidate,error){
  if(error?.sessionInvalid===true&&(session===candidate||rememberedSession===candidate)){saveSession(null);clearLegacySessions();}
}
async function validSession(){
  if(!session)return null;
  if(Number(session.expiresAt||0)>Math.floor(Date.now()/1000)+60)return session;
  const candidate=session;
  try{return await refresh(candidate);}catch(error){rejectExpiredSession(candidate,error);throw error;}
}
async function bootstrap(){
  // Only an account explicitly activated during this page visit may bootstrap.
  if(!session)return null;
  try{return await validSession();}catch{return null;}
}
async function resumeRememberedAccount(email){
  const account=rememberedAccount();
  if(!account.canResume||String(email||"").trim().toLowerCase()!==account.email.toLowerCase())throw new Error("Enter your password to log in to this account.");
  const candidate=rememberedSession;
  if(Number(candidate.expiresAt||0)>Math.floor(Date.now()/1000)+60){session=candidate;announce();return session;}
  // Failed transport must not erase the remembered account or activate an
  // unverified expired token as a successful login during this page visit.
  try{return await refresh(candidate);}catch(error){rejectExpiredSession(candidate,error);throw error;}
}
async function signIn(email,password){
  const payload=await request("token?grant_type=password",{body:{email:String(email||"").trim(),password}}),next=normalizeSession(payload);
  if(!next)throw accountError('invalid_response');
  return saveSession(next);
}
async function signUp(displayName,email,password,legal={}){
  const name=String(displayName||"").trim().replace(/\s+/g," ");
  const redirectTo=`${location.origin}${location.pathname}`;
  const role=String(legal?.account_role||""),ageAssurance=String(legal?.age_assurance||"");
  if(!["learner_13_plus","adult_guardian","educator"].includes(role))throw new Error("Choose an eligible age and account category.");
  if(!String(legal?.terms_version||"")||!String(legal?.privacy_version||""))throw new Error("Accept the current Terms and Privacy Policy before creating an account.");
  const metadata={display_name:name,game_profile_name:name,account_role:role,age_assurance:ageAssurance,terms_version:String(legal.terms_version),privacy_version:String(legal.privacy_version),consented_at:String(legal.consented_at||new Date().toISOString())};
  const payload=await request(`signup?redirect_to=${encodeURIComponent(redirectTo)}`,{body:{email:String(email||"").trim(),password,data:metadata}}),next=normalizeSession(payload);
  if(!next)throw new Error("Account created. Email confirmation is still enabled; confirm the email, then return and sign in.");
  return saveSession(next);
}
async function resetPassword(email){
  const normalized=String(email||"").trim();
  if(!/^\S+@\S+\.\S+$/.test(normalized))throw new Error("Enter the email address used for your Language Miner account.");
  const redirectTo=`${location.origin}${location.pathname}`;
  await request(`recover?redirect_to=${encodeURIComponent(redirectTo)}`,{body:{email:normalized}});
  return true;
}
async function updatePassword(accessToken,password){
  if(String(password||'').length<8)throw new Error('Your new password must contain at least 8 characters.');
  await request('user',{method:'PUT',token:String(accessToken||''),body:{password}});
  return true;
}
async function updateUserMetadata(data){
  const current=await validSession();
  const payload=await request("user",{method:"PUT",token:current.accessToken,body:{data:data&&typeof data==="object"?data:{}}});
  if(!payload?.id)throw new Error("The account update did not return a user record.");
  return saveSession({...current,user:payload});
}
async function signOut(){
  const token=session?.accessToken;
  if(token)try{await request("logout",{token});}catch{}
  saveSession(null);
  clearLegacySessions();
}
const ADMIN_PERMISSION_KEYS=Object.freeze(['economy','health','progression','cosmetics','profile_resets','player_management','release_management','privacy_management']);
function normalizeAdminPermissions(value,legacyFull=false){const source=value&&typeof value==='object'&&!Array.isArray(value)?value:{},alpha=!legacyFull&&source.alpha_tester===true;return {...Object.fromEntries(ADMIN_PERMISSION_KEYS.map(key=>[key,alpha?['health','progression','cosmetics'].includes(key):legacyFull||source[key]===true])),alpha_tester:alpha};}
async function adminIdentity(candidate=session,retried=false){
  const current=candidate?.accessToken?candidate:await validSession();
  const userId=current?.user?.id;
  if(!userId)return {role:'',permissions:normalizeAdminPermissions({})};
  const headers={apikey:String(CONFIG.supabaseAnonKey||""),Authorization:`Bearer ${current.accessToken}`,Accept:"application/json"};
  let response=await fetch(restUrl(`app_admins?user_id=eq.${encodeURIComponent(userId)}&select=user_id,role,permissions&limit=1`),{headers});
  if(response.status===401&&!retried&&session?.refreshToken){const refreshed=await refresh();return adminIdentity(refreshed,true);}
  let legacyFull=false;
  if(!response.ok){response=await fetch(restUrl(`app_admins?user_id=eq.${encodeURIComponent(userId)}&select=user_id,role&limit=1`),{headers});legacyFull=response.ok;}
  if(!response.ok)return {role:'',permissions:normalizeAdminPermissions({})};
  let rows=[];try{rows=await response.json();}catch{}
  const row=Array.isArray(rows)?rows.find(item=>item?.user_id===userId):null,role=['owner','admin'].includes(String(row?.role||''))?String(row.role):'';
  return {role,permissions:normalizeAdminPermissions(row?.permissions,legacyFull||role==='owner')};
}
async function adminRole(candidate=session){return (await adminIdentity(candidate)).role;}
async function adminStatus(candidate=session){return !!(await adminRole(candidate));}

async function rpc(name,body={},candidate=session,retried=false){
  const current=candidate?.accessToken?candidate:await validSession();
  if(!current?.accessToken)throw new Error("Sign in to use cloud player data.");
  const response=await fetch(restUrl(`rpc/${encodeURIComponent(name)}`),{
    method:"POST",
    headers:{apikey:String(CONFIG.supabaseAnonKey||""),Authorization:`Bearer ${current.accessToken}`,Accept:"application/json","Content-Type":"application/json"},
    body:JSON.stringify(body||{})
  });
  if(response.status===401&&!retried&&session?.refreshToken){const refreshed=await refresh();return rpc(name,body,refreshed,true);}
  let payload=null;try{payload=await response.json();}catch{}
  if(!response.ok){const serverMessage=payload?.message||payload?.hint||payload?.details||`Cloud player request failed (${response.status})`;if(response.status===404&&/parent_teacher|student_link|linked_learner|schema cache|PGRST202/i.test(`${name} ${serverMessage}`))throw new Error(`Cross-device linking is not installed on this cloud project (${name}). Deploy the included Supabase linking repair migration.`);throw new Error(serverMessage);}
  return payload;
}
async function publicRpc(name,body={}){
  if(!enabled())return null;
  const key=String(CONFIG.supabaseAnonKey||"");
  const response=await fetch(restUrl(`rpc/${encodeURIComponent(name)}`),{
    method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(body||{})
  });
  let payload=null;try{payload=await response.json();}catch{}
  if(!response.ok){if(response.status===404)return null;throw new Error(payload?.message||payload?.hint||`Release status request failed (${response.status})`);}
  return payload;
}
async function functionRequest(name,body={},candidate=session,retried=false){
  const current=candidate?.accessToken?candidate:await validSession();
  if(!current?.accessToken)throw new Error("Sign in to use administrator release controls.");
  const response=await fetch(functionUrl(encodeURIComponent(name)),{
    method:"POST",headers:{apikey:String(CONFIG.supabaseAnonKey||""),Authorization:`Bearer ${current.accessToken}`,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(body||{})
  });
  if(response.status===401&&!retried&&session?.refreshToken){const refreshed=await refresh();return functionRequest(name,body,refreshed,true);}
  let payload=null;try{payload=await response.json();}catch{}
  if(!response.ok)throw new Error(payload?.error||payload?.message||`Administrator release request failed (${response.status})`);
  return payload;
}
function firstRow(payload){return Array.isArray(payload)?payload[0]||null:payload&&typeof payload==="object"?payload:null;}
async function releaseStatus(){return firstRow(await publicRpc("get_app_release_control",{p_channel:"stable"}));}
async function adminReleaseAction(body){return functionRequest("admin-release-deploy",body&&typeof body==="object"?body:{});}
async function ownerSearchAccounts(search="",limit=30){const payload=await rpc("owner_search_accounts_with_permissions",{p_search:String(search||"").trim(),p_limit:Math.max(1,Math.min(100,Number(limit)||30))});return Array.isArray(payload)?payload:[];}
async function ownerListAdmins(){const payload=await rpc("owner_list_admins_with_permissions",{});return Array.isArray(payload)?payload:[];}
async function ownerSetAlphaTesterAccess(userId,enabled=true){return firstRow(await rpc('owner_set_alpha_tester_access',{p_user_id:String(userId||''),p_enabled:enabled===true}));}
async function ownerSetAdminAccess(userId,enabled,permissions={}){return firstRow(await rpc("owner_set_admin_permissions",{p_user_id:String(userId||""),p_permissions:normalizeAdminPermissions(permissions),p_enabled:enabled===true}));}
async function ownerListAdminEvents(limit=40){const payload=await rpc("owner_list_admin_permission_events",{p_limit:Math.max(1,Math.min(100,Number(limit)||40))});return Array.isArray(payload)?payload:[];}
async function loadPlayerSave(candidate=session){return firstRow(await rpc("load_player_save",{},candidate));}
async function savePlayerState(payload,candidate=session){
  return firstRow(await rpc("save_player_state",{
    p_game_state:payload?.gameState||{},p_course_settings:payload?.courseSettings||{},
    p_display_name:String(payload?.displayName||""),p_email:String(payload?.email||""),
    p_base_revision:Math.max(0,Number(payload?.baseRevision)||0)
  },candidate));
}
async function adminSearchPlayers(search="",limit=50){
  const payload=await rpc("admin_search_players",{p_search:String(search||"").trim(),p_limit:Math.max(1,Math.min(100,Number(limit)||50))});
  return Array.isArray(payload)?payload:[];
}
async function adminGetPlayerSave(userId){return firstRow(await rpc("admin_get_player_save",{p_user_id:String(userId||"")}));}
async function adminUpdatePlayerSave(userId,payload){
  return firstRow(await rpc("admin_update_player_save",{
    p_user_id:String(userId||""),p_game_state:payload?.gameState||{},p_course_settings:payload?.courseSettings||{},
    p_target:String(payload?.target||"selected"),p_base_revision:Math.max(0,Number(payload?.baseRevision)||0)
  }));
}
async function listParentTeacherLinks(){const payload=await rpc("list_parent_teacher_links",{});return Array.isArray(payload)?payload:[];}
async function requestStudentLink(email){
  const normalized=String(email||"").trim().toLowerCase();
  if(!/^\S+@\S+\.\S+$/.test(normalized))throw new Error("Enter the email address on the learner's Language Miner account.");
  const row=firstRow(await rpc("request_student_link",{p_student_email:normalized})),adultId=String((await validSession())?.user?.id||"");
  if(!row?.id||!row?.student_user_id||String(row.adult_user_id||"")!==adultId)throw new Error("The cloud did not confirm the learner request for this signed-in account.");
  return row;
}
async function respondStudentLink(linkId,approve){return firstRow(await rpc("respond_student_link",{p_link_id:String(linkId||""),p_approve:approve===true}));}
async function removeStudentLink(linkId){return firstRow(await rpc("remove_parent_teacher_link",{p_link_id:String(linkId||"")}));}
async function loadLinkedLearnerProgress(studentUserId){return firstRow(await rpc("load_linked_learner_progress",{p_student_user_id:String(studentUserId||"")}));}
async function recordLegalConsent(legal){
  try{return firstRow(await rpc("record_legal_consent",{p_account_role:String(legal?.account_role||""),p_age_assurance:String(legal?.age_assurance||""),p_terms_version:String(legal?.terms_version||""),p_privacy_version:String(legal?.privacy_version||"")}));}
  catch(error){console.warn("The legal-consent database migration is not deployed yet.",error);return null;}
}
async function updateLegalConsent(legal){const next=await updateUserMetadata(legal);await recordLegalConsent(legal);return next;}
async function createPrivacyRequest(type,details){return firstRow(await rpc("create_privacy_request",{p_request_type:String(type||"other"),p_details:String(details||"")}));}
async function listPrivacyRequests(){const payload=await rpc("list_my_privacy_requests",{});return Array.isArray(payload)?payload:[];}
async function deleteAccount(){
  const current=await validSession();
  const response=await fetch(functionUrl("account-delete"),{method:"POST",headers:{apikey:String(CONFIG.supabaseAnonKey||""),Authorization:`Bearer ${current.accessToken}`,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({confirm:"DELETE"})});
  let payload={};try{payload=await response.json();}catch{}
  if(!response.ok)throw new Error(payload?.error||payload?.message||`Account deletion failed (${response.status})`);
  clearRememberedAccount();return payload;
}

window.languageMinerCloudAuth=Object.freeze({enabled,getSession,saveSession,bootstrap,validSession,rememberedAccount,resumeRememberedAccount,clearRememberedAccount,errorMessage:accountErrorMessage,signIn,signUp,resetPassword,updatePassword,updateUserMetadata,updateLegalConsent,recordLegalConsent,createPrivacyRequest,listPrivacyRequests,deleteAccount,signOut,adminStatus,adminRole,adminIdentity,releaseStatus,adminReleaseAction,ownerSearchAccounts,ownerListAdmins,ownerSetAdminAccess,ownerSetAlphaTesterAccess,ownerListAdminEvents,loadPlayerSave,savePlayerState,adminSearchPlayers,adminGetPlayerSave,adminUpdatePlayerSave,listParentTeacherLinks,requestStudentLink,respondStudentLink,removeStudentLink,loadLinkedLearnerProgress});
})();

// Sign-in helpers: installable PWA prompt and Supabase password recovery.
(()=>{
  'use strict';
  let installPrompt=null;
  let recoveryAccessToken='';
  let resetBusy=false,resetRetryAt=0,resetTimer=null,recoveryBusy=false;
  const message=(text,good=false)=>{const node=document.getElementById('authMessage');if(!node)return;node.textContent=text;node.style.color=good?'var(--green)':'var(--red)';};
  function accountFailureMessage(error,fallback){
    if(typeof window.languageMinerCloudAuth?.errorMessage==='function')return window.languageMinerCloudAuth.errorMessage(error,fallback);
    if(error?.name==='AbortError'||error?.name==='TimeoutError')return "Language Miner's account service did not respond in time. This does not mean your account is missing. Please try again.";
    if(error?.name==='TypeError'||/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(String(error?.message||'')))return "Language Miner's account service could not be reached. This does not mean your account is missing. Please try again shortly.";
    return fallback;
  }
  function syncResetButton(){
    const button=document.getElementById('forgotPasswordBtn');if(!button)return;
    if(resetTimer!==null){clearTimeout(resetTimer);resetTimer=null;}
    const seconds=Math.max(0,Math.ceil((resetRetryAt-Date.now())/1000));
    button.disabled=resetBusy||seconds>0;
    button.textContent=resetBusy?'Requesting password reset…':seconds?`Try again in ${seconds}s`:'Forgot password?';
    if(seconds&&!resetBusy)resetTimer=setTimeout(syncResetButton,Math.min(1000,Math.max(1,resetRetryAt-Date.now())));
  }
  const isInstalled=()=>window.matchMedia?.('(display-mode: standalone)')?.matches||window.navigator.standalone===true;
  const isAppleMobile=()=>/iphone|ipad|ipod/i.test(window.navigator.userAgent)||window.navigator.platform==='MacIntel'&&window.navigator.maxTouchPoints>1;
  const publicUrl=()=>String(window.LANGUAGE_MINER_PUBLIC_URL||document.querySelector('meta[name="language-miner-share-url"]')?.content||'https://erendragneel.github.io/language-miner/').trim();
  const isLocalPreview=()=>/^(localhost|127(?:\.\d+){3}|\[::1\])$/i.test(location.hostname);
  function installState(){return {installed:isInstalled(),ready:!!installPrompt&&!isLocalPreview(),appleMobile:isAppleMobile(),android:/android/i.test(navigator.userAgent),secure:window.isSecureContext!==false,localPreview:isLocalPreview(),publicUrl:publicUrl()};}
  function installStatusText(state=installState()){
    if(state.installed)return 'Language Miner is installed from the current website.';
    if(state.ready)return 'Language Miner is ready to install from '+state.publicUrl;
    if(state.appleMobile)return 'Tap Install App for Safari Add to Home Screen instructions.';
    if(!state.secure)return 'Installation requires the secure Language Miner website: '+state.publicUrl;
    return 'Tap Install App for browser instructions. If no system prompt appears, choose Install app or Add to Home screen from the browser menu.';
  }
  function syncInstallButtons(){
    const state=installState();
    document.querySelectorAll('[data-language-miner-install]').forEach(button=>{
      button.textContent=state.installed?'✓ App Installed':'📲 Install App';
      button.disabled=state.installed;
      button.dataset.installReady=String(state.ready);
      button.dataset.installState=state.installed?'installed':state.ready?'ready':state.appleMobile?'ios-help':state.secure?'browser-help':'secure-site-required';
      button.title=state.installed?'Language Miner is already installed':state.ready?'Install Language Miner on this device':state.appleMobile?'Show iPhone or iPad installation steps':'Show installation steps for this browser';
    });
    const status=document.getElementById('v6InstallStatus');if(status)status.textContent=installStatusText(state);
    const instructions=document.getElementById('v6InstallInstructions');if(instructions&&(state.ready||state.installed))instructions.hidden=true;
  }
  function showInstallInstructions(){
    const state=installState();
    const steps=state.appleMobile?['Open the official Language Miner website in Safari.','Tap Share, then Add to Home Screen.','Tap Add. Open Language Miner from its Home Screen icon.']:state.android?['Open the official Language Miner website in Chrome, Edge, or Samsung Internet.','Open the browser menu and choose Install app or Add to Home screen.','Confirm Install or Add. Open Language Miner from its Home screen icon.']:['Open the official Language Miner website in Chrome or Edge.','Choose Install app from the address bar or browser menu.','Confirm Install, then open Language Miner from your apps.'];
    const instructions=state.appleMobile
      ?'To install Language Miner on iPhone or iPad: open the game in Safari, tap Share, then choose Add to Home Screen and Add.'
      :'To install Language Miner: open '+state.publicUrl+' in Chrome, Edge, or Samsung Internet. Open the browser menu, choose Install app or Add to Home screen, then confirm Install.';
    const panel=document.getElementById('v6InstallInstructions');
    if(panel){panel.hidden=false;const copy=panel.querySelector('p'),link=panel.querySelector('a');if(copy)copy.textContent=instructions;if(link)link.href=state.publicUrl;panel.scrollIntoView?.({behavior:'smooth',block:'nearest'});}
    let help=document.getElementById('languageMinerInstallHelp');
    if(!help){
      help=document.createElement('div');help.id='languageMinerInstallHelp';help.className='install-help-overlay';help.setAttribute('aria-hidden','true');help.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="installHelpTitle"><button class="install-help-close" type="button" aria-label="Close">×</button><span>DESKTOP &amp; HOME-SCREEN APP</span><h2 id="installHelpTitle">💻 Install Language Miner</h2><p class="install-help-copy"></p><ol><li>Open the official Language Miner website.</li><li>In Chrome or Edge, choose <strong>Install app</strong> from the address bar or browser menu.</li><li>Confirm <strong>Install</strong>. Language Miner will get its own desktop and Start menu icon.</li></ol><div><a class="install-help-open" target="_blank" rel="noopener">Open official website</a><button class="install-help-done" type="button">Done</button></div></section>';
      document.body.appendChild(help);const close=()=>{help.classList.remove('open');help.setAttribute('aria-hidden','true');};help.querySelector('.install-help-close').onclick=close;help.querySelector('.install-help-done').onclick=close;help.addEventListener('click',event=>{if(event.target===help)close();});
    }
    help.querySelector('section>span').textContent=state.appleMobile?'IPHONE & IPAD APP':state.android?'ANDROID APP':'DESKTOP APP';
    help.querySelector('#installHelpTitle').textContent=(state.appleMobile||state.android?'📲':'💻')+' Install Language Miner';
    help.querySelector('ol').replaceChildren(...steps.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
    help.querySelector('.install-help-copy').textContent=state.localPreview?'This preview is running only on this computer. Open the official secure website first so the installed app continues working after the preview closes.':instructions;
    help.querySelector('.install-help-open').href=state.publicUrl;help.classList.add('open');help.setAttribute('aria-hidden','false');
    message(instructions,true);
  }
  async function requestInstall(){
    const state=installState();if(state.installed){syncInstallButtons();return {outcome:'installed'};}
    if(state.localPreview||!installPrompt){showInstallInstructions();syncInstallButtons();return {outcome:'instructions'};}
    const prompt=installPrompt;installPrompt=null;
    try{
      await prompt.prompt();
      const result=await Promise.resolve(prompt.userChoice).catch(()=>null);
      if(result?.outcome==='accepted')message('Language Miner was installed successfully.',true);
      else if(result?.outcome==='dismissed')message('Installation was cancelled. You can try again from the browser menu.',true);
      syncInstallButtons();return result||{outcome:'prompted'};
    }catch(error){showInstallInstructions();syncInstallButtons();return {outcome:'instructions',error:String(error?.message||error)};}
  }
  function bindInstallButtons(root=document){
    root.querySelectorAll?.('[data-language-miner-install]').forEach(button=>{if(button.dataset.installBound)return;button.dataset.installBound='1';button.addEventListener('click',requestInstall);});
    syncInstallButtons();
  }
  window.LanguageMinerInstall=Object.freeze({bind:bindInstallButtons,sync:syncInstallButtons,request:requestInstall,state:installState,publicUrl});
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;syncInstallButtons();});
  window.addEventListener('appinstalled',()=>{installPrompt=null;syncInstallButtons();message('Language Miner was installed successfully.',true);});
  window.addEventListener('DOMContentLoaded',()=>{
    const hash=new URLSearchParams(location.hash.replace(/^#/,''));
    if(hash.get('type')==='recovery'&&hash.get('access_token')){
      recoveryAccessToken=hash.get('access_token');const card=document.querySelector('.auth-card'),panel=document.getElementById('authRecoveryPanel');
      card?.classList.add('auth-recovery-active');if(panel)panel.hidden=false;setTimeout(()=>document.getElementById('authRecoveryPassword')?.focus(),0);
    }
    bindInstallButtons();
    document.getElementById('forgotPasswordBtn')?.addEventListener('click',async()=>{
      if(resetBusy||Date.now()<resetRetryAt)return;
      const email=document.getElementById('authEmail')?.value?.trim(),cloud=window.languageMinerCloudAuth;
      if(!/^\S+@\S+\.\S+$/.test(email||'')){message('Enter the email address used for your Language Miner account.');return;}
      if(typeof cloud?.resetPassword!=='function'){message('Account help is unavailable in this copy of Language Miner. Reload the game and try again.');return;}
      resetBusy=true;syncResetButton();
      try{
        const result=await cloud.resetPassword(email);
        if(result!==true&&result?.accepted!==true){message('The account service did not confirm this reset request. Please try again.');return;}
        resetRetryAt=Date.now()+60000;
        message('Reset request accepted. If that address has a Language Miner account, check its inbox and spam folder for a reset link.',true);
      }
      catch(error){
        if(error?.kind==='rate_limited')resetRetryAt=Date.now()+Math.max(1000,Math.min(900000,Number(error.retryAfterMs)||60000));
        message(accountFailureMessage(error,'Password reset could not be started. Please try again.'));
      }
      finally{resetBusy=false;syncResetButton();}
    });
    document.getElementById('authRecoverySubmit')?.addEventListener('click',async()=>{
      if(recoveryBusy)return;
      const password=document.getElementById('authRecoveryPassword')?.value||'',confirm=document.getElementById('authRecoveryConfirm')?.value||'',button=document.getElementById('authRecoverySubmit');
      if(password.length<8){message('Your new password must contain at least 8 characters.');return;}
      if(password!==confirm){message('The two new passwords do not match.');return;}
      if(typeof window.languageMinerCloudAuth?.updatePassword!=='function'){message('Password recovery is unavailable in this copy of Language Miner. Reload the game and try again.');return;}
      recoveryBusy=true;
      button.disabled=true;button.textContent='Saving password…';
      try{
        const result=await window.languageMinerCloudAuth.updatePassword(recoveryAccessToken,password);
        if(result!==true){message('The account service did not confirm the password change. Please try again.');return;}
        window.languageMinerCloudAuth.clearRememberedAccount?.();if(typeof window.renderRememberedLogin==='function')window.renderRememberedLogin();recoveryAccessToken='';history.replaceState(null,'',location.pathname+location.search);document.querySelector('.auth-card')?.classList.remove('auth-recovery-active');document.getElementById('authRecoveryPanel').hidden=true;for(const id of ['authPassword','authRecoveryPassword','authRecoveryConfirm']){const input=document.getElementById(id);if(input)input.value='';}message('Password updated. You can now sign in with your new password.',true);
      }
      catch(error){message(accountFailureMessage(error,'The new password could not be saved. Please try again.'));}
      finally{recoveryBusy=false;button.disabled=false;button.textContent='Save New Password';}
    });
  });
})();

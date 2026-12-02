/* The required introduction and optional handbook share the real Settings UI. */
(()=>{
 'use strict';
 function sync(){
  const grid=document.querySelector('.game-menu-grid');
  if(grid&&!grid.querySelector('[data-my-progress]')){
   const progress=document.createElement('button');progress.id='playMyProgressEntry';progress.type='button';progress.dataset.myProgress='1';progress.dataset.menuCategoryName='player';
   progress.innerHTML='<span aria-hidden="true">📊</span><strong>My Progress &amp; Grades</strong>';
   progress.hidden=grid.closest('.miner-interface-menu')?.dataset.category!=='player';
   progress.onclick=()=>{window.closeGameMenu?.();window.openLanguageMinerMyProgress?.();};grid.append(progress);
  }
  const guide=document.getElementById('v6SettingsGuide');if(!guide)return;
  let replay=document.getElementById('playSettingsTutorial');
  if(!replay){
   replay=document.createElement('button');replay.id='playSettingsTutorial';replay.type='button';
   replay.onclick=()=>{document.querySelector('[data-v6-close="settings"]')?.click();window.LanguageMinerBeginnerTutorial?.replay?.();};
   guide.after(replay);
  }
  const locale=window.LanguageMinerI18n?.getLocale?.()||'en',source='Replay beginner tutorial';
  const label=window.LanguageMinerBeginnerTutorialPhrases?.[locale]?.[source]||window.LanguageMinerI18n?.translate?.(source)||source;
  if(replay.textContent!==label)replay.textContent=label;
 }
 function init(){sync();new MutationObserver(sync).observe(document.body,{childList:true,subtree:true});window.addEventListener('lm-interface-language-changed',sync);}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

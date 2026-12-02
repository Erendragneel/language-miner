/* Bundled lessons stay offline. Purchases are handled only by native Play Billing. */
window.LANGUAGE_MINER_PLAY_EDITION = true;
window.JAPANESE_MINER_PATREON_CONFIG = Object.freeze({enabled:false});
window.LanguageMinerPatreonPreview = Object.freeze({allowed:tier=>{
 if((window.LanguageMinerPlayAccess?.tier()||0)>=tier)return true;
 window.LanguageMinerPlayBilling?.open();return false;
},refresh:()=>{},open:()=>window.LanguageMinerPlayBilling?.open()});
window.open = () => null;
// Pronunciation uses bundled recordings. Do not offer a device/cloud fallback.
if (window.speechSynthesis) {
  window.speechSynthesis.cancel();
  window.speechSynthesis.getVoices = () => [];
  window.speechSynthesis.speak = utterance => utterance?.onerror?.({error:'synthesis-unavailable'});
}

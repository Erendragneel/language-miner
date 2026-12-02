const fs=require('node:fs'),path=require('node:path');
module.exports=(base,media,source,runtimeSource=source)=>{
 const rewrite=text=>text.replace(/<a\b[^>]*class=["'][^"']*v6-coach-patreon[^"']*["'][^>]*>[\s\S]*?<\/a>/gi,'').replace(/<a\b[^>]*href=["']https:\/\/(?:discord\.gg|discord\.com)[^"']*["'][^>]*>[\s\S]*?<\/a>/gi,'').replaceAll('https://www.patreon.com/cw/Erendragneel/membership','index.html#play-memberships').replaceAll('https://www.patreon.com/','index.html#play-memberships').replace(/\bPatreon\b/g,'Google Play').replace(/\bPATREON\b/g,'GOOGLE PLAY');
 // Only staged Android files change; website assets and membership flows remain intact.
 for(const file of fs.readdirSync(base))if(/\.(js|html|css)$/.test(file))fs.writeFileSync(path.join(base,file),rewrite(fs.readFileSync(path.join(base,file),'utf8')));
 fs.writeFileSync(path.join(base,'play-previews.js'),rewrite(fs.readFileSync(path.join(runtimeSource,'patreon-previews.js'),'utf8')));
 let heart=fs.readFileSync(path.join(runtimeSource,'patreon-heart-videos.js'),'utf8');
 for(let tier=1;tier<=3;tier++){
  const names=['','supporter','companion-keeper','settlement-founder'];
  heart=heart.replaceAll(`patreon-tier-${tier}-${names[tier]}.png`,`play-tier-${tier}.jpg`).replaceAll(`patreon-tier-${tier}-feature-reel.mp4`,`play-tier-${tier}.mp4`);
 }
 heart=rewrite(heart).replaceAll('https://www.patreon.com','index.html#play-memberships').replaceAll('narration and background music','narration').replaceAll('Narration and background music','Narration').replaceAll('Narration are on.','Narration is on.').replaceAll('24-second','short').replaceAll('The full 24 seconds must play','The full video must play');
 fs.writeFileSync(path.join(base,'play-heart-videos.js'),heart);
 for(let tier=1;tier<=3;tier++)for(const ext of ['jpg','mp4']){
  const from=path.join(__dirname,'../promo',`play-tier-${tier}.${ext}`);
  if(!fs.existsSync(from))throw Error('Generate Google Play promo media before staging: '+from);
  fs.copyFileSync(from,path.join(media,`play-tier-${tier}.${ext}`));
 }
 const v6path=path.join(base,'v6.js');let v6=fs.readFileSync(v6path,'utf8');
 const start=v6.indexOf('function openPatreon(){'),end=v6.indexOf('window.openJapaneseMinerPatreon=',start);
 if(start<0||end<0)throw Error('Membership renderer changed');
 v6=v6.slice(0,start)+'function openPatreon(){window.LanguageMinerPlayBilling?.open();}\n'+v6.slice(end);
 fs.writeFileSync(v6path,v6.replaceAll('Connect and verify the Google Play account that owns your Language Miner membership.','Subscribe or restore your purchase through Google Play to unlock this feature.').replaceAll('Connect Google Play','View memberships'));
 const v5path=path.join(base,'v5-6400.js');let v5=fs.readFileSync(v5path,'utf8');
 if(!v5.includes('function activeCompanion(){'))throw Error('Companion gate changed');
 v5=v5.replace('function activeCompanion(){','function activeCompanion(){if((window.LanguageMinerPlayAccess?.tier()||0)<2)return COMPANIONS[0];');
 v5=v5.replace('function buildingLevel(id){','function buildingLevel(id){if((window.LanguageMinerPlayAccess?.tier()||0)<3)return 0;');
 v5=v5.replace('<small class="settlement-preserve-note">Purchased building levels are permanent and remain saved.</small>','<small class="settlement-preserve-note">${window.LanguageMinerPlayReviewer?.active()?\'Demo building changes are temporary and reset on reload.\':\'Purchased building levels are permanent and remain saved.\'}</small>');
 fs.writeFileSync(v5path,v5);
 const guidePath=path.join(base,'game-guide.js');let guide=fs.readFileSync(guidePath,'utf8');
 guide=guide.replace('const GUIDE_PHRASES=',`TOPICS.push({id:'play-memberships',category:'help',icon:'⭐',title:'Google Play memberships',summary:'Optional monthly benefits.',path:'Top bar → Memberships',steps:['Core lessons stay free. View the local price in Memberships before subscribing.','Use Restore purchases with the same Google Play account. Backups do not grant membership access.','Watch a free feature video when eligible to earn one heart every six hours; no subscription is required.'],note:'Supporter unlocks cosmetics; Companion Keeper also unlocks companions; Settlement Founder also unlocks settlements and study games. In-game prices and level requirements still apply.',actions:[]});\nconst GUIDE_PHRASES=`);
 guide=guide.replaceAll('Companions and settlement upgrades use earned currency and gameplay progress.','Companions and settlement upgrades require the corresponding Google Play membership, earned currency, and gameplay progress.').replaceAll('Claim included study games from the Arcade section of the Shop.','Settlement Founder members can claim all eight study games from the Arcade section of the Shop.');
 fs.writeFileSync(guidePath,guide);
 const html=path.join(base,'index.html');let page=fs.readFileSync(html,'utf8');
 page=page.replace('</head>','<link rel="stylesheet" href="patreon-previews.css"><link rel="stylesheet" href="patreon-heart-videos.css"><link rel="stylesheet" href="patreon-heart-video-media.css"></head>');
 page=page.replace('</body>','<script src="play-billing.js" defer></script><script src="play-previews.js" defer></script><script src="play-heart-videos.js" defer></script></body>');fs.writeFileSync(html,page);
};

'use strict';
// Adapt the reviewed website's live menu tour to the bundled local-player UI.
// The shared tutorial still owns eligibility, saved progress and input guards.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const phrases={
 en:['Players & backups','Your progress stays on this device. Export a backup before changing devices or uninstalling. Import creates a separate player.','Inspect the progress and statistics saved for this player on this device.','Your progress, Settings, Players & backups, and Game Guide.'],
 es:['Jugadores y copias de seguridad','Tu progreso se guarda en este dispositivo. Exporta una copia antes de cambiar de dispositivo o desinstalar. Importar crea un jugador separado.','Consulta el progreso y las estadísticas guardados de este jugador en este dispositivo.','Tu progreso, Ajustes, Jugadores y copias de seguridad, y Guía del juego.'],
 ru:['Игроки и резервные копии','Прогресс хранится на этом устройстве. Экспортируйте резервную копию перед сменой устройства или удалением приложения. Импорт создаёт отдельного игрока.','Просмотрите прогресс и статистику этого игрока, сохранённые на этом устройстве.','Ваш прогресс, настройки, игроки и резервные копии, руководство по игре.'],
 ja:['プレイヤーとバックアップ','進行状況はこの端末に保存されます。端末の変更やアプリの削除前にバックアップをエクスポートしてください。インポートすると別のプレイヤーが作成されます。','この端末に保存されたプレイヤーの進行状況と統計を確認します。','進行状況、設定、プレイヤーとバックアップ、ゲームガイド。'],
 ko:['플레이어 및 백업','진행 상황은 이 기기에 저장됩니다. 기기를 바꾸거나 앱을 삭제하기 전에 백업을 내보내세요. 가져오기는 별도의 플레이어를 만듭니다.','이 기기에 저장된 이 플레이어의 진행 상황과 통계를 확인하세요.','내 진행 상황, 설정, 플레이어 및 백업, 게임 가이드.'],
 zh:['玩家与备份','进度保存在此设备上。更换设备或卸载前，请导出备份。导入会创建一个独立的玩家。','查看此设备上保存的该玩家的进度和统计。','你的进度、设置、玩家与备份以及游戏指南。'],
 it:['Giocatori e backup','I progressi restano su questo dispositivo. Esporta un backup prima di cambiare dispositivo o disinstallare. L’importazione crea un giocatore separato.','Consulta i progressi e le statistiche di questo giocatore salvati su questo dispositivo.','I tuoi progressi, Impostazioni, Giocatori e backup e Guida del gioco.'],
 fr:['Joueurs et sauvegardes','Votre progression reste sur cet appareil. Exportez une sauvegarde avant de changer d’appareil ou de désinstaller. L’importation crée un joueur distinct.','Consultez la progression et les statistiques de ce joueur enregistrées sur cet appareil.','Votre progression, Paramètres, Joueurs et sauvegardes et Guide du jeu.'],
 de:['Spieler und Sicherungen','Dein Fortschritt bleibt auf diesem Gerät. Exportiere vor einem Gerätewechsel oder der Deinstallation eine Sicherung. Der Import erstellt einen separaten Spieler.','Sieh dir den auf diesem Gerät gespeicherten Fortschritt und die Statistiken dieses Spielers an.','Dein Fortschritt, Einstellungen, Spieler und Sicherungen sowie Spielanleitung.'],
 pt:['Jogadores e backups','Seu progresso fica neste dispositivo. Exporte um backup antes de trocar de dispositivo ou desinstalar. A importação cria um jogador separado.','Veja o progresso e as estatísticas deste jogador salvos neste dispositivo.','Seu progresso, Configurações, Jogadores e backups e Guia do jogo.'],
 vi:['Người chơi và sao lưu','Tiến độ được lưu trên thiết bị này. Hãy xuất bản sao lưu trước khi đổi thiết bị hoặc gỡ cài đặt. Nhập bản sao lưu sẽ tạo một người chơi riêng.','Xem tiến độ và số liệu của người chơi này được lưu trên thiết bị này.','Tiến độ của bạn, Cài đặt, Người chơi và sao lưu, và Hướng dẫn trò chơi.'],
 th:['ผู้เล่นและข้อมูลสำรอง','ความคืบหน้าจะเก็บไว้ในอุปกรณ์นี้ ส่งออกข้อมูลสำรองก่อนเปลี่ยนอุปกรณ์หรือถอนการติดตั้ง การนำเข้าจะสร้างผู้เล่นแยกต่างหาก','ดูความคืบหน้าและสถิติของผู้เล่นนี้ที่บันทึกไว้ในอุปกรณ์นี้','ความคืบหน้าของคุณ การตั้งค่า ผู้เล่นและข้อมูลสำรอง และคู่มือเกม'],
 tr:['Oyuncular ve yedekler','İlerlemen bu cihazda saklanır. Cihaz değiştirmeden veya uygulamayı kaldırmadan önce yedek dışa aktar. İçe aktarma ayrı bir oyuncu oluşturur.','Bu oyuncunun bu cihazda kayıtlı ilerlemesini ve istatistiklerini incele.','İlerlemen, Ayarlar, Oyuncular ve yedekler ve Oyun Rehberi.'],
 id:['Pemain dan cadangan','Progres tetap di perangkat ini. Ekspor cadangan sebelum berganti perangkat atau menghapus aplikasi. Impor membuat pemain terpisah.','Lihat progres dan statistik pemain ini yang tersimpan di perangkat ini.','Progresmu, Pengaturan, Pemain dan cadangan, serta Panduan Game.'],
 pl:['Gracze i kopie zapasowe','Postęp pozostaje na tym urządzeniu. Wyeksportuj kopię przed zmianą urządzenia lub odinstalowaniem. Import tworzy osobnego gracza.','Sprawdź postęp i statystyki tego gracza zapisane na tym urządzeniu.','Twój postęp, Ustawienia, Gracze i kopie zapasowe oraz Przewodnik po grze.'],
 el:['Παίκτες και αντίγραφα ασφαλείας','Η πρόοδός σου παραμένει σε αυτή τη συσκευή. Εξήγαγε αντίγραφο πριν αλλάξεις συσκευή ή απεγκαταστήσεις την εφαρμογή. Η εισαγωγή δημιουργεί ξεχωριστό παίκτη.','Δες την πρόοδο και τα στατιστικά αυτού του παίκτη που είναι αποθηκευμένα σε αυτή τη συσκευή.','Η πρόοδός σου, Ρυθμίσεις, Παίκτες και αντίγραφα ασφαλείας και Οδηγός παιχνιδιού.'],
 uk:['Гравці та резервні копії','Прогрес зберігається на цьому пристрої. Експортуйте резервну копію перед зміною пристрою або видаленням застосунку. Імпорт створює окремого гравця.','Перегляньте прогрес і статистику цього гравця, збережені на цьому пристрої.','Ваш прогрес, налаштування, гравці та резервні копії, посібник із гри.']
};
const sources=phrases.en;
function replaceOnce(source,from,to){assert.equal(source.split(from).length,2,'The reviewed tutorial integration changed: '+from.slice(0,90));return source.replace(from,to);}
function transform(source){
 const integration=`
 // The bundled edition has local players and local statistics; web accounts,
 // family links, browser installation and hosted community tools do not apply.
 const nativeRemove=new Set(['progress-activity','progress-course','progress-assessments','progress-practice','progress-overview','open-family','family-manage','family-dashboard','family-link','family-menu','settings-install']);
 for(let i=STEPS.length-1;i>=0;i--)if(nativeRemove.has(STEPS[i].id))STEPS.splice(i,1);
 const nativeStep=(id,values)=>{const step=STEPS.find(row=>row.id===id);if(!step)throw Error('Native tutorial step is missing: '+id);Object.assign(step,values);};
 COPY['navigation.player'].body=${JSON.stringify(sources[3])};
 nativeStep('player-category',{body:COPY['navigation.player'].body});
 nativeStep('open-progress',{target:'[data-my-progress],[data-feature-open="statistics"]',body:${JSON.stringify(sources[2])},expected:opened('featureCenterOverlay')});
 nativeStep('progress-menu',{scene:'feature:statistics',target:'#backFeatureCenterToMenu'});
 const progressIndex=STEPS.findIndex(row=>row.id==='progress-menu');
 STEPS.splice(progressIndex,0,{id:'progress-statistics',scene:'feature:statistics',target:'#featureCenterContent',action:'info',title:COPY['player.progress'].title,body:${JSON.stringify(sources[2])},expected:''});
 nativeStep('open-account',{title:${JSON.stringify(sources[0])},body:${JSON.stringify(sources[1])},expected:'#playProfileManager:not([hidden])'});
 nativeStep('account-menu',{scene:'local-profile',target:'#playClose',expected:'!#playProfileManager:not([hidden])'});
 const accountIndex=STEPS.findIndex(row=>row.id==='account-menu');
 STEPS.splice(accountIndex,0,{id:'account-local-tools',scene:'local-profile',target:'#playProfileManager .play-card',action:'info',title:${JSON.stringify(sources[0])},body:${JSON.stringify(sources[1])},expected:''});
 STEPS.splice(accountIndex+2,0,{id:'account-return-menu',scene:'home',target:'[data-adventure="menu"],#gameMenuBtn',action:'click',...COPY['navigation.back'],expected:opened('gameMenuOverlay')});
 nativeStep('open-help',{...COPY['help.guide'],expected:opened('completeGameGuide')});
 nativeStep('help-options',{scene:'guide',target:'#completeGuideSearch',...COPY['help.guide']});
 nativeStep('help-menu',{scene:'guide',target:'#completeGuideMenu'});
 // Temporary review samples intentionally cannot access normal profile backups.
 if(window.LanguageMinerPlayReviewer?.active?.()===true)for(let i=STEPS.length-1;i>=0;i--)if(['open-account','account-local-tools','account-menu','account-return-menu'].includes(STEPS[i].id))STEPS.splice(i,1);
`;
 source=replaceOnce(source,' const ids=new Set(STEPS.map(step=>step.id));',integration+' const ids=new Set(STEPS.map(step=>step.id));');
 source=replaceOnce(source,"for(const selector of ['#v5Close'","for(const selector of ['#playClose','#v5Close'");
 source=replaceOnce(source,"   else if(kind==='progress')","   else if(kind==='local-profile'){closeViews();window.closeGameMenu?.();window.LanguageMinerPlay?.open?.();}\n   else if(kind==='progress')");
 source=replaceOnce(source,'exempt:hasPractice(game,settings)','exempt:window.LanguageMinerPlayReviewer?.active?.()===true||hasPractice(game,settings)');
 return source;
}
function stage(base){
 const tutorial=path.join(base,'beginner-tutorial.js');fs.writeFileSync(tutorial,transform(fs.readFileSync(tutorial,'utf8')));
 const pack=path.join(base,'beginner-tutorial-phrases.js');
 fs.appendFileSync(pack,'\n// Native local-player instructions, complete for the 17 interface languages.\n(()=>{const sources='+JSON.stringify(sources)+',translations='+JSON.stringify(phrases)+';const original=window.LanguageMinerBeginnerTutorialPhrases||{};window.LanguageMinerBeginnerTutorialPhrases=Object.freeze(Object.fromEntries(Object.entries(translations).map(([code,values])=>[code,Object.freeze({...original[code],...Object.fromEntries(sources.map((source,index)=>[source,values[index]]))})])));})();\n');
 const index=path.join(base,'index.html');const html=fs.readFileSync(index,'utf8');assert(!html.includes('src="play-tutorial.js"'),'Native tutorial adapter already installed');fs.writeFileSync(index,replaceOnce(html,'</body>','<script src="play-tutorial.js" defer></script></body>'));
 return {languages:Object.keys(phrases).length,offlinePhrases:sources.length};
}
module.exports=Object.assign(stage,{transform,phrases,sources});

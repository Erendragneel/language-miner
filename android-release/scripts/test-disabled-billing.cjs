// Runs the real membership module with a small DOM/native-bridge fixture.
// No browser, Google connection, purchase, or paid service is used.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.resolve(__dirname,'../web/play-billing.js'),'utf8');
const calls=[],entitlements=[],intervals=[];
function element(){
 const node={hidden:false,disabled:false,dataset:{},focus(){},setAttribute(){}};
 Object.defineProperty(node,'innerHTML',{get(){return this.html||'';},set(html){
  this.html=html;this.buttons=[];
  for(const match of html.matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs)){
   const attributes=match[1],button={disabled:/\bdisabled\b/.test(attributes),dataset:{},focus(){}};
   button.id=attributes.match(/\bid="([^"]+)"/)?.[1];
   const product=attributes.match(/\bdata-play-product="([^"]*)"/);
   if(product)button.dataset.playProduct=product[1];
   this.buttons.push(button);
  }
 }});
 node.querySelector=selector=>selector==='h1'?{focus(){}}:node.buttons?.find(button=>'#'+button.id===selector);
 node.querySelectorAll=selector=>selector==='[data-play-product]'?node.buttons.filter(button=>'playProduct'in button.dataset):[];
 return node;
}
const app={inert:false},document={visibilityState:'visible',activeElement:{focus(){}},body:{appendChild(node){document.panel=node;}},createElement:element,
 querySelector:selector=>selector==='.app'?app:null,addEventListener(){}};
const window={LanguageMinerAndroid:{billingRefresh(){calls.push('refresh');},billingBuy(id){calls.push('buy:'+id);},billingManage(){calls.push('manage');}},
 LanguageMinerPlay:{save(){calls.push('save');}},setJapaneseMinerVerifiedSupporterEntitlement(value){entitlements.push(value);}};
vm.runInNewContext(source,{window,document,Date,setInterval(fn){intervals.push(fn);}});
const api=window.LanguageMinerPlayBilling;
api.open();
const panel=document.panel;
assert.equal(panel.querySelector('#playRestore').disabled,true);
assert.equal(panel.querySelector('#playManageSubscription').disabled,true);
assert.equal(panel.querySelectorAll('[data-play-product]').every(button=>button.disabled),true);
assert.match(panel.innerHTML,/Purchases, restore, and subscription management are disabled/);
calls.length=0;
for(const button of panel.buttons)if(button.id!=='playMembershipClose')button.onclick?.();
assert.deepEqual(calls,[],'Disabled actions reject even direct handler invocation');
const products=[{id:'lm_supporter',tier:1,price:'$1.00',available:true},{id:'lm_companion_keeper',tier:2,price:'$3.00',available:true},{id:'lm_settlement_founder',tier:3,price:'$5.00',available:true}];
api.receive({tier:3,expiresAt:Date.now()+60000,configured:false,message:'Disabled',products});
assert.equal(api.tier(),0,'Unconfigured native state cannot grant benefits');
assert.equal(entitlements.at(-1).tier,0);
assert.equal(panel.querySelectorAll('[data-play-product]').every(button=>button.disabled),true);
api.receive({tier:3,expiresAt:Date.now()+60000,configured:'true',message:'Invalid configuration',products});
assert.equal(api.tier(),0,'Configuration requires a literal true');
api.receive({tier:0,expiresAt:0,configured:true,message:'Ready',products});
assert.equal(panel.querySelector('#playRestore').disabled,false);
assert.equal(panel.querySelector('#playManageSubscription').disabled,false);
panel.querySelectorAll('[data-play-product]')[1].onclick();
panel.querySelector('#playRestore').onclick();panel.querySelector('#playManageSubscription').onclick();
assert.deepEqual(calls,['buy:lm_companion_keeper','refresh','manage'],'Configured behavior retains purchase/restore/manage');
api.receive({tier:0,expiresAt:0,configured:true,message:'Pending',products:products.map(product=>({...product,available:false}))});
assert.equal(api.tier(),0);assert.equal(panel.querySelectorAll('[data-play-product]').every(button=>button.disabled),true);
api.receive({tier:2,expiresAt:Date.now()+60000,configured:true,message:'Active',products:products.map(product=>({...product,available:false}))});
assert.equal(api.tier(),2);assert.equal(entitlements.at(-1).tier,2);
api.receive({tier:2,expiresAt:Date.now()-1,configured:true,message:'Expired',products:[]});
assert.equal(api.tier(),0);assert.equal(entitlements.at(-1).tier,0);
panel.querySelector('#playMembershipClose').onclick();
assert.equal(panel.hidden,true);assert.equal(app.inert,false);
console.log('PASS: disabled controls reject actions and benefits; enabled purchase/restore/manage, pending, active, expired, and close behavior preserved.');

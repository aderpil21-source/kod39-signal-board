import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const T=Date.parse('2026-12-31T12:00:00Z');
const A={id:'a20261231-SU1234',dir:'a',n:'SU1234',state:'plan',label:'По расписанию',city:'Москва',plan:T+3600000,aliases:['FV1234'],iata:'SVO'};
const B={...A,id:'a20261231-FV1234',n:'FV1234',city:'Санкт-Петербург',iata:'LED',aliases:[]};
const legacy='a20261231-FV1234';
const publicHTML=await readFile(new URL(process.env.BASELINE?'./flights/original-index.html':'./flights/index.html',import.meta.url),'utf8').catch(()=>null);
const WorkerPage=publicHTML?null:(await import(process.env.BASELINE?'./original-flight-page.mjs':'./flight-page.mjs')).flightPage;
async function harness({rows,watchIds,open,channel}){
 const RealDate=Date;class Clock extends RealDate{constructor(...a){super(...(a.length?a:[T]))}static now(){return T}}
 const nodes=new Map();
 const mk=id=>({id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,setAttribute(){},addEventListener(){},getBoundingClientRect(){return {top:0}},querySelectorAll(){return []},querySelector(){return {focus(){}}},scrollIntoView(){},click(){this.onclick?.()}});
 const ids=['clock','rows','pick','a','d','an','dn','title','toggle','notice','q','intl','top','reload','stamp','main-menu-link','board-reserve'];
 for(const id of ids)nodes.set(id,mk(id));
 const document={hidden:false,activeElement:null,getElementById(id){if(nodes.has(id))return nodes.get(id);if(nodes.get('rows').innerHTML.includes('id="'+id+'"')){if(!nodes.has(id))nodes.set(id,mk(id));return nodes.get(id)}return null},querySelectorAll(){return []},addEventListener(){}};
 const acts=[];let watches=[...watchIds];
 const fetch=async (url,options)=>{
  if(url.includes('watch')){
   const x=JSON.parse(options.body);acts.push({action:x.action,flight:x.flight});
   if(x.action==='off')watches=watches.filter(k=>k!==x.flight);else if(x.action==='on')watches.push(x.flight);
   return new Response(JSON.stringify({watches}),{status:200});
  }
  return new Response(JSON.stringify({checked:T,rows}),{headers:{date:new RealDate(T).toUTCString()}});
 };
 const hash=channel==='vk'?'#watch=42.'+T+'.'+'a'.repeat(32)+'.'+'b'.repeat(64):'';
 const window={scrollBy(){},scrollTo(){},addEventListener(){},...(channel==='tg'?{Telegram:{WebApp:{initData:'synthetic-local-session'}}}:{})};
 const ctx={window,document,location:{search:'?flight='+open,hash,pathname:'/flights/',origin:'https://signal.kod39media.ru'},history:{replaceState(){}},Date:Clock,URLSearchParams,AbortController,AbortSignal,fetch,Intl,Math,sessionStorage:{getItem(){return null},setItem(){}},setTimeout(){return 1},clearTimeout(){},setInterval(){},performance,console};
 const script=publicHTML?publicHTML.match(/<script>([\s\S]*?)<\/script>/)[1]:WorkerPage('test-nonce',channel).match(/<script nonce="test-nonce">([\s\S]*?)<\/script>/)[1];
 vm.runInNewContext(script,ctx);
 const tick=()=>new Promise(r=>setImmediate(r));await tick();await tick();
 return {acts,html:()=>nodes.get('rows').innerHTML,async click(){nodes.get('rows').onclick({target:{closest:q=>q==='button[data-watch]'?{dataset:{watch:open}}:null}});await tick();await tick();}};
}
for(const channel of publicHTML?['vk']:['tg','vk']){
 test('exact server watch identity wins over another primary row alias '+channel,async()=>{
  const h=await harness({rows:[A,B],watchIds:[B.id],open:A.id,channel});
  assert.match(h.html(),/data-watch="a20261231-SU1234" aria-pressed="false"/);
  await h.click();assert.deepEqual(h.acts.at(-1),{action:'on',flight:A.id});
 });
 test('exact watched row remains on and cancels its own key '+channel,async()=>{
  const h=await harness({rows:[A,B],watchIds:[B.id],open:B.id,channel});
  assert.match(h.html(),/data-watch="a20261231-FV1234" aria-pressed="true"/);
  await h.click();assert.deepEqual(h.acts.at(-1),{action:'off',flight:B.id});
 });
 test('unique renamed codeshare cancels exact server-issued dated ID '+channel,async()=>{
  const h=await harness({rows:[A],watchIds:[legacy],open:A.id,channel});
  assert.match(h.html(),/data-watch="a20261231-SU1234" aria-pressed="true"/);
  await h.click();assert.deepEqual(h.acts.at(-1),{action:'off',flight:legacy});
  assert.match(h.html(),/data-watch="a20261231-SU1234" aria-pressed="false"/);
 });
 test('ambiguous legacy alias is disabled without false pressed state or POST '+channel,async()=>{
  const other={...B,id:'a20261231-DP1234',n:'DP1234',aliases:['FV1234']};
  const h=await harness({rows:[A,other],watchIds:[legacy],open:A.id,channel});
  assert.match(h.html(),/data-watch="a20261231-SU1234" disabled/);
  assert.match(h.html(),/Подписка требует уточнения/);assert.doesNotMatch(h.html(),/data-watch="a20261231-SU1234" aria-pressed/);
  await h.click();assert.equal(h.acts.length,1);
 });
 test('duplicate matching historical subscriptions require chat clarification '+channel,async()=>{
  const h=await harness({rows:[A],watchIds:[legacy,A.id],open:A.id,channel});
  assert.match(h.html(),/Подписка требует уточнения/);await h.click();assert.equal(h.acts.length,1);
 });
 test('same number next dated day is independent '+channel,async()=>{
  const h=await harness({rows:[A],watchIds:['a20270101-FV1234'],open:A.id,channel});
  assert.match(h.html(),/data-watch="a20261231-SU1234" aria-pressed="false"/);
 });
}

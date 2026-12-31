import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const base=process.env.BASELINE?'../baseline':'.';
const {chooseBoard}=await import(base+'/snapshot.mjs');
const source=await readFile(base+'/flights/index.html','utf8');
const script=source.match(/<script>([\s\S]*?)<\/script>/)[1];
const T=Date.parse('2026-12-31T12:00:00Z');
const flight={id:'d20261231-SU1234',dir:'d',n:'SU1234',state:'plan',label:'По расписанию',city:'Москва',plan:T+3600000,aliases:[],iata:'SVO'};
const raw=(checked=T,rows=[flight])=>({checked,rows});
async function harness({live=raw(),copy=raw(),watch=null,query='',inline=null,open=false}={}){
 let time=T,response=live,snapshot=copy,watchResponse=watch;
 const RealDate=Date;class Clock extends RealDate{constructor(...a){super(...(a.length?a:[time]))}static now(){return time}}
 const nodes=new Map(),event=new Map(),intervals=[];
 const mk=id=>({id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,setAttribute(){},addEventListener(){},getBoundingClientRect(){return {top:0}},querySelectorAll(){return []},querySelector(){return {focus(){}}},scrollIntoView(){},click(){this.onclick?.()}});
 const ids=['clock','rows','pick','a','d','an','dn','title','toggle','notice','q','intl','top','reload','stamp','main-menu-link','board-reserve'];
 for(const id of ids)nodes.set(id,mk(id));
 if(inline)nodes.get('board-reserve').textContent=JSON.stringify(inline);
 const document={hidden:false,activeElement:null,getElementById(id){if(nodes.has(id))return nodes.get(id);if(nodes.get('rows').innerHTML.includes('id="'+id+'"')){if(!nodes.has(id))nodes.set(id,mk(id));return nodes.get(id)}return null},querySelectorAll(){return []},addEventListener(k,v){event.set(k,v)}};
 const reqs=[];const win={scrollBy(){},scrollTo(){},addEventListener(k,v){event.set(k,v)}};
 const fetch=async (url,options)=>{reqs.push(url);let x=url.includes('watch')?watchResponse:url.includes('workers.dev')?response:snapshot;if(x instanceof Error)throw x;if(url.includes('watch'))return new Response(JSON.stringify(x?.body||{}),{status:x?.status||401});return new Response(JSON.stringify(x));};
 const hash=watch?'#watch=42.'+T+'.'+'a'.repeat(32)+'.'+'b'.repeat(64):'';
 const context={window:win,document,location:{search:query+(open?(query?'&':'?')+'flight='+flight.id:''),hash,pathname:'/flights/',origin:'https://signal.kod39media.ru'},history:{replaceState(){}},Date:Clock,URLSearchParams,AbortController,AbortSignal,fetch,Intl,Math,sessionStorage:{getItem(){return null},setItem(){}},setTimeout(){return 1},clearTimeout(){},setInterval(f){intervals.push(f)},performance,console};
 vm.runInNewContext(script,context);
 const tick=()=>new Promise(r=>setImmediate(r));await tick();await tick();
 return {nodes,reqs,event,intervals,setResponse(x){response=x},setSnapshot(x){snapshot=x},setWatch(x){watchResponse=x},setTime(x){time=x},async reload(){nodes.get('reload').onclick();await tick();await tick()}};
}
test('future direct response cannot be labelled live',async()=>{
 const selected=await chooseBoard(async url=>new Response(JSON.stringify(url==='live'?raw(T+120000):raw(T-60000))),'live','copy',T);
 assert.equal(selected.mode,'snapshot');
});
test('response expiry rechecked after awaited fetch',async()=>{
 const selected=await chooseBoard(async url=>{if(url==='live'){await new Promise(r=>setTimeout(r,25));return new Response(JSON.stringify(raw(T-89990)))}return new Response(JSON.stringify(raw(T-60000)))},'live','copy',T);
 assert.equal(selected.mode,'snapshot');
});
test('explicit reserve-only link never calls Worker or signed watch endpoint',async()=>{
 const h=await harness({query:'?reserve=1',watch:{status:200,body:{watches:[]}},open:true});
 assert.ok(h.reqs.some(x=>x.startsWith('snapshot.json')));assert.ok(h.reqs.every(x=>!x.includes('workers.dev')));
 assert.match(h.nodes.get('stamp').textContent,/Резервная копия/);
});
test('fresh board retained and visibly marked on failed direct fetch then stale status stripped',async()=>{
 const h=await harness();assert.match(h.nodes.get('stamp').textContent,/Проверено/);
 h.setTime(T+30000);h.setResponse(Error('offline'));await h.reload();
 assert.match(h.nodes.get('stamp').textContent,/Последняя проверка.*Нет связи/);assert.match(h.nodes.get('rows').innerHTML,/Москва/);
 h.setTime(T+90000);h.intervals[0]();
 assert.match(h.nodes.get('stamp').textContent,/Только расписание/);assert.match(h.nodes.get('rows').innerHTML,/Только расписание/);
});
test('older live response cannot replace fresher verified board',async()=>{
 const h=await harness({live:raw(T,[{...flight,label:'Посадка'}]),copy:raw(T-60000)});
 h.setTime(T+30000);h.setResponse(raw(T-20000));
 await h.reload();assert.match(h.nodes.get('rows').innerHTML,/Посадка/);
});
test('malformed success response cannot expose uncertain watch toggle',async()=>{
 const h=await harness({watch:{status:200,body:{}},open:true});const html=h.nodes.get('rows').innerHTML;
 assert.doesNotMatch(html,/data-watch="d20261231-SU1234"/);assert.match(html,/Не удалось подтвердить/);
 h.setWatch({status:200,body:{watches:[flight.id]}});await h.reload();
 assert.match(h.nodes.get('rows').innerHTML,/data-watch="d20261231-SU1234" aria-pressed="true"/);
});
test('schedule-only state permits confirmed off but not new watch opt-in',async()=>{
 const h=await harness({live:Error('offline'),copy:raw(T-3600000),watch:{status:200,body:{watches:[]}},open:true});
 assert.match(h.nodes.get('stamp').textContent,/Только расписание/);assert.doesNotMatch(h.nodes.get('rows').innerHTML,/data-watch="d20261231-SU1234"/);
 h.setWatch({status:200,body:{watches:[flight.id]}});await h.reload();
 assert.match(h.nodes.get('rows').innerHTML,/data-watch="d20261231-SU1234" aria-pressed="true"/);
});
test('navigation labels do not imply only current date',async()=>{
 const h=await harness({live:raw(T,[{...flight,international:true,plan:T+36*3600000}])});
 assert.equal(h.nodes.get('toggle').textContent,'Все рейсы');h.nodes.get('intl').onclick();assert.equal(h.nodes.get('title').textContent,'Международные рейсы');
});

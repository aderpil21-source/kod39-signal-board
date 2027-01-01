import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import {sanitizeBoard} from './snapshot.mjs';
import {publishNoticeV2} from './notice-v2.mjs';
const upstream='https://kod39-signal-vk.aderpil21.workers.dev/flights/data';
const r=await fetch(upstream,{signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'},redirect:'error'});
if(!r.ok)throw Error('Public board unavailable: '+r.status);
const raw=await r.text();
if(raw.length>4_000_000)throw Error('Response too large');
const snap=sanitizeBoard(JSON.parse(raw));
if(Date.now()-snap.checked>90000)throw Error('Public board is stale: keep previous Pages deployment');
const html=await readFile('flights/index.html','utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if(!js||!html.includes('KOD39_SCRIPT_HASH'))throw Error('Invalid public board template');
new Script(js); // syntax verification of shipped client
if(!js.includes("location.origin==='https://signal.kod39media.ru'")||!js.includes("history.replaceState")||!js.includes("credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'")||!js.includes('watchAuth&&watchReady'))throw Error('Missing branded auth boundary');
const hash=createHash('sha256').update(js).digest('base64');
await mkdir('dist/flights',{recursive:true});
// Fixed, small silent MP4 assets used by verified Telegram flight notices.
await mkdir('dist/flights/notice-v1',{recursive:true});
for(const name of ['boarding','cancel','delay','departure','landing']){
 const file='flights/notice-v1/'+name+'.mp4';
 const bytes=await readFile(file);
 if(bytes.length<10000||bytes.length>100000||bytes.toString('ascii',4,8)!=='ftyp')throw Error('Invalid notification animation '+name);
 await copyFile(file,'dist/'+file);
}
console.log('FLIGHT_NOTICE_ANIMATIONS_COPIED',5);
await publishNoticeV2();
await writeFile('dist/.nojekyll','');
await writeFile('dist/index.html',await readFile('index.html'));
for(const file of ['robots.txt','sitemap.xml']) await copyFile(file,'dist/'+file);
const marker='<div id="board-reserve" hidden></div>';
if(!html.includes(marker))throw Error('Missing inline fallback');
const escaped=JSON.stringify(snap).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const ent=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const local=t=>new Date(t+7200000).toISOString(),day=local(snap.checked).slice(0,10),stamp=local(snap.checked).slice(8,10)+'.'+local(snap.checked).slice(5,7)+' · '+local(snap.checked).slice(11,16)+' КЛД';
const staticRows=['d','a'].map(dir=>'<section aria-label="'+(dir==='d'?'Вылеты':'Прилёты')+'"><h2 style="margin:12px 0">'+(dir==='d'?'Вылеты':'Прилёты')+'</h2>'+snap.rows.filter(f=>f.dir===dir&&local(f.plan).slice(0,10)===day).map(f=>'<article style="padding:12px;margin:6px 0"><div class="row"><span class="time">'+ent(local(f.plan).slice(11,16))+'</span><span><strong>'+ent(f.city)+'</strong><span class="sub">'+ent(f.n)+' · '+ent(f.company)+'</span></span><span class="badge plan">Только расписание</span></div></article>').join('')+'</section>').join('');
const placeholder='<div id="rows"><noscript>Для обновления табло включите JavaScript или откройте сайт Храброво</noscript></div>';
if(!html.includes(placeholder))throw Error('Missing static schedule placeholder');
const ready=html.replace('KOD39_SCRIPT_HASH',()=>hash)
 .replace(marker,()=>'<div id="board-reserve" hidden>'+escaped+'</div>')
 .replace(placeholder,()=>'<div id="rows"><p class="note">Расписание на '+day.slice(8,10)+'.'+day.slice(5,7)+'.'+day.slice(0,4)+'. Копия проверена '+stamp+'. Актуальный статус уточняйте в аэропорту.</p>'+staticRows+'</div>')
 .replace('role="status">Запрашиваем данные</span>',()=> 'role="status">Только расписание · '+stamp+'</span>');
assert(ready.includes('Расписание на '));
await writeFile('dist/flights/index.html',ready);
console.log('INLINE_RESERVE_EMBEDDED',snap.rows.length);
// Run the actual shipped client with both network routes stalled. Inline reserve
// must paint real rows synchronously before any fetch can resolve.
const elems=new Map(),element=id=>{
 if(!elems.has(id))elems.set(id,{textContent:id==='board-reserve'?JSON.stringify(snap):'',innerHTML:'',value:'',style:{},setAttribute(){},addEventListener(){},getBoundingClientRect(){return {top:0}},focus(){}});
 return elems.get(id);
};
const doc={hidden:false,getElementById:id=>!id||['touchdown','jet','replay','swap'].includes(id)?null:element(id),querySelectorAll:()=>[],addEventListener(){},activeElement:null};
const win={addEventListener(){},scrollTo(){}};
new Script(js).runInNewContext({document:doc,window:win,location:{search:'',hash:'',origin:'https://signal.kod39media.ru',pathname:'/flights/'},history:{replaceState(){}},URLSearchParams,URL,AbortController,fetch:()=>new Promise(()=>{}),setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,Intl,Date,Math,console,sessionStorage:{getItem:()=>null,setItem(){}},requestAnimationFrame:()=>0,cancelAnimationFrame(){}});
assert.match(element('stamp').textContent,snap.policy==='kgd-only'?/Табло Храброво/:/Резервная копия/);assert.match(element('rows').innerHTML,/class="row"/);
console.log('INLINE_BOARD_PAINTED_WITH_BOTH_NETWORKS_STALLED');
await writeFile('dist/flights/snapshot.json',JSON.stringify(snap));
await writeFile('dist/flights/geo-data.json',JSON.stringify({license:'ODbL 1.0; Natural Earth & OurAirports public domain; timezone-boundary-builder © OpenStreetMap contributors',regions:snap.regions,airports:snap.ports}));
console.log('DME_SEARCH_ROWS',snap.rows.filter(f=>f.iata==='DME'||f.portCode==='DME').map(f=>f.dir+':'+f.n).join(','));
console.log('Public snapshot rows:',snap.rows.length,'Checked:',new Date(snap.checked).toISOString());

await (await import('./reserve.mjs')).publishReserve(snap);

import test from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeBoard,scheduleOnlyBoard,chooseBoard,boardExpired,reserveBoard} from './snapshot.mjs';
const now=Date.parse('2026-12-30T12:00:00+02:00'),old=now-60*60000,row={id:'a20261230-N42103',dir:'a',n:'N42103',plan:now,city:'Москва',label:'В полёте',state:'air',aliases:[],expected:now+60000,actual:now-600000,arrivedAt:now-1000,gate:'107',remote:{at:now,report:'Отправлен'},track:{at:now,km:100},leg:{start:now-600000,end:now}};
const reserve={checked:old,rows:[row,{...row,id:'a20261231-N42103',plan:now+86400000}],weather:{UUEE:{temp:3,at:now,description:'Облачно'}}};
test('stale reserve only current-day plan; no factual statuses, tracking, delays or weather',()=>{const r=scheduleOnlyBoard(reserve,now);assert.equal(r.rows.length,1);assert.equal(r.rows[0].state,'plan');assert.equal(r.rows[0].label,'Только расписание');for(const k of ['expected','actual','arrivedAt','gate','remote','track','leg'])assert(!(k in r.rows[0]));assert.deepEqual(r.weather,{});assert(!boardExpired(r,'schedule',now));assert(boardExpired(r,'schedule',now+86400000));assert.throws(()=>scheduleOnlyBoard({...reserve,checked:now-27*3600000},now));});
test('stale copy never treated as live',async()=>{const fetcher=async()=>new Response(JSON.stringify(reserve));assert.equal((await chooseBoard(fetcher,'live','reserve',now)).mode,'schedule');});

test('valid reserve paints before slow direct fetch, then upgrades to live',async()=>{
 let resolveLive,notices=[];const wait=new Promise(resolve=>{resolveLive=resolve});
 const fresh={...reserve,checked:now-60000},fetcher=async url=>url==='live'?wait:new Response(JSON.stringify(fresh));
 const promise=chooseBoard(fetcher,'live','reserve',now,undefined,v=>notices.push(v.mode));
 await new Promise(resolve=>setTimeout(resolve,30));assert.deepEqual(notices,['snapshot']);
 resolveLive(new Response(JSON.stringify(fresh)));
 assert.equal((await promise).mode,'live');
});
test('successful direct source never overwritten by late reserve',async()=>{
 let resolveReserve,notices=[];const wait=new Promise(resolve=>{resolveReserve=resolve});const fresh={...reserve,checked:now-60000};
 const promise=chooseBoard(async url=>url==='live'?new Response(JSON.stringify(fresh)):wait,'live','reserve',now,undefined,v=>notices.push(v.mode));
 assert.equal((await promise).mode,'live');resolveReserve(new Response(JSON.stringify(reserve)));await new Promise(resolve=>setTimeout(resolve,30));assert.deepEqual(notices,[]);
});

test('inline reserve usable independently even if both network requests fail',async()=>{
 const fresh={...reserve,checked:now-60000};
 assert.equal(reserveBoard(fresh,now).next.rows[0].n,'N42103');assert.equal(reserveBoard(fresh,now).mode,'snapshot');
 assert.equal(reserveBoard(reserve,now).mode,'schedule');
 await assert.rejects(chooseBoard(async()=>{throw Error('network blocked')},'live','reserve',now));
});

test('actual public HTML matches airport name, IATA, translit, flight number and unresolved Moscow safely',async()=>{
 const {readFile}=await import('node:fs/promises');const h=await readFile('flights/index.html','utf8'),a=h.indexOf('/** Match the exact airport data'),b=h.indexOf('(function client',a);
 assert(a>=0&&b>a);const match=new Function(h.slice(a,b)+'\nreturn flightMatchesQuery')();
 const dme={iata:'DME',portCode:'DME',city:'Москва',airport:'Домодедово',n:'U6372',aliases:[]},svo={iata:'SVO',city:'Москва',n:'SU1001',aliases:[]},mow={iata:'MOW',city:'Москва',n:'S71212',aliases:[]};
 for(const q of ['DME','dMe','Домодедово','Domodedovo','Москва DME','SVO DME','U6 372','Moscow'])assert(match(dme,q),q);
 for(const q of ['SVO','Шереметьево','Sheremetyevo','СУ1001'])assert(match(svo,q),q);
 assert(!match(mow,'DME'));assert(!match(svo,'Домодедово'));assert(match({portCode:'LED',city:'Санкт-Петербург',aliases:[]},'Pulkovo'));
 assert(h.includes('flightMatchesQuery(f,rawQuery)'));
});

test('valid cross-day plans remain and malformed dates/private fields are removed in both public sanitizers',async()=>{
 const accepted=[{...row,plan:now-48*3600000,id:'a20261228-VALID1'},{...row,plan:now+48*3600000,id:'a20270101-VALID2'}];
 const bad=[0,-1,1e20,Infinity,now+73*3600000].map((plan,i)=>({...row,id:'a20261230-BAD'+i,plan}));
 const fixture={checked:now,rows:[...accepted,{...row,expected:1e20,actual:-1,arrivedAt:now+73*3600000,remote:{at:1e20,report:'not valid',token:'fake-private'},track:{at:1e20,km:1},leg:{start:0,end:1e20,at:1e20},auth:'fake-private',user_id:123}],ports:{UUEE:['point',1,2,'Europe/Moscow','UUEE','fake-private']},weather:{UUEE:{at:1e20,temp:3,token:'fake-private'}},token:'fake-private',accountId:123};
 fixture.rows.push(...bad);
 const {readFile}=await import('node:fs/promises');const h=await readFile('flights/index.html','utf8');
 const inline=h.match(/function sanitizeBoard[\s\S]*?\n\}/)?.[0];assert(inline);
 const client=new Function(inline+'\nreturn sanitizeBoard')();
 for(const fn of [sanitizeBoard,client]){
  const result=fn(fixture,now);assert.equal(result.rows.length,3);assert.equal(result.rows[0].plan,accepted[0].plan);assert.equal(result.rows[1].plan,accepted[1].plan);
  const x=result.rows.at(-1);for(const k of ['expected','actual','arrivedAt','remote','track','auth','user_id'])assert(!(k in x),k);assert.deepEqual(x.leg,{});
  assert.deepEqual(result.weather,{});assert.equal(result.ports.UUEE.length,5);assert(!JSON.stringify(result).includes('fake-private'));assert(!('accountId' in result));
  for(const f of result.rows)assert.doesNotThrow(()=>new Date(f.plan+7200000).toISOString());
  assert.throws(()=>fn({...fixture,rows:bad},now),/empty board/);
  assert.throws(()=>fn({...fixture,checked:1e20},1e20),/expired board/);
 }
});
test('literal dollar sequences survive the actual publisher replacement chain',async()=>{
 const {readFile}=await import('node:fs/promises');const p=await readFile('publish.mjs','utf8');
 const expr=p.match(/const ready=([\s\S]*?);\nassert\(ready\.includes/)?.[1];assert(expr);
 const fill=new Function('html','hash','marker','escaped','placeholder','day','stamp','staticRows','return '+expr);
 const literal="A$&B$'C$"+String.fromCharCode(96)+"D$$E";
 const marker='<div id="board-reserve" hidden></div>',placeholder='<div id="rows"><noscript>Test</noscript></div>';
 const raw='KOD39_SCRIPT_HASH'+marker+placeholder+'role="status">Запрашиваем данные</span>';
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const escaped=esc(JSON.stringify({city:literal})),staticRows='<p>'+esc(literal)+'</p>';
 const result=fill(raw,'HASH',marker,escaped,placeholder,'2026-12-31','31.12 · 03:00 КЛД',staticRows);
 assert(result.includes('<div id="board-reserve" hidden>'+escaped+'</div>'));
 assert(result.includes(staticRows));assert.equal(result.split('id="board-reserve"').length-1,1);
 assert.equal(result.split('id="rows"').length-1,1);
});

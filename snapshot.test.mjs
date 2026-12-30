import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleOnlyBoard,chooseBoard,boardExpired,reserveBoard} from './snapshot.mjs';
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

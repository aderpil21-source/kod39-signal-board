import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleOnlyBoard,chooseBoard,boardExpired} from './snapshot.mjs';
const now=Date.parse('2026-12-30T12:00:00+02:00'),old=now-60*60000,row={id:'a20261230-N42103',dir:'a',n:'N42103',plan:now,city:'Москва',label:'В полёте',state:'air',aliases:[],expected:now+60000,actual:now-600000,arrivedAt:now-1000,gate:'107',remote:{at:now,report:'Отправлен'},track:{at:now,km:100},leg:{start:now-600000,end:now}};
const reserve={checked:old,rows:[row,{...row,id:'a20261231-N42103',plan:now+86400000}],weather:{UUEE:{temp:3,at:now,description:'Облачно'}}};
test('stale reserve only current-day plan; no factual statuses, tracking, delays or weather',()=>{const r=scheduleOnlyBoard(reserve,now);assert.equal(r.rows.length,1);assert.equal(r.rows[0].state,'plan');assert.equal(r.rows[0].label,'Только расписание');for(const k of ['expected','actual','arrivedAt','gate','remote','track','leg'])assert(!(k in r.rows[0]));assert.deepEqual(r.weather,{});assert(!boardExpired(r,'schedule',now));assert(boardExpired(r,'schedule',now+86400000));assert.throws(()=>scheduleOnlyBoard({...reserve,checked:now-27*3600000},now));});
test('stale copy never treated as live',async()=>{const fetcher=async()=>new Response(JSON.stringify(reserve));assert.equal((await chooseBoard(fetcher,'live','reserve',now)).mode,'schedule');});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {renderReserve} from './reserve.mjs';
const template=await readFile(new URL('./reserve/index.html',import.meta.url),'utf8');
const checked=Date.parse('2026-12-30T12:00:00Z');
const sample={checked,rows:[{dir:'d',plan:checked,n:'SU123',city:'Москва',label:'По расписанию',secret:'must-not-leak'},{dir:'a',plan:checked,n:'X1',city:'</script><img src=x onerror=alert(1)>',label:'<b>Посадка</b>',userId:123}],ports:{private:1},token:'must-not-leak'};
test('safe minimal copy and real CSP hash',()=>{const html=renderReserve(template,sample);const copy=html.match(/<script type="application\/json" id="flight-copy">([\s\S]*?)<\/script>/)[1];assert.equal(copy.includes('</script>'),false);assert.equal(copy.includes('must-not-leak'),false);assert.deepEqual(Object.keys(JSON.parse(copy)),['checked','rows']);assert.deepEqual(Object.keys(JSON.parse(copy).rows[0]),['dir','plan','n','city','label']);assert.match(html,/30\.12\.2026, 14:00/);const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];assert.ok(html.includes('sha256-'+createHash('sha256').update(js).digest('base64')));assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/RESERVE_(DATA|STAMP|SCRIPT_HASH)|workers\.dev|fetch\(/)});
test('reject missing board',()=>{assert.throws(()=>renderReserve(template,{}))});
test('no external resource references except clicked links',()=>{const html=renderReserve(template,sample);assert.doesNotMatch(html,/<(?:img|link|script)[^>]+(?:src|href)\s*=/i);assert.doesNotMatch(html,/url\s*\(/i);for(const path of ['https://kgdavia.ru/','https://avl39.ru/routes/reg/kaliningrad/','https://visit-kaliningrad.ru/','https://t.me/kod39_signal_bot','https://vk.me/kod39media'])assert.ok(html.includes(path))});
import {runInNewContext} from 'node:vm';
function executeAt(now,board=sample){
 const html=renderReserve(template,board);const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];const copy=html.match(/<script type="application\/json" id="flight-copy">([\s\S]*?)<\/script>/)[1];
 const nodes=new Map();const make=()=>({textContent:'',hidden:true,dataset:{},children:[],append(...xs){this.children.push(...xs)},replaceChildren(){this.children=[]}});const get=id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)};get('flight-copy').textContent=copy;let tick;let current=now;
 class Clock extends Date{static now(){return current}}
 runInNewContext(js,{document:{getElementById:get,createElement:make,addEventListener(){}},Date:Clock,setInterval:f=>{tick=f}});
 return{get,tick:t=>{current=t;tick()}};
}
test('client freshness and expiration, including loaded tab aging',()=>{let x=executeAt(checked+60_000);assert.equal(x.get('status').dataset.mode,'fresh');assert.equal(x.get('arrivals').hidden,false);assert.equal(x.get('arrival-list').children[0].children[1].children[0].textContent,'<b>Посадка</b>');x.tick(checked+720_000);assert.equal(x.get('status').dataset.mode,'schedule');assert.equal(x.get('arrival-list').children[0].children[1].children[0].textContent,'Только расписание');x.tick(checked+27*3600000);assert.equal(x.get('status').dataset.mode,'unavailable');assert.equal(x.get('arrival-list').children.length,0);assert.equal(x.get('arrivals').hidden,true)});
test('client future timestamp/current local day checks',()=>{let x=executeAt(checked-120001);assert.equal(x.get('status').dataset.mode,'unavailable');x=executeAt(checked+11*3600000);assert.equal(x.get('status').dataset.mode,'unavailable');assert.equal(x.get('arrivals').hidden,true)});

test('reserve renderer rejects invalid checked timestamp and omits invalid flight timestamps, preserves literal dollar strings',()=>{
 const literal="A$&B$'C$"+String.fromCharCode(96)+"D$$E";
 const flight={dir:'a',n:'T1',city:literal,label:'План',token:'fake-private'};
 const fixture={checked,rows:[{...flight,plan:checked+48*3600000},{...flight,plan:1e20},{...flight,plan:-1},{...flight,plan:checked+73*3600000}]};
 const result=renderReserve(template,fixture),copy=JSON.parse(result.match(/<script type="application\/json" id="flight-copy">([\s\S]*?)<\/script>/)[1]);
 assert.equal(copy.rows.length,1);assert.equal(copy.rows[0].city,literal);assert(!JSON.stringify(copy).includes('fake-private'));
 assert.throws(()=>renderReserve(template,{...fixture,checked:1e20}),/Missing public snapshot/);
});
test('future-dated copy never claims fresh regional status',()=>{let x=executeAt(checked-30000);assert.equal(x.get('status').dataset.mode,'schedule');assert.equal(x.get('arrival-list').children[0].children[1].children[0].textContent,'Только расписание');x=executeAt(checked-120001);assert.equal(x.get('status').dataset.mode,'unavailable')});

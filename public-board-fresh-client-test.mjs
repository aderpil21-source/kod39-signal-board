import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import{readFile}from'node:fs/promises';
const html=await readFile(process.env.BASELINE_HTML||'flights/index.html','utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const T=Date.parse('2026-12-31T12:00:00Z'),id='d20261231-SU1234',base={id,dir:'d',n:'SU1234',state:'plan',label:'По расписанию',city:'Москва',plan:T+3600000,aliases:[],iata:'SVO'};
const raw=(r=base,checked=T,extra={})=>({checked,rows:[r],...extra});
async function h({live=raw(),copy=raw(),watches=[],query='',signed=true,flightId=id,reduced=false,at=T}={}){let time=at,response=live,snapshot=copy,watchMode='ok',watchIds=watches,seq=0;const actions=[],reqs=[],nodes=new Map(),event=new Map(),intervals=[],timers=new Map(),focus=[];
const RealDate=Date;class Clock extends RealDate{constructor(...a){super(...(a.length?a:[time]))}static now(){return time}}
const mk=id=>({id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,dataset:{},isConnected:true,attrs:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(){},getBoundingClientRect(){return{top:0}},querySelectorAll(){return[]},querySelector(sel){return{disabled:false,focus(){focus.push(sel)}}},scrollIntoView(){},click(){this.onclick?.()},getContext(){return null},remove(){}});
for(const id of ['clock','rows','pick','a','d','an','dn','title','toggle','notice','q','intl','top','reload','stamp','main-menu-link','board-reserve'])nodes.set(id,mk(id));
const document={hidden:false,activeElement:null,getElementById(id){if(nodes.has(id))return nodes.get(id);if(nodes.get('rows').innerHTML.includes('id="'+id+'"')){nodes.set(id,mk(id));return nodes.get(id)}return null},querySelectorAll(){return[]},addEventListener(k,v){event.set(k,v)}};
const fetch=async(url,opt)=>{reqs.push(url);if(url.includes('watch')){const a=JSON.parse(opt.body);actions.push({action:a.action,flight:a.flight});if(watchMode==='hang')return new Promise(()=>{});if(a.action==='off')watchIds=watchIds.filter(k=>k!==a.flight);if(a.action==='on')watchIds.push(a.flight);return Response.json({watches:watchIds})}const v=url.includes('workers.dev')?response:snapshot;if(v instanceof Error)throw v;return Response.json(v)};
const hash=signed?'#watch=42.'+T+'.'+'a'.repeat(32)+'.'+'b'.repeat(64):'';
vm.runInNewContext(js,{window:{scrollBy(){},scrollTo(){},addEventListener(k,v){event.set(k,v)},matchMedia(){return {matches:reduced,addEventListener(k,v){event.set('motion:'+k,v)}}}},document,location:{search:'?flight='+flightId+(query?'&'+query:''),hash,pathname:'/flights/',origin:'https://signal.kod39media.ru'},history:{replaceState(){}},Date:Clock,URLSearchParams,AbortController,AbortSignal,fetch,Intl,Math,sessionStorage:{getItem(){return null},setItem(){}},setTimeout(f,ms){timers.set(++seq,{f,ms});return seq},clearTimeout(k){timers.delete(k)},setInterval(f){intervals.push(f)},performance,console});
const settle=async()=>{await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r))};await settle();return{nodes,actions,reqs,timers,focus,document,event,setReduced(x){reduced=x;event.get('motion:change')?.()},html:()=>nodes.get('rows').innerHTML,setTime(x){time=x},setLive(x){response=x},setCopy(x){snapshot=x},setWatch(x){watchMode=x},tick(){intervals[0]()},async deadline(){for(const[k,v]of timers)if(v.ms===12000){timers.delete(k);v.f()}await settle()},async reload(){nodes.get('reload').onclick();await settle()},async click(){nodes.get('rows').onclick({target:{closest:q=>q==='button[data-watch]'?{dataset:{watch:id}}:null}});await settle()}}}
test('terminal active exact off, no new on',async()=>{const x=await h({live:raw({...base,state:'landed',label:'Прибыл'}),watches:[id]});assert.match(x.html(),/data-watch="d20261231-SU1234" aria-pressed="true"/);await x.click();assert.deepEqual(x.actions.at(-1),{action:'off',flight:id});assert.doesNotMatch(x.html(),/data-watch=/);const y=await h({live:raw({...base,state:'landed',label:'Прибыл'})});await y.click();assert.equal(y.actions.length,1)});
test('reserve copy cannot enable, can cancel exact, explicit reserve no worker',async()=>{const x=await h({live:Error('offline'),copy:raw()});assert.doesNotMatch(x.html(),/data-watch=/);await x.click();assert.equal(x.actions.length,1);const y=await h({live:Error('offline'),copy:raw(),watches:[id]});assert.match(y.html(),/aria-pressed="true"/);await y.click();assert.equal(y.actions.at(-1).action,'off');const z=await h({query:'reserve=1',watches:[id]});assert.ok(z.reqs.some(x=>x.startsWith('snapshot.json')));assert.ok(z.reqs.every(x=>!x.includes('workers.dev')))});
test('hung get/ambiguous off deadlines, no retry and manual recovery',async()=>{const x=await h({watches:[id]});x.setWatch('hang');await x.reload();assert.match(x.html(),/aria-busy="true" disabled/);await x.click();assert.equal(x.actions.length,2);await x.deadline();assert.match(x.html(),/Не удалось проверить подписку/);assert.doesNotMatch(x.html(),/data-watch=/);x.setWatch('ok');await x.reload();assert.equal(x.actions.length,3);assert.match(x.html(),/aria-pressed="true"/);x.setWatch('hang');await x.click();await x.deadline();assert.deepEqual(x.actions.map(a=>a.action),['get','get','get','off']);await x.click();assert.equal(x.actions.length,4);x.setWatch('ok');await x.reload();assert.equal(x.actions.at(-1).action,'get')});
test('weather independently expires; actual position marker also expires',async()=>{const extra={ports:{KGD:['Калининград',1,2,'Europe/Kaliningrad','UMKK']},weather:{UMKK:{temp:7,at:T-7200000+1000,description:'Дождь'}}};const x=await h({live:Error('offline'),copy:raw(base,T,extra)});assert.match(x.html(),/7°C/);x.setTime(T+2000);x.tick();assert.doesNotMatch(x.html(),/7°C/);const y=await h({live:raw({...base,state:'air',label:'В полёте',track:{at:T-89000,km:100,progress:.4}})});assert.match(y.html(),/до прибытия ≈ 100 км/);y.setTime(T+2000);y.tick();assert.doesNotMatch(y.html(),/100 км/);assert.match(y.html(),/ждём обновления/)});
test('keyboard focus survives automatic data refresh',async()=>{const x=await h({watches:[id]});x.document.activeElement={dataset:{watch:id},closest(){return{id}}};x.setTime(T+30000);x.setLive(raw(base,T+30000));await x.reload();assert.ok(x.focus.includes('button[data-watch]'))});
test('future copy, schedule-only off, complete expiry chat fallback',async()=>{const x=await h({live:Error('offline'),copy:raw({...base,state:'landed',label:'Прибыл'},T+30000),signed:false});assert.match(x.nodes.get('stamp').textContent,/Только расписание/);assert.doesNotMatch(x.html(),/Прибыл/);const y=await h({watches:[id]});y.setTime(T+90000);y.tick();assert.match(y.nodes.get('stamp').textContent,/Только расписание/);assert.match(y.html(),/aria-pressed="true"/);await y.click();assert.equal(y.actions.at(-1).action,'off');y.setTime(T+27*3600000);y.tick();assert.doesNotMatch(y.html(),/aria-pressed|Оповещение включено/);assert.match(y.html(),/https:\/\/vk.me\/kod39media.*Мои рейсы/)})

test('public unsigned VK exact notice URL opens only requested dated flight and does not request watch capability',async()=>{
 const target={...base,id:'a20261231-N4281',dir:'a',n:'N4281',city:'Санкт-Петербург',state:'pending',label:'Прилёт уточняется',plan:T-60000};
 const x=await h({live:raw(target),signed:false,flightId:target.id});
 assert.match(x.html(),/id="a20261231-N4281" class="open"/);assert.doesNotMatch(x.html(),/id="jetStatus"/);
 assert.match(x.html(),/Схема маршрута/);assert.doesNotMatch(x.html(),/id="touchdown"|id="jet"|data-watch=/);
 assert.deepEqual(x.actions,[]);
 const landed={...target,state:'landed',label:'Прибыл',arrivedAt:T+25000};
 x.setTime(T+30000);x.setLive(raw(landed,T+30000));await x.reload();
 assert.match(x.html(),/id="a20261231-N4281" class="open"/);assert.match(x.html(),/id="touchdown"/);assert.doesNotMatch(x.html(),/id="replay"|↻ Повтор/);
 assert.deepEqual(x.actions,[]);
});
test('official timestamp and stale provenance survive direct and reserve public board sanitizer',async()=>{
 const data=raw({...base,source:'Храброво',officialObservedAt:T-7*60000,officialManual:true,officialStale:true,state:'delay',label:'Задерживается · на 13:53'},T,{policy:'kgd-only',sourceChecked:T-7*60000,sourceStale:true});
 for(const live of [data,Error('offline')]){
  const x=await h({live,copy:data});
  assert.match(x.nodes.get('stamp').textContent,/Табло Храброво на 13:53 КЛД · обновление недоступно/);
  assert.doesNotMatch(x.nodes.get('stamp').textContent,/Проверено 14:00/);
 }
});
test('expired reserve retains only exact dated official terminal fact; old delay is schedule-only',async()=>{
 const data={checked:T-14*60000,policy:'kgd-only',sourceChecked:T-20*60000,sourceStale:true,rows:[{...base,source:'Храброво',officialObservedAt:T-20*60000,officialManual:true,officialStale:true,state:'landed',label:'Прибыл в 13:30'},{...base,id:'a20261231-SU1235',dir:'a',n:'SU1235',source:'Храброво',officialObservedAt:T-20*60000,state:'delay',label:'Задерживается'}]};
 const x=await h({live:Error('offline'),copy:data});
 assert.match(x.nodes.get('stamp').textContent,/Табло Храброво на 13:40/);
 assert.match(x.html(),/Прибыл в 13:30/);assert.doesNotMatch(x.html(),/Задерживается/);
});

test('intentional schedule cache in direct board respects due time; actual HTTP loss is still labelled unavailable',async()=>{
 const data=raw({...base,source:'Храброво',officialObservedAt:T-7*60000},T,{policy:'kgd-only',sourceChecked:T-7*60000,sourceNextCheck:T+23*60000,sourceStale:false});
 const direct=await h({live:data,copy:data});
 assert.equal(direct.nodes.get('stamp').textContent,'Табло Храброво на 13:53 КЛД');
 const reserve=await h({live:Error('offline'),copy:data});
 assert.match(reserve.nodes.get('stamp').textContent,/обновление недоступно/);
});

const officialExtra={policy:'kgd-only',sourceChecked:T,sourceStale:false,sourceNextCheck:T+5*60000};
const officialRow={...base,source:'Храброво',officialObservedAt:T,officialStale:false,officialManual:false,state:'air',label:'Вылетел',actual:T-25*60000,plan:T-35*60000};
test('public Pages official departure without remote ETA: illustrative moving route, no fictitious trace or destination marker',async()=>{
 const x=await h({live:raw(officialRow,T,officialExtra),signed:false});assert.match(x.html(),/id="jetSchematic"/);assert.match(x.html(),/Вылетел из Храброво · прибытие уточняется/);assert.match(x.html(),/Схема маршрута/);
 assert.doesNotMatch(x.html(),/id="jet"|id="trail"|id="trace"|до прилёта ≈|id="touchdown"/);
 const jet=x.nodes.get('jetSchematic'),before=jet.attrs.transform;assert.ok(before);x.setTime(T+1000);
 const timer=[...x.timers.values()].findLast(t=>t.ms===40);assert.ok(timer);timer.f();assert.notEqual(jet.attrs.transform,before);assert.deepEqual(x.actions,[]);
 const stale=raw({...officialRow,officialObservedAt:T-10*60000,officialManual:true,officialStale:true},T-2*60000,{...officialExtra,sourceChecked:T-10*60000,sourceStale:true});
 const y=await h({live:Error('offline'),copy:stale,signed:false});assert.match(y.html(),/id="jetSchematic"/);assert.match(y.html(),/13:50 КЛД.*Схема маршрута/);assert.doesNotMatch(y.html(),/id="jet"|id="trail"|id="touchdown"/);
 const expiredCopy={...stale,checked:T-14*60000};
 const z=await h({live:Error('offline'),copy:expiredCopy,signed:false});assert.match(z.html(),/id="jetSchematic"/);assert.match(z.html(),/13:50 КЛД.*Схема маршрута/);assert.doesNotMatch(z.html(),/id="jet"|id="trail"|id="touchdown"/);assert.deepEqual(z.actions,[]);
});
test('public Pages exact inbound arrival and expired arrival ETA never display a departing plane or invented touchdown',async()=>{
 const a={...officialRow,id:'a20261231-N4281',dir:'a',n:'N4281',city:'Санкт-Петербург',iata:'LED',actual:undefined,plan:T+12*60000};
 const first=await h({live:raw(a,T,officialExtra),flightId:a.id,signed:false});assert.match(first.html(),/id="jetSchematic"/);
 const expired={...a,plan:T-60000};
 const x=await h({live:raw(expired,T,officialExtra),flightId:a.id,signed:false});assert.match(x.html(),/Прилёт уточняется/);assert.doesNotMatch(x.html(),/id="jetStatus"/);assert.doesNotMatch(x.html(),/id="jetSchematic"|id="jet"|id="touchdown"/);
 const landed={...expired,state:'landed',label:'Вылетел',arrivedAt:T-5000};x.setTime(T+30000);x.setLive(raw(landed,T+30000,officialExtra));await x.reload();assert.match(x.html(),/Прибыл в 13:59/);assert.match(x.html(),/id="touchdown"/);assert.doesNotMatch(x.html(),/Вылетел|id="jetSchematic"|id="jet"/);
 const cancelled={...a,state:'cancel',label:'Отменён'};const c=await h({live:raw(cancelled,T,officialExtra),flightId:a.id,signed:false});assert.match(c.html(),/Отменён/);assert.doesNotMatch(c.html(),/id="touchdown"|id="jetSchematic"|id="jet"/);
});

test('public board hides legacy technical phrases, retains different row timestamp, and loops runway without Replay button',async()=>{
 const row={...officialRow,officialObservedAt:T-12*60000,officialStale:true,officialManual:true,remote:{place:'Храброво',at:T-12*60000,report:'Последние сведения аэропорта от 31.12 13:48 КЛД. Актуальный статус не проверен.'}};
 const x=await h({live:raw(row,T,officialExtra),signed:false});assert.match(x.html(),/Табло Храброво<\/b><small>31.12 · 13:48 КЛД/);
 assert.doesNotMatch(x.html(),/Актуальный статус не проверен|Условная анимация маршрута|положение не подтверждено|не GPS|↻ Повтор/);
 const body=js.slice(js.indexOf('  if(!landings.has(id))'),js.indexOf('\n }\n function scene(f)'));
 let pending,seq=0,frames=[],reduced=false;
 const canvas={isConnected:true},document={hidden:false},wish={style:{}};
 vm.runInNewContext(body,{landings:new Map(),id:'test',performance:{now:()=>1000},matchMedia:()=>({matches:reduced}),canvas,document,wet:false,frame:t=>frames.push(t),runwayRaf:0,requestAnimationFrame:f=>{pending=f;return ++seq},$:(id)=>wish,ease:x=>x,Math});
 assert.equal(frames[0],0);pending(6600);assert.equal(frames.at(-1),5.6);pending(7500);assert.ok(frames.at(-1)<.2);
 document.hidden=true;let stop=pending;pending=null;stop(7600);assert.equal(pending,null);
});

test('public exact FV6309 expected arrival and official manual takeoff illustrate safely',async()=>{
 const a={...officialRow,id:'a20261231-FV6309',n:'FV6309',dir:'a',city:'Москва',iata:'SVO',actual:undefined,plan:T+10*60000,expected:T+15*60000,state:'plan',label:'Ожидается · на 13:55',officialObservedAt:T-5*60000,officialManual:true,officialStale:true};
 const meta={...officialExtra,sourceChecked:a.officialObservedAt,sourceStale:true};const x=await h({live:raw(a,T,meta),flightId:a.id,signed:false});assert.match(x.html(),/id="jetSchematic"/);assert.match(x.html(),/Ожидается · на 13:55.*Схема маршрута/);assert.doesNotMatch(x.html(),/id="jetStatus"|id="jet"|id="trail"|id="touchdown"|В полёте|Прибыл в|до прилёта ≈/);
 const unchangedEta={...a,expected:undefined};const same=await h({live:raw(unchangedEta,T,meta),flightId:a.id,signed:false});assert.match(same.html(),/id="jetSchematic"/);assert.match(same.html(),/Ожидается · на 13:55.*Схема маршрута/);assert.doesNotMatch(same.html(),/id="jet"|id="trail"|id="touchdown"|до прилёта ≈/);
 const delayed={...a,state:'delay',label:'Задерживается · на 13:55',expected:T-5*60000};const d=await h({live:raw(delayed,T,meta),flightId:a.id,signed:false});assert.match(d.html(),/id="jetSchematic"/);assert.match(d.html(),/Задерживается · на 13:55.*Схема маршрута/);assert.doesNotMatch(d.html(),/id="jet"|id="trail"|id="touchdown"|В полёте|Прибыл в/);
 const jet=x.nodes.get('jetSchematic'),before=jet.attrs.transform;assert.ok(before);x.setTime(T+1000);const timer=[...x.timers.values()].findLast(t=>t.ms===40);assert.ok(timer);timer.f();assert.notEqual(jet.attrs.transform,before);
 const reduced=await h({live:raw(a,T,meta),flightId:a.id,signed:false,reduced:true});assert.equal(reduced.nodes.get('jetSchematic').attrs.opacity,'1');assert.ok(![...reduced.timers.values()].some(t=>t.ms===40));
 for(const inactive of [{...a,state:'cancel',label:'Отменён'},{...a,expected:T+24*3600000},{...a,label:'По расписанию'},{...a,officialObservedAt:T-3*3600000}]){
  const y=await h({live:raw(inactive,T,meta),flightId:a.id,signed:false});assert.doesNotMatch(y.html(),/id="jetSchematic"|id="jetStatus"|id="jet"|id="touchdown"/);
 }
 const f={...officialRow,officialManual:true,officialStale:true,officialObservedAt:T-1000,actual:T-2*60000};
 const up=await h({live:raw(f,T,{...officialExtra,sourceStale:true}),signed:false});assert.match(up.html(),/id="touchdown" data-mode="up"/);assert.match(up.html(),/id="jetSchematic"/);assert.doesNotMatch(up.html(),/id="jet"|id="trail"|data-mode="down"/);
 const past=await h({live:raw({...f,actual:T-10*60000},T,{...officialExtra,sourceStale:true}),signed:false});assert.match(past.html(),/id="jetSchematic"/);assert.doesNotMatch(past.html(),/id="touchdown"/);
});

test('public default arrivals keep recently confirmed movements visible without inventing timestamps, all flights keeps archive',async()=>{
 const m=60000,baseRow={...base,dir:'a',city:'Москва',iata:'SVO',source:'Храброво',officialObservedAt:T-10*m,officialManual:true,officialStale:true};
 const rows=[
  {...baseRow,id:'a20261231-FV6309',n:'FV6309',plan:T-62*m,state:'landed',label:'Прибыл',arrivedAt:T-55*m},
  {...baseRow,id:'a20261231-DP6835',n:'DP6835',plan:T-47*m,state:'delay',label:'Задерживается',expected:T+33*m},
  {...baseRow,id:'a20261231-SU1000',n:'SU1000',plan:T-32*m,state:'landed',label:'Прибыл',arrivedAt:T-50*m},
  {...baseRow,id:'a20261231-FV6323',n:'FV6323',plan:T-2*m,state:'landed',label:'Прибыл',arrivedAt:T-20*m},
  {...baseRow,id:'a20261231-U6371',n:'U6371',plan:T+13*m,state:'plan',label:'Ожидается',expected:T-2*m},
  {...baseRow,id:'a20261231-OLD1',n:'OLD1',plan:T-2*3600000,state:'landed',label:'Прибыл',arrivedAt:T-61*m},
  {...baseRow,id:'a20261231-NOACT1',n:'NOACT1',plan:T-15*m,state:'landed',label:'Прибыл'},
  {...baseRow,id:'a20261231-CAN1',n:'CAN1',plan:T+15*m,state:'cancel',label:'Отменён'},
 ];
 const d={checked:T,rows,policy:'kgd-only',sourceChecked:T-10*m,sourceStale:true};const x=await h({live:d,signed:false,flightId:''});x.nodes.get('a').click();
 assert.equal(x.nodes.get('title').textContent,'Недавние и ближайшие рейсы');
 const visible=[...x.html().matchAll(/<article id="([^"]+)"/g)].map(a=>a[1]);
 assert.deepEqual(visible.slice(0,3),['a20261231-FV6323','a20261231-SU1000','a20261231-FV6309']);assert.equal(new Set(visible).size,visible.length);
 assert.ok(visible.includes('a20261231-DP6835')&&visible.includes('a20261231-U6371'));
 for(const old of ['a20261231-OLD1','a20261231-NOACT1','a20261231-CAN1'])assert.ok(!visible.includes(old));
 assert.match(x.html(),/Прибыл в 13:40/);assert.equal(x.nodes.get('toggle').textContent,'Все рейсы');x.nodes.get('toggle').click();
 const archive=[...x.html().matchAll(/<article id="([^"]+)"/g)].map(a=>a[1]);assert.equal(x.nodes.get('title').textContent,'Все рейсы');assert.deepEqual(archive,rows.map(r=>r.id));
});

test('verified recent official observation stays dated in live public board during upstream backoff; reserve, old and unverified stay bad',async()=>{
 const data=(age,provenance={})=>raw({...base,source:'Храброво',officialObservedAt:T-age,officialStale:true,officialManual:true,...provenance},T,{policy:'kgd-only',sourceChecked:T-age,sourceStale:true,sourceNextCheck:T+23*60000});
 for(const provenance of [{officialEditorialVerified:true},{officialManual:false}]){
  const d=data(7*60000,provenance);const h1=await h({live:d,signed:false});
  assert.equal(h1.nodes.get('stamp').textContent,'Табло Храброво на 13:53 КЛД');assert.equal(h1.nodes.get('stamp').className,'');
  const reserve=await h({live:Error('offline'),copy:d,signed:false});
  assert.match(reserve.nodes.get('stamp').textContent,/13:53 КЛД · обновление недоступно/);assert.equal(reserve.nodes.get('stamp').className,'bad');
 }
 for(const [age,provenance] of [[30*60000,{officialEditorialVerified:true}],[30*60000+1000,{officialEditorialVerified:true}],[7*60000,{}],[7*60000,{officialEditorialVerified:true,officialObservedAt:T-8*60000}],[7*60000,{officialEditorialVerified:true,source:'Иной источник'}],[7*60000,{officialManual:undefined}]]){
  const x=await h({live:data(age,provenance),signed:false});const good=age===30*60000;
  assert.equal(x.nodes.get('stamp').className,good?'':'bad');assert.equal(x.nodes.get('stamp').textContent.includes('обновление недоступно'),!good);
 }
});

test('midnight closest departures exclude old official departure archive, preserving actual history and recent routes',async()=>{
 const at=Date.parse('2027-01-02T00:06:00+02:00'),m=60000,p={...base,source:'Храброво',officialObservedAt:at-12*m,officialManual:true,officialEditorialVerified:true,officialStale:true};
 const rows=[
  {...p,id:'d20270101-SU1009',n:'SU1009',plan:at-16*3600000,state:'air',label:'Вылетел',actual:at-16*3600000},
  {...p,id:'d20270101-NOACT',n:'NOACT',plan:at-10*3600000,state:'air',label:'Вылетел'},
  {...p,id:'d20270101-DP6832',n:'DP6832',plan:at-8*3600000,state:'air',label:'Вылетел',actual:at-7*3600000},
  {...p,id:'d20270101-5N540',n:'5N540',plan:at-86*m,state:'air',label:'Вылетел',actual:at-85*m},
  {...p,id:'d20270101-FV6314',n:'FV6314',plan:at-45*m,state:'air',label:'Вылетел',actual:at-40*m},
  {...p,id:'d20270102-SU1009',n:'SU1009',plan:at+364*m,state:'plan',label:'По расписанию'}
 ];
 const data=raw(rows[0],at,{rows,policy:'kgd-only',sourceChecked:at-12*m,sourceStale:true});
 const x=await h({at,live:data,signed:false,flightId:''}),ids=[...x.html().matchAll(/<article id="([^"]+)"/g)].map(a=>a[1]);
 assert.equal(ids[0],'d20270101-FV6314');
 for(const k of ['d20270101-5N540','d20270102-SU1009'])assert.ok(ids.includes(k),k);
 for(const k of ['d20270101-SU1009','d20270101-NOACT','d20270101-DP6832'])assert.ok(!ids.includes(k),k);
 x.nodes.get('toggle').click();assert.match(x.html(),/d20270101-SU1009/);assert.match(x.html(),/Вылетел из Храброво/);
 const deep=await h({at,live:data,signed:false,flightId:'d20270101-SU1009'});assert.match(deep.html(),/d20270101-SU1009/);assert.doesNotMatch(deep.html(),/id="jetSchematic"|id="touchdown"/);
});

test('actual reader selects newer verified official source, not serving time, despite manual refresh',async()=>{
 const proof=(stamp,checked=T,state='landed',verified=true)=>raw({...base,state,label:state==='landed'?'Прибыл':'Ожидается',source:'Храброво',officialObservedAt:stamp,officialManual:true,officialEditorialVerified:verified},checked,{policy:'kgd-only',sourceChecked:stamp,sourceStale:true});
 const old=proof(T-10*60000,T,'plan'),fresh=proof(T-60000,T-30000);
 const x=await h({live:old,copy:fresh,signed:false});
 assert.match(x.nodes.get('stamp').textContent,/13:59 КЛД/);assert.match(x.html(),/Прибыл/);
 x.setTime(T+10000);x.setLive(proof(T-10*60000,T+10000,'plan'));await x.reload();
 assert.match(x.nodes.get('stamp').textContent,/13:59 КЛД/);assert.match(x.html(),/Прибыл/);
 x.setTime(T+20000);x.setLive(proof(T+10000,T+20000));x.setCopy(proof(T+15000,T+20000,'plan',false));await x.reload();
 assert.equal(x.nodes.get('stamp').textContent,'Табло Храброво на 14:00 КЛД');assert.match(x.html(),/Прибыл/);
 const y=await h({live:proof(T-60000,T),copy:proof(T-10*60000,T,'plan'),signed:false});assert.equal(y.nodes.get('stamp').textContent,'Табло Храброво на 13:59 КЛД');
 assert.equal(y.reqs.length,2);
});

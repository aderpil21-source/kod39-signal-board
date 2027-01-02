
/** Public only. Explicit nested allowlists, never copy an upstream object wholesale. */
export function sanitizeBoard(input, now = Date.now()) {
 const MAX=12*60_000, text=(v,n=180)=>typeof v==='string'?v.slice(0,n):'';
 // Board contains current/near-future flights; reject invalid JS dates and wildly out-of-window values.
 const DATE_MAX=8.64e15-7200000,HORIZON=72*3600000;
 const time=v=>Number.isFinite(v)&&v>0&&v<=DATE_MAX&&Number.isFinite(input?.checked)&&Math.abs(v-input.checked)<=HORIZON?v:undefined;
 const num=v=>Number.isFinite(v)?v:undefined;
 const fields=(o,keys,conv)=>Object.fromEntries(keys.map(k=>[k,conv(o?.[k])]).filter(([,v])=>v!==undefined&&v!==''));
 if(!input||!Array.isArray(input.rows)||!Number.isFinite(input.checked)||input.checked<=0||input.checked>DATE_MAX||input.checked>now+120_000||now-input.checked>MAX)throw Error('expired board');
 const rows=input.rows.slice(0,600).filter(f=>f&&/^[ad]\d{8}-[A-Z0-9]{3,8}$/.test(f.id)&&['a','d'].includes(f.dir)&&time(f.plan)!==undefined&&typeof f.n==='string'&&typeof f.label==='string'&&typeof f.city==='string').map(f=>{
  const row={...fields(f,['id','dir','n','city','airport','country','company','aircraft','operator','gate','desk','iata','portCode','state','label'],text),...fields(f,['plan','expected','actual','arrivedAt','officialObservedAt'],time),...(input.policy==='kgd-only'?{officialStale:f.officialStale===true,officialManual:typeof f.officialManual==='boolean'?f.officialManual:undefined,officialEditorialVerified:f.officialEditorialVerified===true,source:text(f.source)}:{}),international:f.international===true,aliases:(Array.isArray(f.aliases)?f.aliases:[]).slice(0,20).map(v=>text(v,18))};
  if(f.remote&&typeof f.remote.report==='string'&&time(f.remote.at)!==undefined)row.remote={...fields(f.remote,['place','report'],text),...fields(f.remote,['schedule','actual','at'],time)};
  if(f.leg)row.leg=fields(f.leg,['start','end','at'],time);
  if(f.track&&time(f.track.at)!==undefined)row.track=fields(f.track,['at','progress','km'],num);
  return row;
 });
 if(!rows.length)throw Error('empty board');
 const entries=o=>Object.entries(o&&typeof o==='object'?o:{}).slice(0,500);
 const ports=Object.fromEntries(entries(input.ports).filter(([k,v])=>/^[A-Z]{3,4}$/.test(k)&&Array.isArray(v)&&typeof v[0]==='string').map(([k,v])=>[k,[text(v[0],100),num(v[1])??null,num(v[2])??null,text(v[3],100),text(v[4],12)]]));
 const regions=Object.fromEntries(entries(input.regions).filter(([k,v])=>/^[\w.-]{1,80}$/.test(k)&&Array.isArray(v)&&typeof v[1]==='string'&&/^[\d\s.,+\-eEMmLlHhVvCcSsQqTtAaZz]+$/.test(v[1])).map(([k,v])=>[k,[text(v[0],160),text(v[1],40000)]]));
 const weather=Object.fromEntries(entries(input.weather).filter(([k,v])=>/^[A-Z]{4}$/.test(k)&&Number.isFinite(v?.temp)&&time(v?.at)!==undefined).map(([k,v])=>[k,{temp:v.temp,at:v.at,description:text(v.description,100)}]));
 return {checked:input.checked,...(input.policy==='kgd-only'?{sourceChecked:time(input.sourceChecked)||0,sourceStale:input.sourceStale===true,sourceNextCheck:time(input.sourceNextCheck),policy:'kgd-only'}:{}),rows,ports,regions,weather};
}
/** Current local-day timetable only if the reserve snapshot lost freshness. Never preserve dynamic status. */
export function scheduleOnlyBoard(input,stamp=Date.now()){
 if(!input||!Number.isFinite(input.checked)||input.checked>stamp+120000||stamp-input.checked>26*3600000)throw Error('expired timetable');
 const safe=sanitizeBoard(input,input.checked),day=t=>new Date(t+7200000).toISOString().slice(0,10);
 const officialTerminal=f=>safe.policy==='kgd-only'&&f.source==='Храброво'&&Number.isFinite(f.officialObservedAt)&&f.officialObservedAt<=stamp&&
  (f.state==='landed'||f.state==='cancel'||f.state==='change'||f.dir==='d'&&f.state==='air');
 const rows=safe.rows.filter(f=>day(f.plan)===day(stamp)).map(f=>officialTerminal(f)?{...f,officialStale:true,track:undefined,leg:undefined}:{
  id:f.id,dir:f.dir,n:f.n,plan:f.plan,city:f.city,airport:f.airport,country:f.country,company:f.company,iata:f.iata,portCode:f.portCode,international:f.international,aliases:f.aliases,state:'plan',label:'Только расписание'
 });
 if(!rows.length)throw Error('no current-day timetable');
 return {...safe,...(safe.policy==='kgd-only'?{sourceChecked:rows.some(officialTerminal)?safe.sourceChecked:0,sourceStale:true}:{}),rows,weather:{}};
}
export function boardExpired(data,mode,now=Date.now()){
 if(!data)return true;
 if(mode==='schedule'){
  const day=t=>new Date(t+7200000).toISOString().slice(0,10);
  return now-data.checked>26*3600000||!data.rows.some(f=>day(f.plan)===day(now));
 }
 return data.checked>now+1000||now-data.checked>=(mode==='snapshot'?720000:90000);
}
function officialEvidenceStamp(data,mode,now=Date.now()){
 if(mode==='schedule'||data?.policy!=='kgd-only'||boardExpired(data,mode,now))return 0;
 const source=data.sourceChecked;
 return Number.isFinite(source)&&source>0&&source<=now&&now-source<=1800000&&data.rows.some(f=>f.source==='Храброво'&&f.officialObservedAt===source&&(f.officialManual===false||f.officialManual===true&&f.officialEditorialVerified===true))?source:0;
}
/** No cookies, no authorization, explicit timeout and independent fallback. */
export function reserveBoard(raw,stamp=Date.now()){
 if(Number.isFinite(raw?.checked)&&raw.checked>stamp+1000)return {next:scheduleOnlyBoard(raw,stamp),mode:'schedule'};
 try{return {next:sanitizeBoard(raw,stamp),mode:'snapshot'}}catch{}
 return {next:scheduleOnlyBoard(raw,stamp),mode:'schedule'};
}
export async function chooseBoard(fetcher,live,snapshot,stamp=Date.now(),signal,onReserve) {
 const started=Date.now(),current=()=>stamp+Math.max(0,Date.now()-started);
 const read=async(url,ms)=>{
  const c=new AbortController();let timer,abort;
  const deadline=new Promise((_,reject)=>{
   abort=()=>{c.abort();reject(Error('board request cancelled'))};
   timer=setTimeout(abort,ms);
   if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  });
  try{return await Promise.race([deadline,(async()=>{const r=await fetcher(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal});if(!r.ok)throw Error('unavailable');return r.json()})()]);}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 };
 let liveDone=false;
 const reserve=read(snapshot,5000).then(raw=>reserveBoard(raw,current())).catch(()=>null);
 reserve.then(result=>{if(result&&!liveDone&&onReserve)try{onReserve(result)}catch{}});
 const direct=live?await read(live,8500).then(raw=>{
  const at=current(),next=sanitizeBoard(raw,at),age=at-next.checked;return age>=-1000&&age<90000?{next,mode:'live'}:null;
 }).catch(()=>null):null;
 liveDone=true;
 if(direct&&direct.next.policy!=='kgd-only')return direct;
 if(direct&&onReserve)try{onReserve(direct)}catch{}
 const fallback=await reserve;
 if(fallback){try{
  const at=current(),candidate=reserveBoard(fallback.next,at);
  if(!direct||officialEvidenceStamp(candidate.next,candidate.mode,at)>officialEvidenceStamp(direct.next,direct.mode,at))return candidate;
 }catch{}}
 if(direct&&!boardExpired(direct.next,direct.mode,current()))return direct;
 throw Error('board unavailable');
}

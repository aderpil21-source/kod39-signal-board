const origin='https://signal.kod39media.ru';
const list=[
 ['airport','https://kgdavia.ru/passengers/information/timetable/'],
 ['svo','https://svo.su/timetable/?direction=arrival&date=today&search='+encodeURIComponent('Калининград')+'&perPage=200'],
 ['yandex','https://rasp.yandex.ru/station/9631119/'],
 ['tutu','https://avia.tutu.ru/airport/7c8997/timetable/'],
 ['aerostatus','https://aero-status.ru/airport/kaliningrad/'],
 ['avionio','https://www.avionio.com/ru/airport/KGD/arrivals'],
 ['adsb','https://api.adsb.lol/v2/callsign/SBI1009'],
 ['current reserve',origin+'/flights/snapshot.json']
];
await Promise.all(list.map(async([tag,url])=>{
 try{let start=Date.now();let r=await fetch(url,{headers:{Origin:origin,Accept:'application/json,text/html'},signal:AbortSignal.timeout(15000),redirect:'follow'});let body=await r.text(),cors=r.headers.get('access-control-allow-origin');let parsed;try{parsed=JSON.parse(body)}catch{};console.log(JSON.stringify({tag,status:r.status,cors,ms:Date.now()-start,type:r.headers.get('content-type'),bytes:body.length,...(tag==='current reserve'?{checked:parsed?.checked,rows:parsed?.rows?.length}:{} )}));}catch(e){console.log(JSON.stringify({tag,failed:true,kind:e.name}));}
}));

function objectAt(s,marker){const i=s.indexOf(marker);if(i<0)return null;const start=s.indexOf('{',i+marker.length);if(start<0)return null;let level=0,quote=false;for(let j=start;j<s.length&&j-start<2_000_000;j++){const c=s[j];if(quote&&c==='\\'){j++;continue}if(c==='"')quote=!quote;if(!quote){if(c==='{')level++;if(c==='}'&&!--level)return JSON.parse(s.slice(start,j+1))}}return null}
for(const dir of ['departure','arrival']){
 try{
 const h=await (await fetch('https://avia.tutu.ru/airport/7c8997/timetable/'+dir+'/',{signal:AbortSignal.timeout(15000)})).text();
 const a=objectAt(h,'"flights":')?.today||[];
 const found=a.filter(f=>String(f.number).includes('1212')||String(f.number).includes('372')||String(f.number).includes('168')).slice(0,8);
 console.log('TUTU_KEYS',dir,Object.keys(a[0]||{}).join(','));
 for(const f of found)console.log('TUTU_AIRPORT',JSON.stringify({number:f.number,airportKeys:Object.fromEntries(Object.entries(f).filter(([k])=>/airport|station|city/i.test(k)))}));
 }catch(e){console.log('TUTU_FAIL',e.name)}
}
for(const dir of ['departures','arrivals']){
 try{
 const h=await (await fetch('https://www.avionio.com/ru/airport/KGD/'+dir,{signal:AbortSignal.timeout(15000)})).text();
 const rows=[...h.matchAll(/<tr class="tt-row[^"]*">([\s\S]*?)<\/tr>/g)].map(m=>[...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(v=>v[1].replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()));
 console.log('AVIONIO_COUNTS',dir,rows.length);
 for(const x of rows.filter(x=>x.some(v=>/DME|Domodedovo|Домодедово|1212|U6 372/.test(v))).slice(0,14))console.log('AVIONIO_AIRPORT',JSON.stringify(x));
 }catch(e){console.log('AVIONIO_FAIL',e.name)}
}

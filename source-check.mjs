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

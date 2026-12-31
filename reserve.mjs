import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const escJson=v=>JSON.stringify(v).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
/** Accept only the already-sanitized public board. Strict projection of the few required timetable fields. */
export function renderReserve(template,snap){
 const DATE_MAX=8.64e15-7200000,HORIZON=72*3600000;
 if(!Number.isFinite(snap?.checked)||snap.checked<=0||snap.checked>DATE_MAX||!Array.isArray(snap?.rows))throw Error('Missing public snapshot');
 const clean={checked:snap.checked,...(snap.policy==='kgd-only'?{policy:'kgd-only',sourceChecked:Number.isFinite(snap.sourceChecked)&&snap.sourceChecked>0&&snap.sourceChecked<=snap.checked+120000?snap.sourceChecked:0,sourceStale:true}:{}),rows:snap.rows.slice(0,600).filter(f=>f&&['a','d'].includes(f.dir)&&Number.isFinite(f.plan)&&f.plan>0&&f.plan<=DATE_MAX&&Math.abs(f.plan-snap.checked)<=HORIZON).map(f=>({dir:f.dir,plan:f.plan,n:String(f.n||'').slice(0,24),city:String(f.city||'').slice(0,100),label:String(f.label||'').slice(0,100)}))};
 const script=template.match(/<script>\n([\s\S]*?)<\/script>/)?.[1];if(!script)throw Error('Missing reserve script');
 // CSP hashes must include the initial newline as it appears in the HTML text node.
 const actual='\n'+script;new Script(actual);
 const hash=createHash('sha256').update(actual).digest('base64');
 const stamp=new Date((clean.sourceChecked||clean.checked)+7200000).toISOString();
 let result=template;for(const [token,value] of [['RESERVE_SCRIPT_HASH',hash],['RESERVE_STAMP',clean.policy==='kgd-only'&&!clean.sourceChecked?'официальное табло недоступно':`${stamp.slice(8,10)}.${stamp.slice(5,7)}.${stamp.slice(0,4)}, ${stamp.slice(11,16)}`],['RESERVE_DATA',escJson(clean)]]){if(result.split(token).length!==2)throw Error('Expected exactly one '+token);result=result.replace(token,()=>value)}
 return result;
}
export async function publishReserve(snap){const template=await readFile('reserve/index.html','utf8');await mkdir('dist/reserve',{recursive:true});await writeFile('dist/reserve/index.html',renderReserve(template,snap))}

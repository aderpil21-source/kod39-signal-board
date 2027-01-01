// Publish reviewed, immutable, silent runway MP4s. The approved visual source is the
// mini-app renderer; the manifest is a fixed allowlist, not a path supplied by a reader.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const carriers=['FV','SU','DP','U6','N4','S7','B2','5N'];
const events=['landing','takeoff'],lights=['day','night'],weathers=['partly','overcast'];
const keys=carriers.flatMap(carrier=>events.flatMap(event=>lights.flatMap(light=>weathers.map(weather=>carrier+'-'+event+'-'+light+'-'+weather))));
const source='b73fc63603b3e3f82632cb576c1921f9fb0b2d6d';
export function validateNoticeManifest(m){
 assert.equal(m?.schema,1);assert.equal(m.rendererBlob,source);assert.equal(m.airport,'KGD');assert.equal(m.scene,'illustration');
 assert.deepEqual(Object.keys(m.assets||{}).sort(),[...keys].sort(),'Unexpected premium notice keys');
 let size=0;
 for(const key of keys){
  const a=m.assets[key],[carrier,event,light,weather]=key.split('-');
  assert.equal(a.carrier,carrier);assert.equal(a.event,event);assert.equal(a.light,light);assert.equal(a.weather,weather);
  assert.equal(a.file,key+'.mp4');assert.equal(a.sourceProfile,'generic');
  if(weather==='overcast')assert.equal(a.weatherLabel,'облачно','Overcast must be the exact observed cloud category');
  assert.equal(a.duration,6.4);assert.equal(a.width,720);assert.equal(a.height,360);assert.equal(a.fps,25);assert.equal(a.audio,false);
  assert.ok(Number.isInteger(a.bytes)&&a.bytes>=10000&&a.bytes<=1200000,'Invalid premium notice size');
  assert.match(a.sha256,/^[a-f0-9]{64}$/);assert.match(a.gitBlob,/^[a-f0-9]{40}$/);size+=a.bytes;
 }
 assert.ok(size<=40000000,'Premium notice bundle exceeds budget');
 return keys;
}
export function validateNoticeAsset(a,bytes){
 assert.equal(bytes.length,a.bytes,'Premium notice size mismatch');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256,'Premium notice hash mismatch');
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),a.gitBlob,'Premium notice git hash mismatch');
 const boxes=[];let offset=0;
 while(offset+8<=bytes.length){
  const len=bytes.readUInt32BE(offset),name=bytes.toString('ascii',offset+4,offset+8);
  assert.ok(len>=8&&offset+len<=bytes.length,'Malformed MP4 box');
  boxes.push(name);offset+=len;
 }
 assert.equal(offset,bytes.length,'Trailing malformed MP4 bytes');
 assert.equal(boxes[0],'ftyp');assert.ok(boxes.indexOf('moov')>0&&boxes.indexOf('moov')<boxes.indexOf('mdat'),'MP4 must be faststart');
}
export async function publishNoticeV2(input='flights/notice-v2',output='dist/flights/notice-v2'){
 const manifestBytes=await readFile(join(input,'manifest.json'));assert.ok(manifestBytes.length<=100000,'Manifest too large');
 const manifest=JSON.parse(manifestBytes),names=validateNoticeManifest(manifest),assets=[];
 for(const key of names){
  const a=manifest.assets[key],bytes=await readFile(join(input,a.file));validateNoticeAsset(a,bytes);assets.push([a.file,bytes]);
 }
 // No output until all assets have been validated.
 await mkdir(output,{recursive:true});
 for(const [name,bytes] of assets)await writeFile(join(output,name),bytes);
 await writeFile(join(output,'manifest.json'),manifestBytes);
 console.log('PREMIUM_FLIGHT_NOTICE_ANIMATIONS_COPIED',assets.length);
 return assets.length;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateNoticeManifest,validateNoticeAsset,publishNoticeV2} from './notice-v2.mjs';
const src='flights/notice-v2';
const manifest=JSON.parse(await readFile(join(src,'manifest.json'),'utf8'));
const k='FV-landing-day-partly',a=manifest.assets[k],bytes=await readFile(join(src,a.file));
test('exact manifest and every reviewed premium MP4 are published byte-for-byte',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'signal-notice-v2-'));
 try{
  assert.equal(validateNoticeManifest(manifest).length,64);assert.equal(await publishNoticeV2(src,dir),64);
  assert.equal((await readdir(dir)).length,65);
  for(const entry of Object.values(manifest.assets))assert.deepEqual(await readFile(join(dir,entry.file)),await readFile(join(src,entry.file)));
  assert.equal(a.userApprovedPreview,true);assert.equal(a.gitBlob,'fb984f5f020f33347f2393bcf55348a5ce27e6a7');
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('reject missing, extra, mislabeled and traversal assets',()=>{
 for(const patch of [m=>delete m.assets[k],m=>m.assets.surprise={},m=>m.assets[k].file='../x.mp4',m=>m.assets[k].carrier='SU',m=>m.assets[k].audio=true,m=>m.assets[k].bytes=9999999,m=>delete m.assets['N4-landing-day-overcast'],m=>m.assets['N4-landing-day-overcast'].weatherLabel='пасмурно']){
  const m=structuredClone(manifest);patch(m);assert.throws(()=>validateNoticeManifest(m));
 }
});
test('reject partial or tampered bytes, even valid length',()=>{
 validateNoticeAsset(a,bytes);
 assert.throws(()=>validateNoticeAsset(a,bytes.subarray(0,-1)));
 const corrupted=Buffer.from(bytes);corrupted[corrupted.length-1]^=1;
 assert.throws(()=>validateNoticeAsset(a,corrupted));
});

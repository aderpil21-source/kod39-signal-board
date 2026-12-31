import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const base='https://signal.kod39media.ru/';
test('indexable public pages have matching descriptions, canonical and open graph URLs',async()=>{
 for(const [path,url] of [['index.html',base],['flights/index.html',base+'flights/']]){
  const html=await read(path);
  assert.match(html,/<html lang="ru">/);assert.match(html,/<meta name="description" content="[^\"]{40,300}">/);assert.match(html,/<h1[> ]/);
  assert(html.includes('<link rel="canonical" href="'+url+'">'));
  assert(html.includes('<meta property="og:url" content="'+url+'">'));
  assert.match(html,/<meta name="robots" content="index,follow/);
 }
});
test('root access works with no JavaScript and exposes verified service links',async()=>{
 const html=await read('index.html');assert.doesNotMatch(html,/<script[ >]/i);
 for(const href of ['flights/','reserve/','https://kgdavia.ru/','https://t.me/kod39_signal_bot','https://vk.me/kod39media'])assert(html.includes('href="'+href+'"'),href);
});
test('sitemap only lists canonical public content and is packaged',async()=>{
 const sitemap=await read('sitemap.xml'),robots=await read('robots.txt'),publish=await read('publish.mjs'),reserve=await read('reserve/index.html');
 assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]),[base,base+'flights/']);
 assert(robots.includes('Sitemap: '+base+'sitemap.xml'));
 assert(reserve.includes('name="robots" content="noindex,follow"'));
 assert(publish.includes("['robots.txt','sitemap.xml']"));
});

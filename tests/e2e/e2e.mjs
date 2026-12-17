// e2e.mjs — P2-7 Playwright smoke, run against the real shipped page (no stubs, no DOM fakes):
//   1. page loads, canvas paints non-black pixels
//   2. a run starts (Space-equivalent class pick) and the sim is live
//   3. zero console errors / page errors for 10s of play (no crash-overlay state)
//   4. PWA: manifest + icons serve; service worker activates; the page still loads OFFLINE
// Static server is built in (node:http) so the whole repo — game, assets, sw.js — serves like
// the real host. Browser resolution: $TELTNAUG_E2E_CHROME, else Playwright's own chromium,
// else any cached ms-playwright build, else a system chrome/chromium binary.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.css':'text/css','.ico':'image/x-icon','.svg':'image/svg+xml'};

const results=[];
const ok=(name,cond,detail)=>{results.push((cond?'PASS':'FAIL')+' '+name+(detail?' — detail: '+detail:''));console.log(results[results.length-1]);};

function serve(){
  return new Promise(res=>{
    const srv=http.createServer((req,req2)=>{
      const u=new URL(req.url,'http://x');
      let p=path.normalize(path.join(ROOT,decodeURIComponent(u.pathname)));
      if(!p.startsWith(ROOT))p=path.join(ROOT,'teltnaug.html');
      try{
        if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');
        const body=fs.readFileSync(p);
        req2.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});
        req2.end(body);
      }catch(e){req2.writeHead(404);req2.end('not found');}
    });
    srv.listen(0,'127.0.0.1',()=>res(srv));
  });
}

async function findBrowser(){
  if(process.env.TELTNAUG_E2E_CHROME)return{executablePath:process.env.TELTNAUG_E2E_CHROME,label:'env TELTNAUG_E2E_CHROME'};
  // Playwright's own registry first (CI installs it via `npx playwright install chromium`).
  // Note: launch() resolves/throws at CALL time, so prove it with a real probe launch.
  try{const b=await chromium.launch({headless:true});await b.close();return{launch:chromium.launch.bind(chromium),label:'playwright-bundled'};}catch(e){}
  const cache=path.join(process.env.HOME||'~','.cache','ms-playwright');
  if(fs.existsSync(cache)){
    const builds=fs.readdirSync(cache).filter(d=>/^chromium-\d+$/.test(d)).sort().reverse();
    for(const b of builds){
      for(const rel of ['chrome-linux/chrome','chrome-linux64/chrome']){
        const p=path.join(cache,b,rel);
        if(fs.existsSync(p))return{executablePath:p,label:'cached '+b};
      }
    }
  }
  for(const p of ['/snap/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome-stable','/usr/bin/chromium']){
    if(fs.existsSync(p))return{executablePath:p,label:'system '+p};
  }
  throw new Error('no Chromium found — set TELTNAUG_E2E_CHROME or run: npx playwright install chromium');
}

const srv=await serve();
const BASE=`http://127.0.0.1:${srv.address().port}`;
let browser;
try{
  const found=await findBrowser();
  browser=await (found.executablePath?chromium.launch({executablePath:found.executablePath,headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']}):found.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']}));
  console.log('browser:',found.label||found.executablePath);
  const ctx=await browser.newContext();
  const page=await ctx.newPage();
  const errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});
  page.on('pageerror',e=>errors.push('pageerror: '+String(e&&e.message||e)));

  // ---- 1. load + paint ----
  await page.goto(BASE+'/teltnaug.html',{waitUntil:'load'});
  await page.waitForTimeout(800); // let boot + first frames run
  const painted=await page.evaluate(()=>{
    const c=document.getElementById('c');
    if(!c)return{err:'no canvas'};
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let n=0;for(let i=0;i<d.length;i+=4)if(d[i]||d[i+1]||d[i+2])n++;
    return{n,total:d.length/4};
  });
  ok('page loads and canvas paints',!painted.err&&painted.n>1000,JSON.stringify(painted).slice(0,120));
  const title=await page.title();
  ok('title is TELTNAUG',/TELTNAUG/i.test(title),title);

  // ---- 2. a run starts (experienced-player profile: skip the one-time tutorial) ----
  await page.evaluate(()=>localStorage.setItem('teltnaug_opts_v1',JSON.stringify({tutorialSeen:true})));
  await page.reload({waitUntil:'load'});
  await page.waitForTimeout(500);
  await page.keyboard.press('1'); // WARRIOR on the title
  await page.waitForTimeout(400);
  const st=await page.evaluate(()=>globalThis.__dbg().state);
  ok('class pick starts a run',st==='play'||st==='trans','state='+st);

  // ---- 3. 10s of play, zero errors, sim alive ----
  await page.waitForTimeout(10000);
  const st2=await page.evaluate(()=>globalThis.__dbg().state);
  ok('no crash state after 10s',st2!=='crash','state='+st2);
  ok('zero console/page errors for 10s',errors.length===0,errors.slice(0,3).join(' | '));

  // ---- 4. PWA: manifest, icons, service worker, OFFLINE reload ----
  const man=await page.evaluate(async()=>{
    const r=await fetch('manifest.webmanifest');
    if(!r.ok)return{err:'manifest '+r.status};
    const m=await r.json();
    const icons=[];
    for(const i of m.icons||[])icons.push((await fetch(i.src)).status);
    return{name:m.name,start:m.start_url,icons};
  });
  ok('PWA manifest serves',!man.err&&man.name==='TELTNAUG'&&man.icons.every(s=>s===200),JSON.stringify(man).slice(0,160));

  const swReady=await page.evaluate(async()=>{
    for(let i=0;i<50;i++){ // register() is async; wait for an active worker
      const r=await navigator.serviceWorker.getRegistration();
      if(r&&r.active&&!(r.installing||r.waiting))return{active:true};
      await new Promise(res=>setTimeout(res,100));
    }
    return{active:false};
  });
  ok('service worker activates',swReady.active,JSON.stringify(swReady));
  // give the precache a moment, then prove the shell is cached
  await page.waitForTimeout(500);
  const cached=await page.evaluate(async()=>{
    const keys=await caches.keys();
    for(const k of keys){const c=await caches.open(k);const reqs=await c.keys();if(reqs.some(r=>r.url.includes('teltnaug.html')))return{k,n:reqs.length};}
    return{k:null};
  });
  ok('shell precached',!!cached.k,JSON.stringify(cached));

  await ctx.setOffline(true);
  await page.reload({waitUntil:'load'}).catch(e=>errors.push('offline reload: '+e.message));
  await page.waitForTimeout(800);
  const off=await page.evaluate(()=>{
    const c=document.getElementById('c');
    if(!c)return{err:'no canvas'};
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let n=0;for(let i=0;i<d.length;i+=4)if(d[i]||d[i+1]||d[i+2])n++;
    return{n,state:globalThis.__dbg?globalThis.__dbg().state:'?'};
  });
  ok('OFFLINE reload still loads and paints',!off.err&&off.n>1000&&off.state==='title',JSON.stringify(off).slice(0,120));

  // ---- 5. SF-3: OFFLINE reload of the DIRECTORY url — the canonical live entry (/teltnaug/) ----
  // Before SF-3 the SW ignored navigations, so this failed with ERR_INTERNET_DISCONNECTED on the
  // real host; the fetch handler now answers navigations network-first, falling back to the
  // precached ./index.html offline. The static server mirrors the live host: '/' -> index.html.
  await page.goto(BASE+'/',{waitUntil:'load'}).catch(e=>errors.push('offline directory nav: '+e.message));
  await page.waitForTimeout(800);
  const offDir=await page.evaluate(()=>{
    const c=document.getElementById('c');
    if(!c)return{err:'no canvas'};
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let n=0;for(let i=0;i<d.length;i+=4)if(d[i]||d[i+1]||d[i+2])n++;
    return{n,state:globalThis.__dbg?globalThis.__dbg().state:'?'};
  });
  ok('OFFLINE directory URL (/) loads and paints (SW navigation fallback)',!offDir.err&&offDir.n>1000&&offDir.state==='title',JSON.stringify(offDir).slice(0,120));
  await ctx.setOffline(false);

  ok('no errors across the whole run',errors.length===0,errors.slice(0,5).join(' | '));
}catch(e){
  ok('E2E completed without exception',false,String(e&&e.stack||e).split('\n').slice(0,3).join(' | '));
}finally{
  try{await browser&&await browser.close();}catch(e){}
  srv.close();
}
const pass=results.every(r=>r.startsWith('PASS'));
console.log(pass?'ALL_E2E_TESTS_PASS':'ALL_E2E_TESTS_FAILED');
process.exit(pass?0:1);
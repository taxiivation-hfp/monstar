// node check.mjs <distDir> <label> <outDir> <port>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn } from 'node:child_process';
const [,, dist, label, out, port] = process.argv;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.woff':'font/woff','.webp':'image/webp','.json':'application/json'};
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;
  if(u.startsWith('/api')){r.writeHead(401,{'content-type':'application/json'});return r.end('{}');}
  let f=path.join(dist,u); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()) f=path.join(dist,'index.html');
  r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(+port);
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'fix219-'));
const chrome=spawn('google-chrome',['--no-sandbox','--headless=new','--remote-debugging-port=0',`--user-data-dir=${prof}`,'--no-first-run','--hide-scrollbars','about:blank'],{stdio:['ignore','ignore','pipe']});
const wsUrl=await new Promise(r=>{let b='';chrome.stderr.on('data',d=>{b+=d;const m=b.match(/ws:\S+/);if(m)r(m[0]);});});
const ws=new WebSocket(wsUrl); await new Promise(r=>ws.onopen=r);
let id=0;const pend=new Map();let onEvent=()=>{};
ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id){const p=pend.get(m.id);pend.delete(m.id);m.error?p[1](new Error(JSON.stringify(m.error))):p[0](m.result);} else onEvent(m);};
const send=(method,params={},sessionId)=>new Promise((a,b)=>{pend.set(++id,[a,b]);ws.send(JSON.stringify({id,method,params,sessionId}));});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Shape and logins of the real response (fetched once, 2026-12-25)
const logins=[['jenul-ferdinand',1385],['dependabot[bot]',63,'Bot'],['Rikidink',53],['dlnphng',19],['Kiddie22',13],['Tyzren',9],['NathanaelKhor',7],['DarylWiriadi',6],['neviskawatra',6],['wired-monash',6],['Copilot',3,'Bot'],['VishrutAggarwal',1],['github-actions[bot]',1,'Bot']];
const data=logins.map(([login,contributions,type='User'])=>({login,type,contributions,avatar_url:`https://avatars.githubusercontent.com/${encodeURIComponent(login)}`,html_url:`https://github.com/${login}`}));
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#567"/></svg>').toString('base64');
const cors=[{name:'access-control-allow-origin',value:'*'},{name:'content-type',value:'application/json'}];
const GEOM=`(()=>{const y=s=>{const e=document.querySelector(s);return e?+(e.getBoundingClientRect().top+scrollY).toFixed(2):null};
 const h=s=>[...document.querySelectorAll(s)].map(e=>+e.getBoundingClientRect().height.toFixed(2));
 return {doc:document.documentElement.scrollHeight,summary:h('.contributors-summary'),cards:h('.contributor-card'),
 parts:Object.fromEntries(['.contributor-header','.contributor-info','.contributor-stats','.contribution-progress','.github-link'].map(s=>[s,h(s)[0]])),
 repoY:y('.repository-info'),mentionsY:+(([...document.querySelectorAll('.content-wrapper')][1]?.getBoundingClientRect().top??0)+scrollY).toFixed(2),
 skeletons:document.querySelectorAll('.p-skeleton').length,error:!!document.querySelector('.error-section'),overflowX:document.documentElement.scrollWidth>innerWidth,text:(document.querySelector('.loading-section')?.innerText||'').trim()}})()`;
const results=[];
async function run({w,h,mode,shot,wait=2500,reduce=false,scroll=0}){
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId:s}=await send('Target.attachToTarget',{targetId,flatten:true});
  const c=(m,p)=>send(m,p,s); const ev=async x=>{const r=await c('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  let gh=null; const calls=[]; const errs=[];
  onEvent=m=>{ if(m.sessionId!==s)return;
    if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.exception?.description?.slice(0,200));
    if(m.method==='Fetch.requestPaused'){const {requestId,request:{url}}=m.params;const H=new URL(url).hostname;
      const go=(x,p)=>c(x,{requestId,...p}).catch(()=>{});
      if(H==='localhost'||H.startsWith('fonts.'))go('Fetch.continueRequest');
      else if(H==='api.github.com'){calls.push(url);gh=requestId;}
      else if(H==='avatars.githubusercontent.com')go('Fetch.fulfillRequest',{responseCode:200,responseHeaders:[{name:'content-type',value:'image/svg+xml'}],body:svg});
      else go('Fetch.failRequest',{errorReason:'BlockedByClient'});}};
  await c('Page.enable');await c('Runtime.enable');await c('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  await c('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<800});
  await c('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduce?'reduce':'no-preference'},{name:'prefers-color-scheme',value:mode==='light'?'light':'dark'}]});
  await c('Page.addScriptToEvaluateOnNewDocument',{source:`window.__ls=[];new PerformanceObserver(l=>{for(const e of l.getEntries())__ls.push({v:e.value,t:e.startTime,src:e.sources.map(x=>x.node?.className||x.node?.nodeName)})}).observe({type:'layout-shift',buffered:true});`});
  await c('Page.navigate',{url:`http://localhost:${port}/about`});
  for(let i=0;!gh&&i<150;i++)await sleep(100); if(!gh)throw new Error('no github request');
  await sleep(wait); if(scroll)await ev(`scrollTo(0,${scroll})`); await sleep(700);
  const shoot=async n=>{const r=await c('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:w,height:Math.min(await ev('document.documentElement.scrollHeight'),6000),scale:1}});fs.writeFileSync(path.join(out,n+'.png'),Buffer.from(r.data,'base64'));};
  const before=await ev(GEOM); if(shot)await shoot(`${label}-${w}-${shot}-loading`); await sleep(300);
  const t=await ev('performance.now()');
  const requestId=gh;gh=null;
  if(mode==='403')await c('Fetch.fulfillRequest',{requestId,responseCode:403,responseHeaders:cors,body:Buffer.from('{"message":"rate limit"}').toString('base64')});
  else if(mode==='offline')await c('Fetch.failRequest',{requestId,errorReason:'InternetDisconnected'});
  else if(mode==='error')await ev(`(()=>{const x=ng.getComponent(document.querySelector('app-about'));x.error='Failed to load contributor data. Please try again later.';x.loading=false;ng.applyChanges(x);})()`);
  else await c('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:cors,body:Buffer.from(JSON.stringify(data)).toString('base64')});
  await sleep(1500);
  const after=await ev(GEOM); const ls=await ev(`__ls.filter(e=>e.t>=${t})`);
  if(shot)await shoot(`${label}-${w}-${shot}-done`);
  const r={label,w,mode,scroll,cls:+ls.reduce((a,e)=>a+e.v,0).toFixed(4),shifted:[...new Set(ls.flatMap(e=>e.src))],dDoc:after.doc-before.doc,dRepoY:before.repoY===null?null:+(after.repoY-before.repoY).toFixed(2),dMentionsY:+(after.mentionsY-before.mentionsY).toFixed(2),ghCalls:calls.length,errs,before,after};
  if(mode==='error'){ gh=null; await ev(`document.querySelector('.retry-btn').click()`); for(let i=0;!gh&&i<30;i++)await sleep(100); await sleep(200); r.retry={requested:!!gh,...(await ev(GEOM))}; }
  results.push(r); await send('Target.closeTarget',{targetId});
}
try{
  for(let i=0;i<3;i++) for(const [w,h] of [[390,844],[1440,900]]) await run({w,h,mode:'ok',shot:i?null:'ok'});
  for(const [w,h] of [[390,844],[1440,900]]) await run({w,h,mode:'light'});
  for(const [w,h] of [[320,640],[360,740],[400,800],[401,800],[768,1024],[769,1024],[1024,768]]) await run({w,h,mode:'ok'});
  for(const [w,h] of [[390,844],[1440,900]]) for(const mode of ['403','offline','error']) await run({w,h,mode,shot:mode==='offline'?null:mode});
}finally{ fs.writeFileSync(path.join(out,label+'.json'),JSON.stringify(results,null,1));
  for(const r of results)console.log(JSON.stringify({w:r.w,mode:r.mode,cls:r.cls,dDoc:r.dDoc,dRepoY:r.dRepoY,dMent:r.dMentionsY,sk:[r.before.skeletons,r.after.skeletons],cards:[r.before.cards.length,r.after.cards.length],err:r.after.error,ox:[r.before.overflowX,r.after.overflowX],calls:r.ghCalls,errs:r.errs.length,retry:r.retry&&[r.retry.requested,r.retry.skeletons,r.retry.error]}));
  await send('Browser.close').catch(()=>{}); srv.close(); setTimeout(()=>{fs.rmSync(prof,{recursive:true,force:true});process.exit(0)},1500);}

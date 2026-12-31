// Capture one uninterrupted playback of the app's own guide and DOM at 30 fps.
// No injected styles, overlays, cursor, subtitles, or changes to the site's UI.
import {chromium} from 'playwright-core';
import {mkdir,readFile,writeFile,link,unlink,stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {settle} from '../tests/settle.mjs';
import {views,byKey} from '../src/views.js';
import {version} from './release-version.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const tours=join(root,'shots','native-tour');
const dir=join(tours,version),width=1920,height=1080,fps=30;
const file=`珞珈漫游·全程自动导览-${version}-1080p.mp4`;
const target=join(dir,file);
const ffmpeg=process.env.FFMPEG||'ffmpeg';
const site=new URL(process.env.DEV_URL||'http://127.0.0.1:5288/');
assert.ok(['http:','https:'].includes(site.protocol)&&!site.username&&!site.password,'Expected a development URL without credentials');
site.hash='';
site.search='?review=1&mode=balanced';
const src=await readFile(join(root,'src','visitor.js'),'utf8');
let total=0;
const chapters=[...src.split('const reels=[')[1].split('];')[0].matchAll(/\['([^']+)',(\d+),/g)].map(([,key,seconds],i)=>{
 const start=total;total+=Number(seconds)*fps;
 const title=({5:'樱花大道 · 俯瞰',6:'樱花大道 · 志德门',17:'九一二操场 · 全景'})[i]??views[byKey[key]].name;
 return {key,title,start,end:total};
});
assert.equal(total,3960);assert.equal(chapters.length,18);
await mkdir(tours,{recursive:true});
// Reserve the whole run, including the frame samples and recovery evidence.
await mkdir(dir);
const meta=join(dir,'chapters.ffmeta'),draft=join(dir,'capture.mp4');
await writeFile(meta,`;FFMETADATA1\ntitle=珞珈漫游 · 武汉大学校园自动导览\ncomment=珞珈漫游 ${version} · © OpenStreetMap 贡献者\n`+chapters.map(p=>`[CHAPTER]\nTIMEBASE=1/${fps}\nSTART=${p.start}\nEND=${p.end}\ntitle=${p.title}\n`).join(''));
const report={version,file,site:site.href,width,height,fps,frames:0,seconds:total/fps,chapters,errors:[],complete:false};
const save=()=>writeFile(join(dir,'record.json'),JSON.stringify(report,null,2)+'\n');
const args=['--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'];
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER||'chrome',args});
const startTime=Date.now();let encoder;
try{
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'no-preference'});
 const client=await page.context().newCDPSession(page);
 page.on('pageerror',e=>{console.error(e.message);report.errors.push(e.message)});
 page.on('console',e=>{if(e.type()==='error'||/OUT_OF_MEMORY|CONTEXT_LOST_WEBGL/i.test(e.text())){console.error(e.text().slice(0,200));report.errors.push(e.text().slice(0,200))}});
 await page.goto(site.href,{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>document.body.dataset.ready==='true'&&document.querySelector('#loading').hidden,null,{timeout:75000});
 await settle(page);
 report.setup=await page.evaluate(async({width,height,fps})=>{
  const {control,pipe,renderer,world,time,shadowUpdate}=window.survey;
  const {clipAt,views}=await import('/src/visitor.js');
  const step=control.step,draw=pipe.draw,$=s=>document.querySelector(s);
  const view=renderer.domElement,gl=renderer.getContext(),stream=world.stream;
  // Keep the browser's asset processing alive while advancing the app's
  // clock by one recorded frame per capture, irrespective of encoder latency.
  control.step=()=>{};pipe.draw=()=>{};
  renderer.setDrawingBufferSize(width,height,1);pipe.size();
  await document.fonts.ready;
  const actions=[];
  for(const evt of ['click','pointerdown','pointermove','keydown','wheel'])document.addEventListener(evt,e=>actions.push({type:evt,target:e.target.id}),true);
  $('#guide').click();
  if(!control.touring||control.touring.paused||control.touring.t!==0)throw Error('Tour did not start');
  const visible=s=>{const e=$(s);return !!e&&e.getBoundingClientRect().width>0&&getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).opacity!=='0'};
  const required=['#hud','header','#home','#light','#audio','#full','#help','.caption','#zone','#spot','#latin','#story','#running','#play','#track','#timing','#exitTour','#radar','#mini canvas','#compass','#credit'];
  const forbidden='#captureStyle,#screenNote,#screenCue,#screenPointer,#screenClick,#screenFocus,#screenFade,#popup:not([hidden]),#picker:not([hidden]),#toast.show,#veil.on,#loading:not([hidden])';
  const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');
  const check=()=>{
   const missing=required.filter(s=>!visible(s));
   if(missing.length)throw Error('Native UI missing '+missing.join(','));
   if($('#detail').getAttribute('aria-pressed')!=='false'||document.body.classList.contains('clean')||!document.body.classList.contains('playing'))throw Error('Unexpected rendering mode');
   if($('#runName').textContent!=='自动导览'||$('#play').getAttribute('aria-label')!=='暂停导览')throw Error('Unexpected playback state');
   if($('#audio').getAttribute('aria-pressed')!=='false'||$('#light span').textContent!=='晴昼')throw Error('Non-default lighting or audio');
  };
  window.nativeTourFrame=async({i,key,first,sample})=>{
   const t=(i+.5)/fps,q=clipAt(t),tr=control.touring;
   if(!tr||tr.paused||views[q.index].key!==key||t<=tr.t||t-tr.t>1/fps+.00001)throw Error('Unexpected tour time at '+t);
   time.value=t;step(t-tr.t);shadowUpdate(first);
   if(first||!stream.clear||!stream.detailed){
    let timer;
    try{await Promise.race([stream.idle(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Scene did not settle at '+t)),35000)})])}finally{clearTimeout(timer)}
    time.value=t;shadowUpdate(false);
   }
   if(!stream.detailed||gl.isContextLost()||view.width!==width||view.height!==height)throw Error('Frame unavailable at '+t);
   if(actions.length!==1||actions[0].target!=='guide'||actions[0].type!=='click')throw Error('Unexpected input '+JSON.stringify(actions));
   if($('#running').hidden||$('#spot').textContent!==views[q.index].name||$('#timing').textContent!==`${fmt(t)} / ${fmt(control.duration)}`||$(forbidden))throw Error('UI out of sync at '+t);
   if(Math.abs(Number($('#cuts').style.opacity)-q.fade)>.00001)throw Error('Native transition changed at '+t);
   draw();
   if(sample||first||i%fps===0)check();
   if(sample)return {frame:i,spot:$('#spot').textContent,area:$('#zone').textContent,clock:$('#timing').textContent,progress:$('#track span').style.width,actions:actions.slice(),state:$('#runName').textContent};
   return null;
  };
  return {duration:control.duration,buffer:[view.width,view.height],mode:$('#detail').getAttribute('aria-pressed')==='false'?'balanced':'lite',postProcessing:!!pipe.prewarmOutput,nativeElements:required,actions:actions.slice()};
 },{width,height,fps});
 assert.equal(report.setup.mode,'balanced');assert.equal(report.setup.duration*fps,total);assert.deepEqual(report.setup.buffer,[width,height]);assert.ok(report.setup.postProcessing);
 console.log('Capturing native page',JSON.stringify(report.setup));await save();
 const codec=process.argv.includes('--software')?['-c:v','libx264','-crf','14','-preset','fast','-threads','4']:['-c:v','h264_nvenc','-preset','p6','-tune','hq','-rc','vbr','-cq','15','-b:v','29M','-maxrate','44M','-bufsize','60M'];
 encoder=spawn(ffmpeg,['-hide_banner','-nostdin','-nostats','-loglevel','error','-n','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0','-f','ffmetadata','-i',meta,'-map','0:v:0','-map_chapters','1','-map_metadata','1','-an','-sn',
 '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=lanczos+accurate_rnd,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',...codec,'-profile:v','high','-g','60','-bf','2','-video_track_timescale','90000','-movflags','+faststart',draft],{windowsHide:true,stdio:['pipe','ignore','inherit']});
 encoder.stdin.on('error',()=>{});
 await once(encoder,'spawn');
 const done=once(encoder,'close');
 for(const [index,p] of chapters.entries()){
  p.samples=[];
  for(let i=p.start;i<p.end;i++){
   const mid=i===(p.start+p.end)/2,sample=mid||i===p.start+30||i===p.end-1;
   const state=await page.evaluate(v=>window.nativeTourFrame(v),{i,key:p.key,first:i===p.start,sample});
   const frame=Buffer.from((await client.send('Page.captureScreenshot',{format:'jpeg',quality:98,fromSurface:true,optimizeForSpeed:true})).data,'base64');
   if(sample){p.samples.push(state);const m=await sharp(frame).metadata();assert.equal(m.width,width);assert.equal(m.height,height)}
   if(mid||i===30)await writeFile(join(dir,`frame-${String(i).padStart(4,'0')}.jpg`),frame);
   if(encoder.exitCode!==null||encoder.stdin.destroyed)throw Error('Encoder stopped');
   await new Promise((ok,bad)=>encoder.stdin.write(frame,err=>err?bad(err):ok()));report.frames++;
  }
  assert.deepEqual(report.errors,[]);await save();console.log(`${index+1}/${chapters.length}`,p.title,p.samples[1].clock,report.frames,Math.round((Date.now()-startTime)/1000),'s elapsed');
 }
 encoder.stdin.end();const [status]=await done;assert.equal(status,0);encoder=null;
 assert.equal(report.frames,total);assert.deepEqual(report.errors,[]);
 // Publish without replacing an existing master, even if it appeared mid-run.
 await link(draft,target);
 await unlink(draft);
 report.bytes=(await stat(target)).size;report.complete=true;await save();console.log(target,report.bytes);
}catch(e){encoder?.kill();report.error=e.message;await save();throw e}finally{await browser.close()}

import {chromium} from 'playwright-core';
import {settle} from './settle.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const baseline=process.argv.includes('--before'),touch=process.argv.includes('--touch');
const mode=process.argv.includes('--lite')?'lite':'balanced';
const dir=`shots/luoying/${baseline?'before':touch?'touch':mode}`;
const shots={
  air:[[548,127,-559],[436,34,-545],46],
  south:[[458,-502.7],[444,34,-549],57],
  west:[[406,-533.3],[455,34,-550],57],
  edge:[[426,-522.8],[429,33.90,-528.6],54],
  north:[[452,-576.0],[437,37,-487],55],
  dusk:[[477,47,-527],[436,35,-553],54,1],
  shallows:[[426,-523.5],[428,33.91,-528.2],44],
  fish:[[428,37.72,-524.1],[428,33.88,-528],44],
  bottom:[[427,36.5,-526.4],[428,33.8,-528],41],
  match:[[532,119,-598],[434,34,-540.5],44],
  bank:[[454,36,-563],[465,35,-586],48],
  lilies:[[426,35.66,-525.4],[430,34,-530],48],
  far:[[718,231,-565],[437,35,-545],44],
  star:[[96.5,33.83,574.49],[95.4,31.9,585.8],54],
  back:[[548,127,-559],[436,34,-545],46]
};
const previous=baseline?await (await import('vite')).createServer({
  root:'shots/luoying/previous',publicDir:process.cwd()+'/public',
  server:{host:'127.0.0.1',port:5289,strictPort:true,fs:{allow:[process.cwd()]}}
}):null;
await previous?.listen();
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:touch?{width:852,height:393}:{width:1680,height:858},deviceScaleFactor:touch?1.5:1,hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
const errors=[],rows=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.on('console',m=>{if(m.type()==='error'||m.text().includes('GL_INVALID')){errors.push(m.text());console.error(m.text().slice(0,1400))}});
try{
  await mkdir(dir,{recursive:true});await page.goto('http://127.0.0.1:'+(baseline?5289:5288)+'/?review=1&lab=1&view=museum&mode='+mode);
  await page.waitForFunction(()=>window.survey&&document.body.dataset.ready==='true',null,{timeout:60000});
  await page.addStyleTag({content:'#loading,#hud,#shade{display:none!important}'});
  console.log('gym',await page.evaluate(async()=>{const {world}=survey;const {buildNav}=await import('/src/path.js');const graph=buildNav(world);return [world.walkable(267.5,-616.9),graph.nearest(267.5,-616.9,35,true)]}));
  const selected=process.argv.slice(2).filter(s=>s in shots);
  for(const name of selected.length?selected:Object.keys(shots)){
    await page.evaluate(async ([eye,at,fov,hour=0])=>{
      const {world,camera,lighting,shadowUpdate}=survey;
      await lighting(hour);
      if(eye.length===2)eye.splice(1,0,world.elevation(...eye)+1.68);
      camera.position.fromArray(eye);camera.lookAt(...at);camera.fov=fov;camera.updateProjectionMatrix();shadowUpdate(true);
    },shots[name]);
    await settle(page);await page.waitForTimeout(450);
    const row=await page.evaluate(()=>{
      const {world,camera,renderer,pipe}=survey,{x,y,z}=camera.position;
      const s=world.stream.stats();renderer.info.autoReset=false;renderer.info.reset();pipe.draw();
      const {calls,triangles}=renderer.info.render;renderer.info.autoReset=true;
      return {eye:[x,y,z],walkable:world.walkable(x,z),gl:renderer.getContext().getError(),errors:s.errors,fallbacks:s.fallbacks,calls,triangles,lake:world.luoyingStats?.(),xinghu:world.lakeStats()};
    });
    rows.push({name,...row});console.log(name,JSON.stringify(row));
    await page.screenshot({path:`${dir}/${name}.jpg`,quality:95});
    assert.equal(row.gl+row.errors+row.fallbacks,0);
  }
  assert.deepEqual(errors,[]);
  await writeFile(`${dir}/views.json`,JSON.stringify(rows,null,2)+'\n');
}finally{await browser.close();await previous?.close()}

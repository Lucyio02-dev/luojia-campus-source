import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {decodeGeography,surveyFiles,buffersOf} from '../src/terrain-decode.js';
import {createSampler,inflate,relief} from '../src/terrain-data.js';
import {terrainStream} from '../src/terrain-stream.js';
import {willows,lakeView} from '../src/luoying-sites.js';

const hook=registerHooks({resolve(id,ctx,next){
  return id.endsWith('?worker&inline')?{url:'data:text/javascript,export default class WorkerStub {}',shortCircuit:true}:next(id,ctx);
}});
const {initNavigation}=await import('../src/navigation.js');
const {buildNav}=await import('../src/path.js');
hook.deregister();
const raw={};
for(const f of surveyFiles)raw[f]=read(`public/${['overview','relief'].includes(f)?'terrain':'survey'}/${f}.bin`);
const decoded=decodeGeography(raw);
const {tin,atlas,cost,tiles,overview,decimated}=structuredClone(decoded,{transfer:buffersOf(decoded)});
const {luoying:lake,p,idx,header:h}=tin,{shore,level,deck}=lake;
const width=h.maxX-h.minX+1,grid=(x,z)=>Math.round(z-h.minZ)*width+Math.round(x-h.minX);
const sample=createSampler(tin),nav={at:(x,z)=>cost[grid(x,z)]||0,grid,cost,width};
const world={tin,ground:sample,atlas,fields:h.fields,nav,visualUpdates:[]};
const original=relief(inflate(read('public/survey/relief.bin')));
const originalCost=inflate(raw.walking),fallback=decodeGeography({...raw,overview:null});
assert.deepEqual(fallback.cost,cost);assert.deepEqual(fallback.tin.luoying,lake);
assert.equal(lake.count,264);assert.equal(shore.length,82);assert.deepEqual(lake.tiles,[14,15]);
let blocked=0;
for(let i=0;i<cost.length;i++)if(cost[i]!==originalCost[i]){
  const x=i%width+h.minX,z=Math.floor(i/width)+h.minZ;
  if(z>0){assert(x>=62&&x<=154&&z>571&&z<630);continue}
  assert(x>392&&x<497&&z>-587&&z<-502);assert.equal(cost[i],0);blocked++;
}
assert.equal(blocked,198);
Object.assign(tin,{sample,tiles,overview,decimated});
initNavigation(world);const graph=buildNav(world);
const boundary=new Set();
for(const id of lake.tiles){
  const v=overview[tiles.findIndex(t=>t.id===id)].position;
  for(let i=0;i<v.length;i+=3)if(Math.abs(v[i+1]-deck)<1e-5)boundary.add(`${v[i]},${v[i+2]}`);
}
let samples=0,maxSlope=0;
for(const [i,[x,z]] of shore.entries()){
  assert(boundary.has(`${x},${z}`));
  const [u,v]=shore[(i+1)%shore.length],dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
  for(let k=0,n=Math.ceil(len*10);k<n;k++){
    const a=x+dx*k/n,b=z+dz*k/n;
    assert(Math.abs(sample(a,b)-deck)<1e-5,`Seam ${i} at ${a},${b}`);
    assert(!world.walkable(a,b));assert(!world.walkable(a+.05*dz/len,b-.05*dx/len));samples++;
  }
}
for(const {tile,name,start,count} of tin.groups){
  if(!lake.tiles.includes(tile))continue;
  for(let j=start;j<start+count;j+=3){
    const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
    if(name==='lake'){
      for(const v of [a,b,c]){
        assert.equal(p[v],original.p[v]);assert.equal(p[v+2],original.p[v+2]);
        assert.equal(original.p[v+1],Math.fround(level));
      }
      const x=(p[a]+p[b]+p[c])/3,z=(p[a+2]+p[b+2]+p[c+2])/3;
      assert.equal(sample(x,z),level);assert(!world.walkable(x,z));continue;
    }
    if(![a,b,c].some(v=>p[v]>375&&p[v+1]!==original.p[v+1]))continue;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const slope=Math.hypot(uy*vz-vy*uz,vy*ux-uy*vx)/Math.abs(ux*vz-uz*vx);
    maxSlope=Math.max(maxSlope,slope);
  }
}
for(const [x,z] of willows){assert(!world.walkable(x,z));assert(sample(x,z)>level)}
const routes=[];
for(const [x,z] of [[458,-502.7],[406,-533.3],[426,-523.5],lakeView.walk]){
  assert(world.walkable(x,z));
  const path=graph.route({x,z},{x:379,z:-470});assert(path?.length);
  for(const pt of path)assert.notEqual(sample(pt.x,pt.z),level);
  routes.push(path.length);
}
const group=new T.Group(),stream=terrainStream(group,tin,h.classes.map(()=>new T.MeshBasicMaterial()));
const sheet=stream.luoying,camera=new T.PerspectiveCamera();
assert.equal(sheet.geometry.index.count,264);assert.equal(sheet.geometry.attributes.position.count,86);
for(const x of [430,492,1240,450]){
  camera.position.set(x,40,-548);camera.lookAt(x+10,36,-520);await stream.prime(camera);
  for(const id of lake.tiles){
    const tile=group.getObjectByName('珞珈地表 / '+id);
    assert(tile.geometry.groups.every(g=>g.materialIndex!==lake.kind));
  }
  assert.equal(stream.luoying,sheet);
}
globalThis.location={search:''};globalThis.matchMedia=()=>({matches:false});
globalThis.window={__STOCK:Object.fromEntries(['xinghu','luoying'].map(n=>[`survey/${n}.bin`,read(`public/survey/${n}.bin`)]))};
const {installLuoying,readLuoying}=await import('../src/campus/luoying.js');
const asset=readLuoying(inflate(window.__STOCK['survey/luoying.bin']));
assert.equal(asset.beds.length,414);
for(const [x,z] of asset.beds)assert.equal(sample(x,z),level);
const sky={sunDir:{value:new T.Vector3(0,1,0)},hour:{value:0}};
installLuoying(sheet,world,sky,{value:0},null,{shadowMap:{}});
assert.equal(sheet.material.transparent,true);
const move=(x,z)=>{camera.position.set(x,37,z);for(const update of world.visualUpdates)update(camera)};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
move(...lakeView.walk);move(95,594);await settle();assert.equal(world.luoyingStats().parts,0);
move(...lakeView.walk);await settle();move(...lakeView.walk);
assert.equal(world.luoyingStats().bed,1);assert.equal(world.luoyingStats().parts,14);
const root=group.getObjectByName('落英湖 · 滨水景观');
let disposed=0;
for(const obj of root.children){
  assert(obj.geometry.attributes.position.array.every(Number.isFinite));
  obj.geometry.addEventListener('dispose',()=>disposed++);
}
const trunks=root.getObjectByName('willow trunks');assert.equal(trunks.count,willows.length);
for(const [i,[x,z]] of willows.entries()){
  const m=new T.Matrix4();trunks.getMatrixAt(i,m);
  assert(new T.Vector3().setFromMatrixPosition(m).add(root.position).distanceTo(new T.Vector3(x,sample(x,z),z))<.002);
}
move(95,594);assert.equal(disposed,14);assert.equal(world.luoyingStats().parts,0);
move(...lakeView.walk);await settle();assert.equal(world.luoyingStats().visits,2);
stream.dispose();assert.equal(world.luoyingStats().parts,0);assert.equal(group.children.length,0);
console.log({samples,maxSlope,blocked,routes,shore:shore.length,faces:lake.count/3,beds:asset.beds.length,disposed});

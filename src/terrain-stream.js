import * as T from 'three';
import {tileFactory} from './terrain-mesh.js';

// Keep a single stationary water mesh across all near/far swaps. Its
// perimeter vertices coincide with land in x/z only. They need independent
// normals and heights, even when the material is replaced for reflections.
function lakeMesh({p,idx},lake,material,name){
  if(!lake)return null;
  const coords=[],normal=[],indices=[],lookup=new Map();
  for(let j=lake.start;j<lake.start+lake.count;j++){
    const i=idx[j];
    if(!lookup.has(i)){
      lookup.set(i,lookup.size);
      coords.push(p[3*i],lake.level,p[3*i+2]);normal.push(0,1,0);
    }
    indices.push(lookup.get(i));
  }
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  g.computeBoundingBox();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);
  mesh.name=name+' · 水面';mesh.receiveShadow=true;
  return mesh;
}
function geometry(data,omitKind){
  const g=new T.BufferGeometry(),b=data.bounds;
  g.setIndex(new T.BufferAttribute(data.index,1));
  g.setAttribute('position',new T.BufferAttribute(data.position,3));
  g.setAttribute('normal',new T.BufferAttribute(data.normal,3,data.normal instanceof Int16Array));
  for(const r of data.ranges)if(r.kind!==omitKind)g.addGroup(r.start,r.count,r.kind);
  g.boundingBox=new T.Box3(new T.Vector3(...b.slice(0,3)),new T.Vector3(...b.slice(3)));
  g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
  return g;
}
const planar=(p,b)=>Math.hypot(Math.max(0,b[0]-p.x,p.x-b[3]),Math.max(0,b[2]-p.z,p.z-b[5]));
export function terrainStream(group,tin,materials,xinghuMaterial){
  const {tiles,overview,decimated,backend}=tin;
  const build=tileFactory(tin,tiles);
  const xinghu=lakeMesh(tin,tin.xinghu,xinghuMaterial??materials[tin.xinghu?.kind],'星湖');
  const luoying=lakeMesh(tin,tin.luoying,materials[tin.luoying?.kind],'落英湖');
  const items=tiles.map((tile,i)=>{
    const lake=tile.id===tin.xinghu?.tile?tin.xinghu:tin.luoying?.tiles.includes(tile.id)?tin.luoying:null;
    const omitKind=lake?.kind;
    const data=overview[i],far=geometry(data,omitKind),mesh=new T.Mesh(far,materials);
    // Omit both survey pieces, but own the merged sheet on the first tile only.
    const sheet=tile.id===lake?.tile?(lake===tin.xinghu?xinghu:luoying):null;
    if(sheet)mesh.add(sheet);
    mesh.receiveShadow=true;mesh.name='珞珈地表 / '+tile.id;group.add(mesh);
    const waterBytes=sheet?sheet.geometry.index.array.byteLength+
      sheet.geometry.attributes.position.array.byteLength+sheet.geometry.attributes.normal.array.byteLength:0;
    return {tile,far,mesh,omitKind,b:data.bounds,nearBytes:0,farBytes:data.bytes+waterBytes,near:null};
  });
  // The permanent low-resolution geometry stays available during every
  // replacement. The full-resolution draw buffers exist only for hot tiles.
  delete tin.overview;
  const count=items.length,dir=new T.Vector3(),last=new T.Vector3(1e8,1e8,1e8),lastDir=new T.Vector3();
  let created=0,evicted=0,peak=0,activeBytes=0,jobs=[],lastRoute=null,disposed=false,steps=0;
  function release(t){
    if(!t.near)return;
    t.mesh.geometry=t.far;
    t.near.dispose();t.near=null;activeBytes-=t.nearBytes;t.nearBytes=0;++evicted;
  }
  function refine(t){
    if(t.near||disposed)return;
    const data=build(t.tile);t.near=geometry(data,t.omitKind);t.mesh.geometry=t.near;
    t.nearBytes=data.bytes;activeBytes+=data.bytes;peak=Math.max(peak,activeBytes);++created;
  }
  function schedule(camera,force,lookAhead){
    if(disposed||!decimated)return;
    const p=camera.position;camera.getWorldDirection(dir);
    let route=Array.isArray(lookAhead)?lookAhead[0]:lookAhead;
    if(!Number.isFinite(route?.x)||!Number.isFinite(route?.z))route=null;
    const sameHint=route&&lastRoute?(route.x-lastRoute.x)**2+(route.z-lastRoute.z)**2<49:!route&&!lastRoute;
    if(!force&&p.distanceToSquared(last)<49&&dir.dot(lastDir)>.984&&sameHint)return;
    last.copy(p);lastDir.copy(dir);lastRoute=route?{x:route.x,z:route.z}:null;
    const height=Math.max(0,p.y-tin.sample(p.x,p.z));
    const aim=Math.min(420,115+height*1.25);
    const focus={x:p.x+dir.x*aim,z:p.z+dir.z*aim};
    const reach=Math.min(485,315+height*.54);
    for(const t of items){
      const foot=planar(p,t.b),ahead=planar(focus,t.b);
      const routeDist=route?planar(route,t.b):Infinity;
      t.score=Math.min(foot,ahead*.9+27,routeDist+58);
      t.keep=t.score<reach+(t.near?112:0);
    }
    const wanted=items.filter(t=>t.keep).sort((a,b)=>a.score-b.score||(b.near?1:0)-(a.near?1:0)).slice(0,12);
    for(const t of items)if(t.near&&!wanted.includes(t))release(t);
    jobs=wanted.filter(t=>!t.near);
  }
  function drain(urgent=false){
    const before=created,start=performance.now();
    while(jobs.length){
      refine(jobs.shift());
      if(!urgent&&(created-before>=2||performance.now()-start>1.8))break;
    }
    if(created!==before)++steps;
    return created!==before;
  }
  function stats(){
    const ids=items.filter(t=>t.near).map(t=>t.tile.id);
    return {backend,decimated,tiles:count,active:ids,pending:jobs.length,created,evicted,steps,
      activeBytes,peakBytes:peak,overviewBytes:items.reduce((s,t)=>s+t.farBytes,0),
      triangles:items.reduce((s,t)=>s+t.mesh.geometry.index.count/3,0)};
  }
  return {
    xinghu,luoying,
    prime:async(camera,lookAhead)=>{schedule(camera,true,lookAhead);drain(true)},
    update(camera,force=false,lookAhead){schedule(camera,force,lookAhead);return drain()},
    get pending(){return jobs.length},
    idle:async()=>{drain(true)},stats,
    dispose(){
      if(disposed)return;disposed=true;jobs=[];
      for(const t of items){release(t);group.remove(t.mesh);t.far.dispose()}
      for(const sheet of [xinghu,luoying])if(sheet){
        sheet.removeFromParent();sheet.geometry.dispose();
        if(!materials.includes(sheet.material))sheet.material.dispose();
      }
      for(const m of materials)m.dispose();
      group.removeFromParent();
    }
  };
}

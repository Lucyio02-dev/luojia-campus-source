// Export the shared shoreline and original triangulation for Blender.
import {readFileSync as read,writeFileSync} from 'node:fs';
import {decodeGeography,surveyFiles} from '../src/terrain-decode.js';
import {willows} from '../src/luoying-sites.js';
import {createSampler} from '../src/terrain-data.js';
const raw={};
for(const f of surveyFiles)raw[f]=read(`public/${['overview','relief'].includes(f)?'terrain':'survey'}/${f}.bin`);
const {tin}=decodeGeography(raw),sample=createSampler(tin);
const {p,idx,luoying:{shore,start,count,level,deck}}=tin;
const vertices=[],ids=new Map(),faces=[];
for(let i=start;i<start+count;i+=3){
  const face=[];
  for(const v of idx.subarray(i,i+3)){
    if(!ids.has(v)){ids.set(v,ids.size);vertices.push([p[3*v],p[3*v+2]])}
    face.push(ids.get(v));
  }
  faces.push(face);
}
const trees=willows.map(([x,z])=>{
  const y=sample(x,z);
  if(y===level)throw Error(`Willow in water at ${x},${z}`);
  return [x,z,y];
});
writeFileSync(process.argv[2],JSON.stringify({shore,vertices,faces,level,deck,trees}));
console.log(shore.length,'shore vertices,',faces.length,'faces',trees);

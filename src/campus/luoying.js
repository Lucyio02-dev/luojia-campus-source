import * as T from 'three';
import {decodeJSON,inflate} from '../terrain-data.js';
import {constrained,lite} from '../quality.js';
import {lcg,stoneUV} from '../core.js';
import {installLakeWater} from './xinghu-water.js';

const spring=new T.Vector2(462.5,-552.4);
const underwater=new Set(['basin','fish','submerged stems','shallows']);
let pending;

// Retain only the small packed buffer on departure. Web and file:// share
// precisely the same coordinates, palette and instance transforms.
function loadLake(){
  if(!pending)pending=(async()=>{
    const path='survey/luoying.bin';
    let bytes=window.__STOCK?.[path];
    if(!bytes){
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
      try{
        const r=await fetch(import.meta.env.BASE_URL+path,{signal:controller.signal});
        if(!r.ok)throw Error('Missing '+path);
        bytes=new Uint8Array(await r.arrayBuffer());
      }finally{clearTimeout(timer)}
    }
    return readLuoying(inflate(bytes));
  })().catch(e=>{pending=null;throw e});
  return pending;
}

export function readLuoying(bytes){
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let offset=4+data.getUint32(0,true);
  const {version,batches,palette,origin,sprig}=decodeJSON(bytes.subarray(4,offset));
  if(version!==2||sprig[0]!==192||sprig[1]!==768||palette.length>256||!origin.every(Number.isFinite))throw Error('Invalid Luoying header');
  const beds=[];
  for(const b of batches){
    b.start=offset;
    offset+=b.verts*6+b.faces*7+b.instances*11;
    if(b.name==='willow foliage')offset+=b.faces*6+sprig[0]*sprig[1]*2;
    if(b.name.startsWith('leaves-')){
      const end=offset;offset+=b.faces*6;
      for(let i=end-b.instances*11;i<end;i+=11){
        beds.push([origin[0]+data.getInt16(i,true)*.002,origin[2]+data.getInt16(i+4,true)*.002,data.getUint16(i+8,true)*.0001]);
      }
    }
    if(b.verts<1||b.verts>65535||b.faces<1||b.instances<0||offset>bytes.length)throw Error('Invalid Luoying mesh');
  }
  if(offset!==bytes.length)throw Error('Unexpected Luoying payload length');
  return {data,batches,origin,sprig,beds,colors:palette.map(c=>new T.Color('#'+c))};
}

function motion(mat,name,time){
  let adjustment;
  if(name==='fish')adjustment=`
    float a=tLake*.52+instanceMatrix[3].x*2.43+instanceMatrix[3].z;
    transformed.z+=sin(12.*tLake+position.x*19.+a)*max(0.,.071-position.x)*.21;
    mat2 turn=mat2(-sin(a),cos(a),-cos(a),-sin(a));
    transformed.xz=turn*transformed.xz+.81*vec2(cos(a),sin(a));
    transformed.y+=.034*sin(2.2*a);`;
  else if(name==='willow foliage')adjustment=`
    float phase=dot(position.xz+instanceMatrix[3].xz,vec2(.66,.37));
    transformed.x+=.114*sin(1.48*tLake+phase)*(1.-smoothstep(.5,6.5,position.y));`;
  else if(name.startsWith('leaves-')||name==='lilies')adjustment=`
    float phase=dot(instanceMatrix[3].xz,vec2(.84,.71));
    transformed.y+=.004*sin(tLake*1.66+phase+position.x*.88);
    transformed.xz+=.015*vec2(sin(.7*tLake+phase),cos(.85*tLake+phase));`;
  if(!adjustment)return;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.tLake=time;
    if(name.startsWith('leaves-'))shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 pos=vUv*2.-1.;
      float r=length(pos),angle=atan(pos.y,pos.x);
      float rib=angle*2.86+.35*sin(angle*5.+r*2.)+.42*r;
      float minor=abs(fract(rib*2.+r*4.5)-.5);
      float veins=1.-smoothstep(.012,.049,abs(fract(rib)-.5)*r);
      float visible=1.-smoothstep(.015,.085,fwidth(r));
      float edge=smoothstep(.70,1.,r);
      diffuseColor.rgb*=.92+.17*edge+.06*sin(32.*r+angle*3.)*visible;
      diffuseColor.rgb+=vec3(.08,.095,.028)*visible*(.77*veins+.37*(1.-smoothstep(.0,.083,minor)));
      diffuseColor.rgb+=vec3(.055,.028,.004)*edge*edge;
    `);
    shader.vertexShader='uniform float tLake;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+adjustment);
  };
  mat.customProgramCacheKey=()=>adjustment;
}

function unpack({data,colors,sprig},batch,grain,time){
  const {name,verts,faces,instances,start}=batch;
  const xyz=new Float32Array(faces*9),rgb=new Uint8Array(faces*9);
  let k=start+verts*6;
  for(let i=0;i<faces;i++,k+=7){
    const color=colors[data.getUint8(k+6)];
    for(let j=0;j<3;j++){
      const id=data.getUint16(k+j*2,true),p=9*i+3*j,v=start+6*id;
      if(id>=verts||!color)throw Error('Invalid Luoying triangle');
      xyz[p]=data.getInt16(v,true)*.002;xyz[p+1]=data.getInt16(v+2,true)*.001;xyz[p+2]=data.getInt16(v+4,true)*.002;
      rgb[p]=Math.round(255*color.r);rgb[p+1]=Math.round(255*color.g);rgb[p+2]=Math.round(255*color.b);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(xyz,3));g.setAttribute('color',new T.BufferAttribute(rgb,3,true));
  g.computeVertexNormals();g.computeBoundingSphere();
  const stone=name==='balustrade'||name==='revetment'||name==='basin';
  if(stone){g.setAttribute('uv',new T.BufferAttribute(new Float32Array(faces*6),2));stoneUV(g,1.33)}
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:stone?grain:null});
  const obj=instances?new T.InstancedMesh(g,mat,instances):new T.Mesh(g,mat);
  if(instances){
    const m=new T.Matrix4(),scale=new T.Vector3(),color=new T.Color();
    for(let i=0;i<instances;i++,k+=11){
      const yaw=data.getUint16(k+6,true)*Math.PI*2/65535,s=data.getUint16(k+8,true)*.0001;
      m.makeRotationY(yaw).scale(scale.setScalar(s));
      m.setPosition(data.getInt16(k,true)*.002,data.getInt16(k+2,true)*.001,data.getInt16(k+4,true)*.002);
      obj.setMatrixAt(i,m);
      const shade=data.getUint8(k+10)/200;
      if(name==='fish')color.setHex([0xffb977,0x4a695a,0xc88b55,0xffeecc,0x817459][i%5]);else color.setScalar(1);
      obj.setColorAt(i,color.multiplyScalar(shade));
    }
    obj.computeBoundingSphere();obj.boundingSphere.radius+=name==='fish'?1.3:.2;
    motion(mat,name,time);
  }
  if(name.startsWith('leaves-')||name==='willow foliage'){
    const uv=new Uint8Array(faces*6);
    for(let i=0;i<uv.length;i++)uv[i]=data.getUint8(k++);
    g.setAttribute('uv',new T.BufferAttribute(uv,2,true));
    if(name.startsWith('leaves-'))mat.defines={USE_UV:''};
  }
  if(name==='willow foliage'){
    const [w,h]=sprig,rgba=new Uint8Array(w*h*4);
    for(let i=0;i<rgba.length;i+=4){
      rgba[i]=rgba[i+1]=rgba[i+2]=data.getUint8(k++);rgba[i+3]=data.getUint8(k++);
    }
    const texture=mat.map=new T.DataTexture(rgba,w,h);
    texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
    texture.generateMipmaps=texture.needsUpdate=true;mat.alphaTest=.28;
    mat.addEventListener('dispose',()=>texture.dispose());
  }
  obj.name=name;obj.receiveShadow=true;
  if(name==='fish')mat.emissive.setRGB(.038,.014,.004);
  obj.castShadow=name==='balustrade'||name.startsWith('willow');
  obj.userData.skipMirror=underwater.has(name)||name.startsWith('leaves-')||name==='lilies';
  return obj;
}

// Small recirculating jets with ballistic droplets, co-located with the waves.
function aerator(time){
  const random=lcg(745),n=constrained||lite?560:1140;
  const g=new T.BufferGeometry(),p=new Float32Array(n*3),seed=new Float32Array(n*4);
  for(let i=0;i<n;i++){
    const theta=i%5===0?random()*6.2832:i%8*.7854+(random()-.5)*.43;
    const radial=i%5===0?random()*.37:.41+random()*.62;
    seed.set([Math.sin(theta)*radial,Math.cos(theta)*radial,random(),(.37+random()*.52)*(i%5===0?1.43:1)],i*4);
  }
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('seed',new T.BufferAttribute(seed,4));
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.6,0),1.7);
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{tLake:time},
    vertexShader:`attribute vec4 seed;uniform float tLake;
      void main(){
        float h=seed.w*(.93+.07*sin(2.3*tLake));
        float f=fract(seed.z+tLake*sqrt(9.81/(8.*h)));
        vec3 q=vec3(seed.x*f,4.*h*f*(1.-f),seed.y*f);
        vec4 mv=modelViewMatrix*vec4(q,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(105./-mv.z,1.,4.5);
      }`,
    fragmentShader:`void main(){
      float a=1.-smoothstep(.18,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.78,.87,.82,.37*a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const obj=new T.Points(g,mat);obj.name='涌泉';obj.renderOrder=2;obj.userData.skipMirror=true;
  return obj;
}

export function installLuoying(mesh,world,sky,time,grain,renderer){
  if(!mesh)return;
  installLakeWater(mesh,world,sky,time,{spring,loadBeds:()=>loadLake().then(asset=>asset.beds)});
  const visible=mesh.material.uniforms.bedVisible;
  const center=mesh.geometry.boundingSphere.center;
  let root=null,busy=false,wanted=false,closed=false,retryAt=0,errors=0,visits=0;
  function release(){
    wanted=false;visible.value=0;
    if(!root)return;
    root.removeFromParent();
    for(const obj of root.children){
      obj.geometry.dispose();obj.material.dispose();if(obj.isInstancedMesh)obj.dispose();
    }
    root=null;renderer.shadowMap.needsUpdate=true;
  }
  mesh.material.addEventListener('dispose',()=>{closed=true;release()});
  async function begin(){
    if(root||busy||performance.now()<retryAt)return;
    busy=true;
    try{
      const asset=await loadLake();
      if(!wanted||closed)return;
      root=new T.Group();root.name='落英湖 · 滨水景观';root.userData.lakeDetail=true;
      root.position.fromArray(asset.origin);
      for(const batch of asset.batches)root.add(unpack(asset,batch,grain,time));
      const jets=aerator(time);jets.position.set(spring.x-root.position.x,0,spring.y-root.position.z);
      root.add(jets);mesh.parent.add(root);renderer.shadowMap.needsUpdate=true;visits++;
    }catch(e){release();retryAt=performance.now()+15000;errors++;console.warn('Luoying scenery unavailable',e)}
    finally{busy=false}
  }
  world.visualUpdates.push(({position:eye})=>{
    if(closed)return;
    const d=eye.distanceTo(center);
    if(d<405){wanted=true;if(!root&&!busy)begin()}
    if(d>498&&wanted)release();
    if(!root)return;
    visible.value=1-T.MathUtils.smoothstep(d,85,106);
    for(const obj of root.children){
      const name=obj.name;
      if(underwater.has(name))obj.visible=visible.value>0;
      else if(name==='lanterns')obj.material.emissive.setRGB(.95,.49,.12).multiplyScalar(sky.hour.value*1.5);
      else if(name==='lilies'||obj.isPoints)obj.visible=d<200;
    }
  });
  world.luoyingStats=()=>({...world.luoyingWaterStats(),visits,errors,busy,parts:root?.children.length??0,bed:visible.value});
}

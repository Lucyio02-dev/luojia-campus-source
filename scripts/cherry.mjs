// Bake once with tools/cherry.py. Keep the original alpha and soften saturated
// highlights for the sunlit Yoshino-type trees along the avenue.
import sharp from 'sharp';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const current=resolve(root,'../experiments/blender-lab/out/bloom');
const legacy=resolve(root,'../luojia-blender-lab/out/bloom');
const dir=process.argv[2]?resolve(process.argv[2])
  :[current,legacy].find(folder=>existsSync(resolve(folder,'cherry.png')));
if(!dir||!existsSync(resolve(dir,'cherry.png')))
  throw Error('Missing cherry.png. Run node scripts/cherry.mjs <bloom-directory> with the Blender output directory.');
console.log('Flower projection',resolve(dir,'cherry.png'));
const {data,info}=await sharp(resolve(dir,'cherry.png')).resize(1152,1152).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const {width,height,channels}=info;
let coverage=0;
for(let i=0;i<data.length;i+=4){
  const gain=.39*Math.max(0,Math.min(1,(data[i]-122)/95));
  data[i+1]+=Math.round((data[i]-data[i+1])*gain);
  data[i+2]+=Math.round((data[i]-data[i+2])*gain*.92);
  coverage+=data[i+3]>64;
}
if(coverage<width*height*.18||coverage>width*height*.48)throw Error('Invalid flower projection');
const result=await sharp(data,{raw:{width,height,channels}}).webp({quality:89,alphaQuality:88,effort:6}).toFile(resolve(root,'public/survey/cherry.webp'));
console.log(result.size,'bytes, alpha coverage',coverage/(width*height));

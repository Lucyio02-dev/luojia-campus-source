// node scripts/check-native-tour.mjs [movie.mp4]
// Review the contact sheet for visible overlays after decoding.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {version} from './release-version.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const tours=path.join(root,'shots','native-tour'),dir=path.join(tours,version);
const [input,...extra]=process.argv.slice(2);
if((input!==undefined&&(input.startsWith('--')||!input.toLowerCase().endsWith('.mp4')))||extra.length)
  throw Error('Usage: node scripts/check-native-tour.mjs [movie.mp4]');
const file=input?path.resolve(input):path.join(dir,`珞珈漫游·全程自动导览-${version}-1080p.mp4`);
const name=path.basename(file);
const fps=30,width=1920,height=1080,seconds=132,expected=seconds*fps;
const source=await readFile(path.join(root,'src','visitor.js'),'utf8');
const reels=source.match(/const reels\s*=\s*\[([\s\S]*?)\n\];/)?.[1];
if(!reels)throw Error('Could not read reels from src/visitor.js');
let cursor=0;
const timeline=[...reels.matchAll(/^\s*\['([^']+)',\s*([\d.]+),/gm)].map(([,key,duration])=>{
  const length=Number(duration)*fps,startFrame=cursor;
  if(!Number.isSafeInteger(length)||length<=0)throw Error(`Invalid reel duration for ${key}`);
  cursor+=length;
  return {key,startFrame,endFrameExclusive:cursor};
});
if(timeline.length!==18||cursor!==expected)throw Error('Expected 18 native reels spanning 132 seconds');
const ffmpeg=process.env.FFMPEG||'ffmpeg';
const hash=createHash('sha256');
for await(const chunk of createReadStream(file))hash.update(chunk);
const sha256=hash.digest('hex');
// Never associate an explicitly selected historical movie with today's recording.
const outputDir=input?path.join(tours,'checks',sha256):dir;
await mkdir(outputDir,{recursive:true});
const reportFile=path.join(outputDir,'check.json'),contact=path.join(outputDir,'contact.jpg');
const chapters=[];
const report={name,checkerVersion:version,bytes:(await stat(file)).size,sha256,expected:{frames:expected,seconds,fps,width,height,chapters:timeline.length},
  visualReview:'Check the contact sheet for native UI and inspect footage for burned-in captions or a cursor.',
  chapters,passed:false,problems:[]};
const check=(ok,description)=>{if(!ok)report.problems.push(description)};
const w=384,h=216,thumbBytes=w*h*3,columns=3,gap=3;
const rounded=n=>+n.toFixed(6);
function run(args,limit){
  const r=spawnSync(ffmpeg,['-hide_banner','-nostdin','-nostats','-loglevel','info','-xerror','-threads','4','-i',file,...args],
    {windowsHide:true,maxBuffer:limit});
  if(r.error)throw r.error;
  const log=r.stderr.toString('utf8');
  if(r.status!==0)throw Error(`FFmpeg failed (${r.status})\n${log.slice(-1250)}`);
  return {log,output:r.stdout};
}
try{
  const meta=run(['-map_metadata','0','-map_chapters','0','-f','ffmetadata','pipe:1'],4*1024*1024);
  const header=meta.log.split('Stream mapping:')[0],raw=meta.output.toString('utf8').replace(/\r\n/g,'\n');
  // MP4 chapters may appear as a Data stream with a SubtitleHandler tag.
  const streams=[...header.matchAll(/^\s*Stream #0:\d+[^\r\n]*?: (Video|Audio|Subtitle|Data): ([^\r\n]+)/gm)];
  const videos=streams.filter(m=>m[1]==='Video');
  const video=videos[0]?.[2]??'';
  report.hasAudio=streams.some(m=>m[1]==='Audio');
  report.hasSubtitles=streams.some(m=>m[1]==='Subtitle');
  report.videoStreams=videos.length;
  check(videos.length===1,'Expected exactly one video stream');
  check(!report.hasAudio,'Unexpected audio stream');
  check(!report.hasSubtitles,'Unexpected subtitle stream');
  const dur=header.match(/Duration: (\d+):(\d+):([\d.]+)/);
  if(!dur||!video)throw Error('Missing duration or video metadata');
  report.seconds=Number(dur[1])*3600+Number(dur[2])*60+Number(dur[3]);
  report.video=video;
  check(Math.abs(report.seconds-seconds)<.001,'Expected a 132-second container');
  check(/^h264\b/i.test(video),'Expected H.264');
  check(/\b1920x1080\b/.test(video),'Expected 1920x1080');
  for(const block of raw.split(/^\[CHAPTER\]\s*$/gm).slice(1)){
    const fields=new Map([...block.matchAll(/^([\w.-]+)=(.*)$/gm)].map(([,k,v])=>[k.toUpperCase(),v]));
    const [num,den]=(fields.get('TIMEBASE')??'').split('/').map(Number);
    const title=(fields.get('TITLE')??'').replace(/\\([\\#;=])/g,'$1').trim();
    const start=rounded(Number(fields.get('START'))*num/den),end=rounded(Number(fields.get('END'))*num/den);
    const i=chapters.length+1,reel=timeline[i-1];
    if(!reel)throw Error(`Unexpected chapter #${i}`);
    if(!(Number.isFinite(start)&&start>=0&&Number.isFinite(end)&&end>start))throw Error(`Invalid chapter time for #${i}`);
    check(!!title,`Missing chapter title for #${i}`);
    check(Math.abs(start-(chapters.at(-1)?.end??0))<=.00101,`Gap or overlap before chapter #${i}`);
    check(Math.abs(start-reel.startFrame/fps)<.000001,`Start mismatch at chapter #${i}`);
    check(Math.abs(end-reel.endFrameExclusive/fps)<.000001,`End mismatch at chapter #${i}`);
    const frame=Math.floor((reel.startFrame+reel.endFrameExclusive)/2);
    check(frame/fps>=start-.00101,`No complete frame at chapter #${i}`);
    chapters.push({chapter:i,name:title,...reel,start,end,duration:rounded(end-start),frame});
  }
  if(chapters.length!==timeline.length)throw Error(`Expected ${timeline.length} MP4 chapters, got ${chapters.length}`);
  const ids=[...new Set(chapters.map(c=>c.frame))],choices=ids.map(id=>`eq(n,${id})`).join('+');
  check(ids.length===chapters.length,'Overlapping chapter samples');
  const filters='[0:v:0]showinfo=checksum=0,split[check][thumb];'+
    '[check]scale=160:90,format=gray,freezedetect=n=0.0005:d=0.75,nullsink;'+
    `[thumb]select='${choices}',scale=${w}:${h}:flags=lanczos,format=rgb24[out]`;
  // Inspect source presentation timestamps upstream of the thumbnail selector.
  const {log,output}=run(['-filter_complex_threads','2','-filter_complex',filters,'-map','[out]','-fps_mode','passthrough',
    '-f','rawvideo','-pix_fmt','rgb24','pipe:1'],Math.max(32*1024*1024,thumbBytes*(ids.length+1)));
  const timebase=log.match(/config in time_base:\s*(\d+)\/(\d+), frame_rate:\s*(\d+)\/(\d+)/);
  if(!timebase)throw Error('Missing decoder time base');
  const scale=Number(timebase[1])/Number(timebase[2]);
  report.fps=Number(timebase[3])/Number(timebase[4]);
  check(Math.abs(report.fps-fps)<.0001,'Unexpected frame rate');
  const frames=[...log.matchAll(/\] n:\s*(\d+)\s+pts:\s*(-?\d+)\s+pts_time:[^\n]*?\s+s:(\d+)x(\d+)\b/g)];
  report.frames=frames.length;report.decodedSeconds=rounded(frames.length/fps);
  check(frames.length===expected,'Unexpected decoded frame count');
  check(Math.abs(report.seconds-report.decodedSeconds)<=.011,'Video duration disagrees with container');
  check(Math.abs(chapters.at(-1).end-report.decodedSeconds)<=.00101,'Chapter coverage ends before or after video');
  check(frames.every((m,i)=>Number(m[1])===i&&Number(m[3])===width&&Number(m[4])===height),'Frame sizes or indices changed');
  check(frames.every((m,i)=>i===0||Number(m[2])>Number(frames[i-1][2])),'Non-increasing frame timestamp');
  report.maxTimestampErrorMs=rounded(1000*frames.reduce((v,m,i)=>Math.max(v,Math.abs(Number(m[2])*scale-i/fps)),0));
  check(report.maxTimestampErrorMs<=Math.max(.1,500*scale)+.001,'Irregular frame timestamps');
  for(const c of chapters){
    const first=frames[c.startFrame],last=frames[c.endFrameExclusive-1];
    if(!first||!last){check(false,`Missing boundary frames at chapter #${c.chapter}`);continue}
    const startPTS=Number(first[2])*scale,lastPTS=Number(last[2])*scale;
    c.firstFramePTS=rounded(startPTS);c.lastFramePTS=rounded(lastPTS);
    const tolerance=scale/2+1e-9;
    check(Math.abs(startPTS-c.startFrame/fps)<=tolerance,`First frame PTS mismatch at chapter #${c.chapter}`);
    check(Math.abs(lastPTS-(c.endFrameExclusive-1)/fps)<=tolerance,`Last frame PTS mismatch at chapter #${c.chapter}`);
  }
  const intervals=[];
  for(const [,type,number] of log.matchAll(/freeze_(start|end):\s*([\d.]+)/g)){
    if(type==='start')intervals.push({start:Number(number),end:report.decodedSeconds});
    else if(intervals.length)intervals.at(-1).end=Number(number);
  }
  for(const span of intervals){
    span.duration=rounded(span.end-span.start);
    span.chapters=chapters.filter(c=>span.end>c.start&&span.start<c.end).map(c=>c.name);
  }
  report.freezeTest={method:'FFmpeg freezedetect on 160x90 grayscale, noise 0.0005, minimum 750 ms',intervals};
  check(!intervals.length,'Review still frames against intentional pauses in freezeTest.intervals');
  if(output.length!==chapters.length*thumbBytes)throw Error('Could not extract all chapter thumbnails');
  const images=chapters.map((chapter,i)=>{
    const data=output.subarray(i*thumbBytes,(i+1)*thumbBytes);
    let total=0,squared=0;
    for(let j=0;j<data.length;j+=3){const y=.2126*data[j]+.7152*data[j+1]+.0722*data[j+2];total+=y;squared+=y*y}
    const mean=total/(w*h),deviation=Math.sqrt(Math.max(0,squared/(w*h)-mean*mean));
    chapter.meanLuma=+mean.toFixed(2);chapter.lumaDeviation=+deviation.toFixed(2);
    check(deviation>3,`Near-blank midpoint in chapter ${i+1}`);
    return {input:data,raw:{width:w,height:h,channels:3},left:i%columns*(w+gap),top:Math.floor(i/columns)*(h+gap)};
  });
  await sharp({create:{width:columns*(w+gap)-gap,height:Math.ceil(images.length/columns)*(h+gap)-gap,channels:3,background:'#171a1e'}})
    .composite(images).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(contact);
  report.contactSheet=path.basename(contact);report.passed=report.problems.length===0;
}catch(error){report.problems.push(error.message)}
await writeFile(reportFile,JSON.stringify(report,null,2)+'\n','utf8');
console.log(reportFile);
const {chapters:inspected,...summary}=report;
console.log(JSON.stringify({...summary,chapters:inspected.length},null,2));
if(!report.passed)process.exitCode=1;

import fs from 'node:fs';
import index from '../dist/afs-spice-index.js';
const kernels=['art002_rec_260402_260410_jsc_bet_revf.bsp','art002_rec_260402_260410_jsc_bet_revf_gapfill.bsp',...index.lro,...Object.keys(index.grail)];
import {gzipSync} from 'node:zlib';
// One self-contained Worker. Allowlist public assets, never repository files.
const atlas=JSON.parse(fs.readFileSync('dist/corridor-atlas.json'));
const region=JSON.parse(fs.readFileSync('dist/polar-region.json'));
const corridorFiles=[...Object.values(region.tiles),...Object.values(atlas.images),...Object.values(atlas.terrain),...Object.values(atlas.preview||{})].map(({id,size})=>({id,size}));
const assets={};
const types={py:'text/plain',js:'text/javascript',html:'text/html',css:'text/css',csv:'text/csv',json:'application/json'};
for(const filename of fs.readdirSync('dist',{recursive:true})){
  const name=filename.replaceAll('\\','/');
  if(name!=='afs-stability.py'&&name!=='afs-sync.py'&&name!=='afs-cable.py'&&name!=='afs-sdr.py'&&!/^(?:(?:benchmarks|noise)\/)?[\w.-]+\.(html|css|js|csv|json)$/.test(name))continue;
  let bytes=fs.readFileSync('dist/'+name);
  if(name==='index.html')bytes=Buffer.from(bytes.toString().replace('<head>','<head>\n<meta name="research-server" content="1">'));
  // Compress the raw optical samples once, preserving the exact JSON envelope.
  if(name==='optical-geometry.json'){
    const src=bytes.toString(),{data}=JSON.parse(src),raw=Buffer.from(data,'base64'),i=src.indexOf(data);
    if(i<0||raw.toString('base64')!==data)throw Error('Unexpected optical encoding');
    assets['/'+name]=[types.json,gzipSync(raw,{level:9}).toString('base64'),false,null,[src.slice(0,i),src.slice(i+data.length)]];
    continue;
  }
  // Transpose the signed 40-bit ephemeris samples into byte planes so gzip
  // can compress their slowly changing high bytes. Preserve the JS wrapper.
  if(name==='moon-samples.js'){
    const src=bytes.toString('utf8'),i=src.indexOf('{'),j=src.lastIndexOf('}')+1;
    const data=JSON.parse(src.slice(i,j)),rows=Object.entries(data),values=Object.values(data).flat();
    if(JSON.stringify(data)!==src.slice(i,j)||!values.every(Number.isSafeInteger))throw Error('Unexpected MoonSamples format');
    const buf=Buffer.alloc(5*values.length);
    // Group each of the six position/velocity components before splitting byte planes.
    if(values.length%6)throw Error('Incomplete state vector');
    values.forEach((v,k)=>buf.writeIntLE(v,5*((k%6)*(values.length/6)+Math.floor(k/6)),5));
    const planes=buf.map((_,k)=>buf[5*(k%values.length)+Math.floor(k/values.length)]);
    assets['/'+name]=[types.js,gzipSync(planes,{level:9}).toString('base64'),false,
      [src.slice(0,i),rows.map(([key,v])=>[key,v.length]),src.slice(j)]];
    continue;
  }
  // Already encoded spectra and SPICE vectors compress better directly in the Worker archive.
  const direct=['afs-fleet-data.js','afs-nac-data.js'].includes(name)||name==='afs-spice-week.js'||name==='afs-spice-index.js'||name.startsWith('noise/');
  assets['/'+name]=direct?[types[name.split('.').at(-1)],bytes.toString('utf8'),true]:
    [types[name.split('.').at(-1)],gzipSync(bytes,{level:9}).toString('base64')];
}
fs.mkdirSync('dist/server',{recursive:true});
if(fs.existsSync('.openai/hosting.json')){
  fs.mkdirSync('dist/.openai',{recursive:true});
  fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
}
const worker=fs.readFileSync('server/worker.mjs','utf8').replace("import {liveProjects} from './live.mjs';",()=>fs.readFileSync('server/live.mjs','utf8').replace('export async function liveProjects','async function liveProjects'))
  .replace("import {notifications} from './notifications.mjs';",()=>fs.readFileSync('server/notifications.mjs','utf8').replace('export function notifications','function notifications'));
fs.writeFileSync('dist/server/index.js',worker+'\nconst multidayFiles='+JSON.stringify(['multiday','joint-orbits','segmented','adaptive'].flatMap(name=>JSON.parse(fs.readFileSync('dist/'+name+'.json','utf8')).files))+';\nconst surveyData='+fs.readFileSync('dist/grail-manifest.json','utf8')+';\nconst flightFiles='+fs.readFileSync('server/flight.json','utf8')+';\nconst corridorFiles='+JSON.stringify(corridorFiles)+';\nconst polarReferences='+fs.readFileSync('dist/polar-reference.json','utf8')+';\nconst polarCatalog='+fs.readFileSync('server/polar.json','utf8')+';\nconst kernelNames='+JSON.stringify(kernels)+';\nconst assets='+JSON.stringify(assets)+';\n');
console.log('Built research Worker with',Object.keys(assets).length,'assets.');

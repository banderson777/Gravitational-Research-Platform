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
    assets['/'+name]=[types.json,gzipSync(raw,{level:9}).toString('base64'),false,null,[src.slice(0,i),raw.length,src.slice(i+data.length)]];
    continue;
  }
  // Lossless binary envelopes preserve all separators and base64 padding.
  if(name==='afs-dem128.js'||name==='afs-terrain-data.js'||name==='afs-spice-week.js'){
    const src=bytes.toString(),parts=src.split(/([A-Za-z0-9+/]{2048,}={0,2})/),tiles=[];
    for(let i=1;i<parts.length;i+=2){
      const tile=Buffer.from(parts[i],'base64');
      if(tile.toString('base64')!==parts[i])throw Error('Unexpected binary encoding');
      tiles.push(tile);
      parts[i]=tile.length;
    }
    if(!tiles.length)throw Error('Missing binary data');
    let raw=Buffer.concat(tiles);
    // Group the corresponding bytes of successive SPICE vectors.
    const stride=name==='afs-spice-week.js'?24:0;
    if(stride){
      const count=raw.length/stride;
      if(!Number.isInteger(count))throw Error('Incomplete SPICE vector');
      raw=raw.map((_,i)=>raw[stride*(i%count)+Math.floor(i/count)]);
    }
    assets['/'+name]=[types.js,gzipSync(raw,{level:9}).toString('base64'),false,null,parts,null,stride];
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
  // Store integer planetary coefficients by Chebyshev degree and byte plane.
  // The Worker restores the original script byte-for-byte, including its wrapper.
  if(name==='mission-data.js'){
    const src=bytes.toString(),start=src.indexOf('{'),end=src.lastIndexOf('}')+1;
    const data=JSON.parse(src.slice(start,end)),buffers=[];
    if(JSON.stringify(data)!==src.slice(start,end))throw Error('Unexpected mission data format');
    for(const row of Object.values(data.planets)){
      const [,degree,,values]=row,n=values.length,count=n/degree;
      if(!Number.isInteger(count)||!values.every(Number.isSafeInteger))throw Error('Invalid ephemeris');
      const buf=Buffer.alloc(5*n);
      values.forEach((v,i)=>buf.writeIntLE(v,5*((i%degree)*count+Math.floor(i/degree)),5));
      buffers.push(buf.map((_,i)=>buf[5*(i%n)+Math.floor(i/n)]));
      row[3]=n;
    }
    const header=Buffer.from(JSON.stringify([src.slice(0,start),data,src.slice(end)]));
    assets['/'+name]=[types.js,gzipSync(Buffer.concat([header,...buffers]),{level:9}).toString('base64'),false,null,null,header.length];
    continue;
  }
  // Already encoded spectra and SPICE vectors compress better directly in the Worker archive.
  const direct=['afs-fleet-data.js','afs-nac-data.js'].includes(name)||name==='afs-spice-index.js'||name.startsWith('noise/');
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

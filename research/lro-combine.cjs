'use strict';
const fs=require('node:fs'),path=require('node:path'),hash=require('node:crypto');
const {sources,...data}=JSON.parse(fs.readFileSync(path.join(process.argv[2],'combined.json')));
const manifest=JSON.stringify(sources,null,2)+'\n';
fs.writeFileSync('research/lro-surface-sources.json',manifest);
data.manifest_sha256=hash.createHash('sha256').update(manifest).digest('hex');
fs.writeFileSync('dist/lro-surface-data.js',"'use strict';\nconst LROSurfaceData="+JSON.stringify(data)+";\nif(typeof module==='object')module.exports=LROSurfaceData;\n");

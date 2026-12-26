'use strict';
importScripts('gravity-data.js','gravity.js','astronomy.browser.min.js','lunar.js?v=81','afs-fleet.js','afs-reference.js',
 'afs-mission.js','afs-grail-data.js','afs-spice-index.js','afs-spice.js','afs-space.js?v=84','afs-ranging.js?v=88','afs-reality.js?v=84','afs-corrections.js?v=88');
let LRODaily;
onmessage=async({data})=>{
 try{
  if(data.continuous)importScripts('lro-reference.js?v=88','lro-continuous.js?v=89','lro-events.js?v=89','lro-gradients.js?v=89');
  if(data.surface||data.continuous)importScripts('lro-validation.js?v=85','lro-campaign.js?v=86','lro-surface.js?v=87','lro-surface-data.js?v=87');
  if(data.campaign){
   importScripts('lro-validation.js?v=85','lro-campaign.js?v=86','lro-campaign-data.js?v=86');
   const response=await fetch('lro-daily.json?v=86');
   if(!response.ok)throw Error('Could not load the daily AFS comparison.');
   LRODaily=await response.json();
  }
  if(data.validation)importScripts('lro-validation.js?v=85','lro-rss-data.js?v=85');
  const result=await AFSCorrections.run(data,progress=>postMessage({progress}));
  postMessage({result});
 }catch(e){postMessage({error:e.message});}
};

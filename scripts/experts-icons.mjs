// Export all sizes from the same X. Its paths use the original 1080 px brand artwork's coordinates.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import sharp from 'sharp';

const source=await readFile(new URL('../portal/icon.svg',import.meta.url),'utf8');
const destination=new URL('../portal/icons/',import.meta.url);
await mkdir(destination,{recursive:true});
const mark=Buffer.from(source);
const badge=Buffer.from(source.replace(/fill="[^"]*"/g,'fill="#fff"'));
async function exportIcon(name,size,scale=1,art=mark) {
 const pixels=Math.round(size*scale);
 const factor=size<128?6:size<1024?2:1;
 const input=sharp(art,{density:Math.ceil(72*pixels*factor/548)}).resize(pixels,pixels);
 const output=pixels===size?input:sharp({
  create:{width:size,height:size,channels:3,background:'#050a0e'}
 }).composite([{input:await input.png().toBuffer(),gravity:'center'}]).removeAlpha();
 await writeFile(new URL(name+'.png',destination),await output.png({compressionLevel:9}).toBuffer());
}

await exportIcon('experts-x-4096',4096);
await exportIcon('experts-favicon-32',32);
await exportIcon('experts-badge-96',96,1,badge);
for(const size of [180,192,512])await exportIcon('experts-'+size,size,.73);
// Farthest corner of the X must fit inside the 40% safe radius on Android.
await exportIcon('experts-maskable-512',512,.595);

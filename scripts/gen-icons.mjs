#!/usr/bin/env node
// gen-icons.mjs — P2-5: generate the PWA icons programmatically (the task brief: "if an asset is
// needed and unavailable, generate a simple placeholder programmatically and note it rather than
// blocking"). Zero dependencies: a minimal PNG encoder on top of node:zlib. The icon is a gold
// dungeon-gem diamond on the game's dark background — deliberately geometric so it stays legible
// at 48px and survives monochrome masking. Re-run any time:  node scripts/gen-icons.mjs
import {deflateSync} from 'node:zlib';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';

const ROOT=join(dirname(fileURLToPath(import.meta.url)),'..');
const OUT=join(ROOT,'assets','pwa');
mkdirSync(OUT,{recursive:true});

// ---- minimal PNG encoder (RGBA, filter 0) ----
const crcTable=(()=>{const t=new Int32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c;}return t;})();
const crc32=b=>{let c=-1;for(let i=0;i<b.length;i++)c=crcTable[(c^b[i])&0xff]^(c>>>8);return (c^-1)>>>0;};
const chunk=(type,data)=>{const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const td=Buffer.concat([Buffer.from(type),data]);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(td));return Buffer.concat([len,td,crc]);};
function png(w,h,px){ // px: (x,y)=>[r,g,b,a]
  const raw=Buffer.alloc(h*(1+w*4));
  for(let y=0;y<h;y++){raw[y*(1+w*4)]=0;for(let x=0;x<w;x++){const [r,g,b,a]=px(x,y);const o=y*(1+w*4)+1+x*4;raw[o]=r;raw[o+1]=g;raw[o+2]=b;raw[o+3]=a;}}
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6; // 8-bit RGBA
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}

// ---- the icon: dark crypt background, gold border, gold gem diamond with a dark core ----
const BG=[10,6,18],GOLD=[255,216,90],DARK=[26,16,40],GOLD_D=[176,140,40];
function icon(S){
  const c=(S-1)/2, bw=Math.max(2,S*0.045); // border width
  return (x,y)=>{
    const edge=Math.min(x,y,S-1-x,S-1-y);
    if(edge<bw)return [...GOLD,255]; // frame
    const d=Math.abs(x-c)+Math.abs(y-c); // diamond metric
    const R=S*0.34, r=S*0.15;
    if(d<=r)return [...DARK,255]; // gem core (shadow facet)
    if(d<=R)return [...(d>R*0.82?GOLD_D:GOLD),255]; // gem body, darker rim
    return [...BG,255];
  };
}
for(const S of [192,512]){
  writeFileSync(join(OUT,`icon-${S}.png`),png(S,S,icon(S)));
  console.log(`wrote assets/pwa/icon-${S}.png`);
}
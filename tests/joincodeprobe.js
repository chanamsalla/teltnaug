// Empty join code should not render placeholder dots; typing/backspace edits cleanly.
const H={},texts=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctxP,addEventListener:(t,f)=>{H[t]=f;}};
const ctxP=new Proxy({canvas},{get(t,p){if(p==='canvas')return canvas;if(p==='fillText')return(text,x,y)=>texts.push({text:String(text),x,y});if(p==='measureText')return()=>({width:10});if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});return t[p];},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener(){}};global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let rafCb=null,t=0;global.requestAnimationFrame=cb=>{rafCb=cb;return 1;};global.performance={now:()=>t};
let store={};global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
const g=()=>globalThis.__dbg(),n=()=>globalThis.__net(),results=[];
const ok=(label,pass,detail='')=>results.push(`${pass?'PASS':'FAIL'} ${label}${detail?' — '+detail:''}`);
const key=k=>{H.keydown({key:k,preventDefault(){}});H.keyup({key:k,preventDefault(){}});};
const draw=()=>{texts.length=0;t+=16;const cb=rafCb;cb&&cb(t);return texts.filter(x=>x.y===320).map(x=>x.text).join('');};

g().state='title';key('g');key('j');
ok('join-code entry opens',g().state==='netjoin');
n().buf='';
let shown=draw();ok('empty code has no placeholder dots',!shown.includes('.'),`shown=${JSON.stringify(shown)}`);
key('a');shown=draw();ok('typing displays an uppercase code character',n().buf==='A'&&shown==='A',`buffer=${n().buf} shown=${JSON.stringify(shown)}`);
key('b');shown=draw();ok('typing displays spaced code characters',n().buf==='AB'&&shown==='A B',`buffer=${n().buf} shown=${JSON.stringify(shown)}`);
key('Backspace');shown=draw();ok('backspace edits the code',n().buf==='A'&&shown==='A',`buffer=${n().buf} shown=${JSON.stringify(shown)}`);
key('Backspace');shown=draw();ok('backspace clears the code without dots',n().buf===''&&!shown.includes('.'),`buffer=${JSON.stringify(n().buf)} shown=${JSON.stringify(shown)}`);

console.log(results.join('\n'));
console.log(results.every(x=>x.startsWith('PASS'))?'ALL_JOIN_CODE_TESTS_PASS':'JOIN_CODE_TESTS_FAILED');
if(results.some(x=>x.startsWith('FAIL')))process.exitCode=1;

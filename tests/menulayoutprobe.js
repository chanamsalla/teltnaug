// Track menu text bounds and ensure labels stay inside the fixed canvas without overlap.
const H={}, calls=[];
const canvas={width:960,height:624,style:{},getContext:()=>ctx,addEventListener:(t,f)=>{H[t]=f;}};
const ctx=new Proxy({canvas},{get(t,p){
  if(p==='canvas')return canvas;
  if(p==='measureText')return text=>({width:String(text).length*10});
  if(p==='fillText')return (text,x,y)=>{
    const m=/([\d.]+)px/.exec(t.font||'16px');
    calls.push({text:String(text),x,y,size:m?Number(m[1]):16,align:t.textAlign||'left'});
  };
  if(!(p in t))t[p]=(...a)=>({addColorStop(){},width:10});
  return t[p];
},set(t,p,v){t[p]=v;return true;}});
global.document={getElementById:()=>canvas,addEventListener:(t,f)=>{H[t]=f;}};
global.window=global;global.addEventListener=(t,f)=>{H[t]=f;};
let raf=null;global.requestAnimationFrame=cb=>{raf=cb;return 1;};
const store={};
global.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
require('./teltnaug.js');
let time=0;
const frame=()=>{calls.length=0;time+=16;raf(time);return calls.map(c=>({...c}));};
const g=()=>globalThis.__dbg();
const results=[];
const ok=(name,condition,detail='')=>results.push((condition?'PASS':'FAIL')+' '+name+(detail?' — '+detail:''));
function bounds(t){
  const width=t.text.length*t.size*0.6;
  const left=t.align==='center'?t.x-width/2:t.align==='right'?t.x-width:t.x;
  return {left,right:left+width,top:t.y-t.size*.8,bottom:t.y+t.size*.2};
}
function issues(texts){
  const unique=[...new Map(texts.map(t=>[t.text+'|'+t.x+'|'+t.y,t])).values()];
  const errors=[];
  for(const t of unique){const b=bounds(t);if(b.left<0||b.right>canvas.width||b.top<0||b.bottom>canvas.height)errors.push('outside canvas: '+JSON.stringify(t));}
  for(let i=0;i<unique.length;i++)for(let j=i+1;j<unique.length;j++){
    const a=unique[i],b=unique[j],aa=bounds(a),bb=bounds(b);
    if(a.text===b.text&&Math.abs(a.x-b.x)<=6&&Math.abs(a.y-b.y)<=6)continue; // title drop shadow
    if(aa.left<bb.right&&bb.left<aa.right&&aa.top<bb.bottom&&bb.top<aa.bottom)errors.push('overlap: '+a.text+' / '+b.text);
  }
  return errors;
}
function checkScreen(name,state,setup=()=>{}){
  g().state=state;setup();const errs=issues(frame());
  ok(name+' labels fit and do not overlap',errs.length===0,errs.slice(0,3).join('; '));
}

H.keydown({key:'1',preventDefault(){}});frame();
H.keyup({key:'1',preventDefault(){}});

checkScreen('title', 'title');
checkScreen('title with player two armed','title',()=>{g().pendingP2=true;});
checkScreen('title with network warning','title',()=>{globalThis.__net().err='connection lost — try again';});
const d=new Date(), pad=n=>String(n).padStart(2,'0');
store.teltnaug_daily_v1=JSON.stringify({d:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),rows:[{n:'AAA',s:100,l:1,c:0}],streak:1,last:''});
checkScreen('title with daily score summary','title',()=>{g().pendingP2=false;});
checkScreen('options','opts',()=>{g().optSel=0;});
checkScreen('online co-op menu','netmenu');
checkScreen('online co-op class selection','netpick');
checkScreen('score entry','entry',()=>{g().pending={score:1234,level:2,cls:0,coop:false};g().entry={chars:[0,1,2],pos:1};});
checkScreen('co-op player two score entry','entry',()=>{g().pending={score:1234,level:2,cls:0,cls2:4,coop:true};g().entry={chars:[0,1,2],pos:1,player:1};});
checkScreen('pause menu','play',()=>{const G=g();G.paused=true;G.pauseMenu=0;}); // P1-1: rows + title + hint stay inside the canvas, clear of each other
checkScreen('pause menu (online rows)','play',()=>{const G=g();G.paused=true;G.pauseMenu=1;globalThis.__net().peerV=1;});

console.log(results.join('\n'));
console.log(results.every(r=>r.startsWith('PASS'))?'ALL_MENU_LAYOUT_TESTS_PASS':'MENU_LAYOUT_TESTS_FAILED');

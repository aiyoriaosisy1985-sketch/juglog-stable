/* Stage24 F-001/F-002: read-only recorded grape analysis. */
(function(root){'use strict';
function build(snap){
 if(!snap?.ok||!snap.session||!Array.isArray(snap.events))return {ok:false,reason:'実戦を選択してください。'};
 const s=snap.session,ev=snap.events,confirmed=new Set(ev.filter(e=>e.type==='BONUS_REVIEW_CONFIRMED').map(e=>e.bonusId));
 let g=0,grape=0,measured=0,bb=0,rb=0,ig=0,ir=0,im=0,tail=0,blocked=false,uncertain=false,intervalUncertain=false,lastSeq=0;
 const points=[],rows=[];
 const rate=(games,count,valid)=>valid&&games>0&&count>0?games/count:null;
 function point(){
  if(g<=0)return;
  const p={g,grape,rate:rate(g,grape,measured===g&&!uncertain&&tail===0&&grape<=g&&ir<=ig)};
  if(points.at(-1)?.g===g)points[points.length-1]=p;else points.push(p);
 }
 function finish(type){
  const incomplete=im!==ig||intervalUncertain||tail>0||ir>ig;
  if(ir>ig)uncertain=true;
  rows.push({type,g:ig,grape:ir,rate:rate(ig,ir,!incomplete),incomplete});
  ig=ir=im=tail=0;intervalUncertain=false;
 }
 for(const e of ev){
  if(e.sessionId!==s.id||!Number.isSafeInteger(e.sequence)||e.sequence<=lastSeq)return {ok:false,reason:'記録順序を確認できません。'};
  lastSeq=e.sequence;
  switch(e.type){
   case 'GAMES_RECORDED':
    if(!Number.isSafeInteger(e.delta)||e.delta<=0||blocked)return {ok:false,reason:'通常時Gの記録を確認できません。'};
    g+=e.delta;ig+=e.delta;if(e.measuredBoth){measured+=e.delta;im+=e.delta;}tail=0;point();break;
   case 'GRAPE_COUNTED':
    if(blocked)return {ok:false,reason:'ボーナス消化中の小役記録を確認してください。'};
    grape++;ir++;tail++;break;
   case 'BONUS_AWARDED': {
    if(blocked)return {ok:false,reason:'当選区間を確認できません。'};
    const valid=!e.pendingReview||confirmed.has(e.bonusId);
    if(!valid){intervalUncertain=true;uncertain=true;}
    if(valid){if(e.bonusType==='BB')bb++;else if(e.bonusType==='RB')rb++;else return {ok:false,reason:'当選種別不明'};}
    // A saved G checkpoint is a record-time estimate, not a per-spin observation.
    // Confirmed bonus closes the recorded interval even when fruit was entered after G.
    // No individual fruit position is inferred. Impossible counts stay unverified.
    if(valid&&ig>0&&ir<=ig)tail=0;
    else if(tail>0){intervalUncertain=true;uncertain=true;}
    if(ir>ig){intervalUncertain=true;uncertain=true;}
    point();finish(valid?e.bonusType:'保留当選');blocked=true;break;}
   case 'BONUS_COMPLETED': blocked=false;break;
   case 'SESSION_PAUSED':
   case 'SEGMENT_STARTED':
    if(ig||ir){if(tail){intervalUncertain=true;uncertain=true;}finish('中断区間');}
    break;
  }
 }
 if(g!==s.personalG||grape!==s.grape||measured!==s.measuredG||bb!==s.bb||rb!==s.rb)return {ok:false,reason:'保存済み集計と一致しないため表示を停止しました。'};
 const currentIncomplete=im!==ig||intervalUncertain||tail>0||ir>ig;
 const current={type:blocked?'消化待ち':'未当選',g:ig,grape:ir,rate:rate(ig,ir,!currentIncomplete),incomplete:currentIncomplete};
 if(!blocked||ig||ir)rows.push(current);
 return {ok:true,g,grape,measured,tail,points,rows,rate:rate(g,grape,measured===g&&!s.hasUnmeasuredG&&!uncertain&&tail===0&&grape<=g&&ir<=ig)};
}
// Stage25 Q12-1: preserve all finite recorded rates, with a visibly marked focus scale.
function grapeAxis(points){
 let min=Infinity,max=-Infinity;
 for(const p of points)if(Number.isFinite(p.rate)&&p.rate>0){min=Math.min(min,p.rate);max=Math.max(max,p.rate);}
 if(!Number.isFinite(min))return null;
 const lo=min<5?Math.max(0,min-.25):5,hi=max>7?max+.25:7;
 const low=lo<5,high=hi>7,top=25,bottom=345,h=320;
 const a=top+(low?h*.1:0),b=bottom-(high?h*.1:0);
 const y=n=>n<5?top+(n-lo)/(5-lo)*(a-top):n>7?b+(n-7)/(hi-7)*(bottom-b):a+(n-5)/2*(b-a);
 const ticks=[5,5.5,6,6.5,7],minorTicks=[5.6,5.7,5.8,5.9,6.1,6.2];
 return {lo,hi,low,high,top,bottom,a,b,y,ticks,minorTicks};
}
function nearestRecordedPoint(points,g){
 if(!points.length||!Number.isFinite(g))return null;
 let l=0,h=points.length;
 while(l<h){const m=(l+h)>>>1;if(points[m].g<g)l=m+1;else h=m;}
 if(l===0)return points[0];if(l===points.length)return points.at(-1);
 return g-points[l-1].g<=points[l].g-g?points[l-1]:points[l];
}
root.Stage24Grape=Object.freeze({build,grapeAxis,nearestRecordedPoint});
if(typeof document==='undefined')return;
const panel=document.getElementById('panel-graph'),area=document.getElementById('stage24-grape-area'),frame=document.getElementById('p31-frame');if(!panel||!area||!frame)return;
const mode={value:'net'},buttons=[...document.querySelectorAll('[data-stage24-graph-mode]')],host=document.getElementById('stage24-grape-content');
const otherIds=['p8-estimated-net','stage12-bonus-timeline','p8-net-graph'];
let lastApi=null,lastRev=null,result=null,page=0;
const ns='http://www.w3.org/2000/svg',fmt=n=>n===null?'—':'1/'+n.toFixed(2);
function el(tag,txt,parent){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(parent)parent.append(e);return e;}
function render(){
 host.replaceChildren();if(!result?.ok){el('p',result?.reason||'実戦データを読み込み中',host);return;}
 const r=result;
 if(mode.value==='grape'){
  el('h2','累計ぶどう確率推移',host).className='section-title';el('p','本人 '+r.g.toLocaleString()+'G ／ ぶどう '+r.grape+'回 ／ '+fmt(r.rate),host);
  if(r.tail)el('p','G未確定のぶどう '+r.tail+'回（確率未確定）',host);
  const all=r.points,valid=all.filter(p=>p.rate!==null);
  if(!valid.length){el('p','表示できる確定実測点がありません。',host);return;}
  const wide=window.matchMedia('(orientation:landscape) and (min-width:640px)').matches,right=wide?706:326;
  const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',wide?'0 0 720 380':'0 0 340 380');svg.setAttribute('width','100%');svg.setAttribute('role','img');svg.setAttribute('aria-label','本人Gに対する記録時点の累計ぶどう確率');
  const add=(tag,attrs,txt)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(txt!==undefined)e.textContent=txt;svg.append(e);return e;};
  const axis=grapeAxis(valid),x=n=>48+n/Math.max(1,r.g)*(right-48),y=axis.y;
  for(const [enabled,start,end] of [[axis.low,axis.top,axis.a],[axis.high,axis.b,axis.bottom]])if(enabled){
   add('rect',{x:48,y:start,width:right-48,height:end-start,fill:'currentColor',opacity:.055});
   add('text',{x:right-3,y:(start+end)/2+3,'text-anchor':'end','font-size':9,fill:'currentColor',opacity:.8},'圧縮');
  }
  for(const n of axis.minorTicks){add('line',{x1:48,x2:right,y1:y(n),y2:y(n),stroke:'currentColor',opacity:.16,'stroke-dasharray':'2 3'});add('text',{x:44,y:y(n)+3,'text-anchor':'end','font-size':9,fill:'currentColor',opacity:.8},'1/'+n.toFixed(1));}
  for(const n of axis.ticks){const boundary=n===5&&axis.low||n===7&&axis.high;add('line',{x1:48,x2:right,y1:y(n),y2:y(n),stroke:'currentColor',opacity:boundary?.5:.18,'stroke-dasharray':boundary?'3 3':'none'});add('text',{x:44,y:y(n)+3,'text-anchor':'end','font-size':10,fill:'currentColor'},'1/'+n.toFixed(1));}
  if(axis.low)add('text',{x:44,y:axis.top+3,'text-anchor':'end','font-size':9,fill:'currentColor'},'1/'+axis.lo.toFixed(2));
  if(axis.high)add('text',{x:44,y:axis.bottom+3,'text-anchor':'end','font-size':9,fill:'currentColor'},'1/'+axis.hi.toFixed(2));
  for(const n of [0,Math.round(r.g/2),r.g])add('text',{x:x(n),y:365,'text-anchor':n===0?'start':n===r.g?'end':'middle','font-size':10,fill:'currentColor'},n+'G');
  // Bounded rendering; keep exact calculation and break lines at missing points.
  const stride=Math.max(1,Math.ceil(all.length/600));let d='',open=false;
  all.forEach((p,i)=>{if(p.rate===null){open=false;return;}if(i%stride!==0&&i!==all.length-1&&open)return;d+=(open?'L':'M')+x(p.g)+' '+y(p.rate);open=true;});
  add('path',{d,fill:'none',stroke:'#48b78e','stroke-width':2});const last=valid.at(-1);add('circle',{cx:x(last.g),cy:y(last.rate),r:3,fill:'#48b78e'});host.append(svg);
  // Q12-2: use recorded checkpoints, never interpolate or mutate records.
  const guide=add('line',{x1:48,x2:48,y1:axis.top,y2:axis.bottom,stroke:'currentColor',opacity:.65,'stroke-dasharray':'4 3',visibility:'hidden','pointer-events':'none'});
  const dot=add('circle',{cx:48,cy:axis.top,r:4,fill:'#48b78e',stroke:'currentColor','stroke-width':1,visibility:'hidden','pointer-events':'none'});
  const tip=el('p','グラフをタッチすると記録値を確認できます。',host);tip.setAttribute('aria-live','off');tip.style.cssText='box-sizing:border-box;height:4em;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;align-content:center;gap:0 .5em;margin:4px 0;padding:4px;border:1px solid currentColor;border-radius:8px;font-size:13px;line-height:1.3;';host.insertBefore(tip,svg);
  const hit=add('rect',{x:48,y:axis.top,width:right-48,height:axis.bottom-axis.top,fill:'transparent',style:'touch-action:pan-y;cursor:crosshair'});
  let activePointer=null,startX=0,startY=0,moved=false,selected=null,marginPointer=null;
  function clear(){selected=null;guide.setAttribute('visibility','hidden');dot.setAttribute('visibility','hidden');tip.textContent='グラフをタッチすると記録値を確認できます。';}
  function show(p){if(!p)return;selected=p;const px=x(p.g);guide.setAttribute('x1',px);guide.setAttribute('x2',px);guide.setAttribute('visibility','visible');dot.setAttribute('cx',px);dot.setAttribute('cy',y(p.rate));dot.setAttribute('visibility','visible');tip.replaceChildren();const summary=document.createElement('span');summary.textContent=p.g.toLocaleString()+'G ／ ぶどう '+p.grape.toLocaleString()+'回 ／ ';const rate=document.createElement('strong');rate.textContent=fmt(p.rate);rate.style.fontSize='1.3em';tip.append(summary,rate);}
  function at(e){const matrix=svg.getScreenCTM();if(!matrix)return null;const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;let local;try{local=pt.matrixTransform(matrix.inverse());}catch(_e){return null;}return nearestRecordedPoint(valid,Math.max(0,Math.min(r.g,(local.x-48)/(right-48)*r.g)));}
  hit.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;activePointer=e.pointerId;startX=e.clientX;startY=e.clientY;moved=false;});
  hit.addEventListener('pointermove',e=>{if(e.pointerId!==activePointer)return;const dx=Math.abs(e.clientX-startX),dy=Math.abs(e.clientY-startY);if(!moved&&dx<5&&dy<5)return;if(!moved&&dy>dx){activePointer=null;return;}moved=true;try{hit.setPointerCapture(e.pointerId);}catch(_e){}show(at(e));});
  hit.addEventListener('pointerup',e=>{if(e.pointerId!==activePointer)return;activePointer=null;const p=at(e);if(!moved&&selected&&p&&(selected.g===p.g||Math.abs(e.clientX-selectedScreenX())<=12))clear();else show(p);});
  hit.addEventListener('pointercancel',()=>{activePointer=null;});
  hit.addEventListener('lostpointercapture',()=>{activePointer=null;});
  function selectedScreenX(){if(!selected)return Infinity;const m=svg.getScreenCTM();if(!m)return Infinity;const p=svg.createSVGPoint();p.x=x(selected.g);p.y=y(selected.rate);return p.matrixTransform(m).x;}
  // Capture taps on all SVG margins, including unpainted areas.
  svg.style.touchAction='pan-y';
  const margin= document.createElementNS(ns,'rect');margin.setAttribute('x','0');margin.setAttribute('y','0');margin.setAttribute('width',String(wide?720:340));margin.setAttribute('height','380');margin.setAttribute('fill','transparent');margin.setAttribute('pointer-events','all');svg.insertBefore(margin,svg.firstChild);
  svg.addEventListener('pointerdown',e=>{if(e.target!==hit&&e.isPrimary&&e.button===0)marginPointer={id:e.pointerId,x:e.clientX,y:e.clientY};});
  svg.addEventListener('pointerup',e=>{const m=marginPointer;marginPointer=null;if(m&&m.id===e.pointerId&&Math.abs(e.clientX-m.x)<8&&Math.abs(e.clientY-m.y)<8)clear();});
  svg.addEventListener('pointercancel',()=>{marginPointer=null;});
  // Explicit native HTML button: independent of SVG pointer delivery.
  const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='表示解除';dismiss.style.cssText='display:block;margin:4px 0 6px auto;min-height:40px;padding:6px 14px;touch-action:manipulation;';
  dismiss.setAttribute('aria-label','選択地点の数値表示を解除');host.insertBefore(dismiss,svg);
  dismiss.addEventListener('click',()=>{activePointer=null;marginPointer=null;clear();});
  tip.addEventListener('click',clear);
  el('p','縦軸：1/5.0～1/7.0を重点表示（5.6～6.2は0.1刻み）。範囲外は圧縮表示（等間隔ではありません）。',host);
  el('p','G入力・当選確定時点の記録値です。個々の成立Gは推定しません。未実測・未確定Gは補完しません。',host);
 }else{
  el('h2','当選間ぶどう確率',host).className='section-title';el('p','本人累計 '+r.g+'G ／ '+r.grape+'回 ／ '+fmt(r.rate),host);
  const table=el('table',undefined,host);table.style.width='100%';table.style.borderCollapse='collapse';
  const tr=el('tr',undefined,el('thead',undefined,table));for(const label of ['当選','区間G','ぶどう','確率'])el('th',label,tr);
  const body=el('tbody',undefined,table),size=100,max=Math.max(0,Math.ceil(r.rows.length/size)-1);page=Math.min(page,max);
  for(const row of r.rows.slice(page*size,(page+1)*size)){const t=el('tr',undefined,body);for(const value of [row.type,row.g+'G',row.grape+'回',fmt(row.rate)]){const td=el('td',value,t);td.style.textAlign='center';td.style.padding='6px 1px';td.style.borderBottom='1px solid var(--line, #61786d)';if(value===row.type&&['BB','RB'].includes(row.type)){td.className=row.type==='BB'?'stage24-bb-label':'stage24-rb-label';}}if(row.incomplete)t.title='未実測または未確定';}
  if(max){const prev=el('button','前へ',host);prev.disabled=page===0;prev.onclick=()=>{page--;render();};el('span',' '+(page+1)+' / '+(max+1)+' ',host);const next=el('button','次へ',host);next.disabled=page===max;next.onclick=()=>{page++;render();};}
  el('p','—：未実測・未確定・ぶどう0回。中断区間と現在の未当選区間は別表示。',host);
 }
}
function update(force=false){
 if(document.hidden||panel.hidden||mode.value==='net')return;
 try{const api=frame.contentWindow?.__p8ViewsApi,rev=api?.revision?.();if(!force&&rev&&api===lastApi&&rev===lastRev)return;
 result=build(api?.snapshot?.());lastApi=api;lastRev=rev;render();
 }catch(_e){result={ok:false,reason:'分析データを確認できません。'};render();}
}
function select(){
 const net=mode.value==='net';area.hidden=net;for(const id of otherIds){const node=document.getElementById(id);if(node)node.hidden=!net;}
 for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.stage24GraphMode===mode.value));
 page=0;panel.dispatchEvent(new Event('stage24graphmodechange'));update(true);
}
for(const btn of buttons)btn.addEventListener('click',()=>{mode.value=btn.dataset.stage24GraphMode;select();});
if(typeof MutationObserver==='function')new MutationObserver(()=>update()).observe(panel,{attributes:true,attributeFilter:['hidden']});
frame.addEventListener('load',()=>{lastApi=lastRev=null;update(true);});document.addEventListener('visibilitychange',()=>update());window.matchMedia('(orientation:landscape) and (min-width:640px)').addEventListener('change',()=>{if(!document.hidden&&!panel.hidden&&mode.value==='grape'&&result)render();});setInterval(update,1400);select();
})(typeof window!=='undefined'?window:globalThis);

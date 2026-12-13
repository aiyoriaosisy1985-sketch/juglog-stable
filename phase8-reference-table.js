/* Stage13 Fix2f: machine-specific cherry column label; reference-only cherry never used for inference. */
(function(root){'use strict';
function init(){
 const select=document.getElementById('p8-ref-machine');
 const rowsEl=document.getElementById('p8-ref-rows');
 const noteEl=document.getElementById('p8-ref-notice');
 const sourceEl=document.getElementById('p8-ref-source');
 const cherryHeader=document.getElementById('p8-ref-cherry-heading');
 if(!select||!rowsEl||!noteEl||!sourceEl||!cherryHeader)return;
 const machines=root.P8MachineEstimator?.models;
 const refs=root.JGLStage13References;
 if(!machines||!refs){noteEl.textContent='機種データを読み込めませんでした。';return;}
 const entries=Object.entries(machines);
 const viIndex=entries.findIndex(([id])=>id==='myjuggler-vi');
 if(viIndex>0)entries.unshift(entries.splice(viIndex,1)[0]);
 for(const [id,m] of entries){
  const option=document.createElement('option');option.value=id;option.textContent=m.label;select.appendChild(option);
 }
 function cell(tr,value){const el=document.createElement('td');el.textContent=value;tr.appendChild(el);}
 const fmt=(v)=>Number.isFinite(v)&&v>1?'1/'+Number(v).toFixed(3).replace(/0+$/,'').replace(/\.$/,''):'—';
 function render(){
  const model=machines[select.value];if(!model)return;
  const ref=refs.get(select.value);
  const grape=Array.isArray(ref?.grape)&&ref.grape.length===6?ref.grape:null;
  const cherry=Array.isArray(ref?.nonOverlapCherry)&&ref.nonOverlapCherry.length===6?ref.nonOverlapCherry:null;
  const general=Array.isArray(ref?.generalCherry)&&ref.generalCherry.length===6?ref.generalCherry:null;
  const shownCherry=cherry||general;
  cherryHeader.textContent=cherry?'非重複チェリー':general?'参考チェリー':'チェリー';
  rowsEl.replaceChildren();
  model.rows.forEach((r,i)=>{
   const tr=document.createElement('tr');const th=document.createElement('th');th.scope='row';th.textContent=String(r.setting);tr.appendChild(th);
   cell(tr,fmt(r.bb));cell(tr,fmt(r.rb));cell(tr,grape?fmt(grape[i]):'—');cell(tr,shownCherry?fmt(shownCherry[i]):'—');rowsEl.appendChild(tr);
  });
  noteEl.textContent=!ref?'この機種の小役参考値は未登録です。':
   !cherry&&general?'参考チェリーはガリぞう氏の参考確率です。非重複とは確認できていないため、設定推測には使用しません。':
   !cherry?'非重複チェリー：—（ガリぞう氏の機種別・非重複値を未確認）。設定推測には使用しません。':
   ref.status==='borrowed-myjuggler-v'?'非重複チェリーはガリぞう氏のマイジャグラーⅤの数値をⅥへ暫定流用しています。Ⅵ独自値ではありません。':
   '非重複チェリーはガリぞう氏の独自調査値です。メーカー公表値ではありません。';
  sourceEl.replaceChildren();
  const bb=document.createElement('span');bb.textContent='BB・RB：北電子の機種別掲載値（公表値）';sourceEl.appendChild(bb);
  if(model.source&&/^https:\/\//.test(model.source)){
   sourceEl.appendChild(document.createTextNode(' '));const a=document.createElement('a');a.href=model.source;a.target='_blank';a.rel='noopener noreferrer';a.textContent='メーカー資料';sourceEl.appendChild(a);
  }
  if(grape){sourceEl.appendChild(document.createTextNode(' ／ ぶどう：既存採用参考値（変更なし）'));}
  if(cherry){sourceEl.appendChild(document.createTextNode(' ／ 非重複チェリー：'+(ref.cherryBasis||'ガリぞう氏の独自調査値'))); if(ref.cherrySource && /^https:\/\//.test(ref.cherrySource)){const a=document.createElement('a');a.href=ref.cherrySource;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' 出典';sourceEl.appendChild(a);}}
  if(general){
    sourceEl.appendChild(document.createTextNode(' ／ '+(ref.generalCherryLabel||'チェリー全体の参考確率')+'（設定推測には不使用）'));
    if(ref.generalCherrySource && /^https:\/\//.test(ref.generalCherrySource)){const a=document.createElement('a');a.href=ref.generalCherrySource;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' 参考出典';sourceEl.appendChild(a);}
  }
 }
 select.addEventListener('change',render);render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof globalThis!=='undefined'?globalThis:this);

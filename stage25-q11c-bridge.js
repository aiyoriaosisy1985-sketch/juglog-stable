(()=>{'use strict';
let qaCandidate=true,qaTrace=null;

// P31 is an internal data engine only. Its legacy display overlay is removed.
const frame=document.getElementById('p31-frame');

 // Stage23 QA diagnostics: only read on explicit request; no polling or writes.
 const stage23UiSamples=new Map();
 function stage23UiRecord(key,elapsed){
  if(!Number.isFinite(elapsed)||elapsed<0||!key)return;
  if(!stage23UiSamples.has(key)&&stage23UiSamples.size>=32)return;
  const values=stage23UiSamples.get(key)||[];values.push(elapsed);if(values.length>100)values.shift();stage23UiSamples.set(key,values);
 }
 function stage23UiStats(){
  return Array.from(stage23UiSamples,([type,values])=>{
   const a=values.slice().sort((x,y)=>x-y),n=a.length;
   return {type,n,median:Math.round((a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2),p95:Math.round(a[Math.ceil(n*.95)-1]),max:Math.round(a[n-1])};
  });
 }
 function stage23PerfReport(d){
  if(!d||!['compact','full'].includes(d.mode))return '診断情報を取得できません。';
  const fields=[['動作モード',d.mode==='compact'?'コンパクト':'全履歴'],['保持イベント数',d.heldEvents],['全イベント数',d.totalEvents],['実戦数',d.sessionCount],['全履歴再取得',d.full],['コンパクト更新',d.compact],['差分更新',d.append],['新規実戦軽量更新',d.creation],['更新合計',d.refreshes],['最終更新時間（ms）',d.lastMs],['最大更新時間（ms）',d.maxMs]];
  const rows=fields.map(([k,v])=>k+'：'+(typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('ja-JP'):typeof v==='string'?v:'—'));
  rows.push('入力権限：'+(d.leaseReason||'権限あり（異常理由なし）'),'軽量読込安全停止：'+(d.readBlocked===true?'あり':d.readBlocked===false?'なし':'未取得'),'停止理由：'+(d.readBlockReason||'なし'));
  const format=items=>items.length?items.map(x=>x.type+'：'+x.n+'回 / 中央 '+x.median+' / P95 '+x.p95+' / 最大 '+x.max).join('\n'):'未計測';
  const labels={'list-unverified':'一覧の整合性未確認','position-changed':'保存位置の変化','scope-audit-unverified':'範囲監査情報未確認','detail-unverified':'実戦詳細の照合不一致','detail-read-error':'実戦詳細の取得失敗','compact-state-changed':'軽量更新中の状態変化','append-readback-unverified':'保存後の差分照合未成立','pending-or-journal':'未保存・未照合操作あり'};
  const reasons=d.fallbackReasons?Object.entries(d.fallbackReasons).map(([k,n])=>(labels[k]||k)+'：'+n+'回').join('\n')||'なし':'未取得';
  return rows.join('\n')+'\n\n全履歴再取得の理由\n'+reasons+'\n\n表側の操作時間（ms）\n'+format(stage23UiStats())+'\n\n内部保存時間（ms）\n'+format(Array.isArray(d.operations)?d.operations:[]);
 }
 function stage23InstallPerfPanel(){
  const panel=document.getElementById('panel-settings');
  if(!panel||document.getElementById('stage23-perf-panel'))return;
  const section=document.createElement('section');section.id='stage23-perf-panel';section.className='section-card';
  const h=document.createElement('h2');h.className='section-title';h.textContent='性能診断（工程23）';
  const note=document.createElement('p');note.className='muted';note.textContent='検証用・読み取り専用。回数はアプリ再読み込みでリセットされます。更新時間は内部更新のみ。表側の操作時間は処理受付からロック解除・同期描画処理まで（確認待ち、画面の実描画は除外）。成功操作の直近100件を集計します。';
  const btn=document.createElement('button');btn.type='button';btn.textContent='性能診断を表示・更新';
  const report=document.createElement('pre');report.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.6;margin:12px 0 0';report.setAttribute('role','status');report.setAttribute('aria-live','polite');report.textContent='未取得';
  btn.addEventListener('click',()=>{try{report.textContent=stage23PerfReport(frame?.contentWindow?.__p8PerfApi?.snapshot());}catch(_e){report.textContent='診断情報を取得できません。';}});
  section.append(h,note,btn,report);panel.append(section);
 }
 stage23InstallPerfPanel();

const status=document.getElementById('p31-connection');
// UI confirmations must be owned by D07F, never triggered through hidden P31 buttons.
const directRoles={grapeBtn:'grape',cherryBtn:'cherry'};
let directPending=false, directUncertain=false;
// If a confirmation crosses an iOS app/background transition, cancel its
// pending write and require a fresh confirmation in the foreground.
let foregroundEpoch=0;
document.addEventListener('visibilitychange',()=>{if(document.hidden)foregroundEpoch++;});
window.addEventListener('pagehide',()=>{foregroundEpoch++;});
window.addEventListener('pageshow',e=>{if(e.persisted)foregroundEpoch++;});
function foregroundUnchanged(epoch){return !document.hidden && foregroundEpoch===epoch;}

// Ver.12.2: asynchronous confirmation with explicit cancellation on backgrounding.
// No persistence write occurs until confirmation succeeds and foregroundEpoch is revalidated.
function v122Confirm(message){
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='v122-confirm';dialog.setAttribute('aria-label','操作内容の確認');
  const body=document.createElement('p');
  if(message&&typeof message==='object'&&message.kind==='bonus-completion'){
   dialog.classList.add('stage14-bonus-confirm');
   const heading=document.createElement('strong');heading.textContent=message.type+'ボーナス終了の確認';
   const caption=document.createElement('span');caption.textContent='遊技台の現在G';caption.className='stage14-modal-caption';
   const count=document.createElement('strong');count.className='stage14-modal-current';count.textContent=Number.isSafeInteger(message.current)?message.current+'G':'未設定';
   const warning=document.createElement('span');warning.textContent='確定すると現在Gが0Gに戻ります。本人累計Gは保持されます。';warning.className='stage14-modal-warning';
   body.append(heading,caption,count,warning);
  }else body.textContent=message;
  const actions=document.createElement('div');actions.className='v122-confirm-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='キャンセル';
  const ok=document.createElement('button');ok.type='button';ok.textContent='OK';
  actions.append(cancel,ok);dialog.append(body,actions);document.body.append(dialog);
  let finished=false;
  const finish=(value)=>{
   if(finished)return;finished=true;
   document.removeEventListener('visibilitychange',hidden);
   window.removeEventListener('pagehide',pagehide);
   try{if(dialog.open)dialog.close();}catch(_e){}
   dialog.remove();resolve(value);
  };
  const hidden=()=>{if(document.hidden)finish(false);};
  const pagehide=()=>finish(false);
  cancel.addEventListener('click',()=>finish(false));ok.addEventListener('click',()=>finish(true));
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',pagehide);
  try{dialog.showModal();}catch(_e){finish(false);}
 });
}

window.__juglogConfirm=v122Confirm;
// Snapshot used by other D07F panels during their own native confirmations.
window.__d07fForegroundToken=()=>foregroundEpoch;
window.__d07fForegroundValid=epoch=>foregroundUnchanged(epoch);

function hasJournal(){try{return !!frame.contentWindow?.__p8ReconcileApi?.journal().blocked;}catch(_e){return true;}}
const directMessage=document.createElement('p');
directMessage.id='p8-direct-status';directMessage.setAttribute('role','status');directMessage.setAttribute('aria-live','polite');
directMessage.textContent='';directMessage.hidden=true;
document.querySelector('[data-p31="grapeBtn"]')?.closest('.button-grid')?.after(directMessage);
function setDirectStatus(message){directMessage.textContent=message;directMessage.hidden=!message;const inline=document.getElementById('stage14-input-feedback');if(inline)inline.textContent=message;}
function updateDirectButtons(){
 let ready=false;
 try{ready=!!frame.contentWindow?.__p8CountApi?.state().ready;}catch(_e){}
 let bonusState;try{bonusState=frame.contentWindow?.__p8CountApi?.bonusActions();}catch(_e){}
 const blocked=!ready||p8WriteBlocked()||!bonusState?.ready||!!bonusState.completion||bonusState.pendingCount>0;
 for(const id of ['p8-games-submit','p8-games','jgl15-keypad-open','p8-quick50','p8-stage14-minus10']){
  const el=document.getElementById(id);if(el)el.disabled=blocked;
 }
 for(const id of ['bbBtn','rbBtn']){const el=document.querySelector(`[data-p31="${id}"]`);if(el)el.disabled=blocked;}
 // Writer leases can become available after the history view was rendered.
 // Refresh the eligibility of visible correction buttons without resetting scroll.
 try{
  const correctionButtons=document.querySelectorAll('.p8-correction-row button[data-stage14-sequence]');
  const qaVisible=stage23HistoryVisible()&&correctionButtons.length>0;
  const qaStart=performance.now();
  const capability=(!qaCandidate||qaVisible)?frame.contentWindow?.__p8CorrectionApi?.entries():null;
  if(qaTrace&&(!qaCandidate||qaVisible)){qaTrace.calls++;qaTrace.ms+=performance.now()-qaStart;}
  (qaCandidate&&!qaVisible?[]:correctionButtons).forEach(btn=>{
   const entry=capability?.entries?.find(e=>String(e.sequence)===btn.dataset.stage14Sequence && e.action===btn.dataset.stage14Action);
   const eligible=!!capability?.ready&&!!entry?.eligible&&!p8WriteBlocked();
   btn.disabled=!eligible;btn.title=entry?.reason||(!capability?.ready?'保存権限の確認中です':'');
   const text=btn.parentElement.querySelector('.stage14-correction-reason');
   if(text){text.textContent=eligible?'':btn.title||'現在は訂正できません';text.hidden=eligible;}
  });
 }catch(_e){}
 document.querySelectorAll('[data-fruit-minus]').forEach(btn=>{btn.disabled=blocked;});
 for(const id of Object.keys(directRoles)){
   const btn=document.querySelector(`[data-p31="${id}"]`);
   if(btn) btn.disabled=blocked;
 }
}

// Stage11: restore the P31 fruit subtraction through the existing, validated correction API.
async function correctLastFruit(role){
 const name=role==='grape'?'ぶどう':'チェリー';
 const expected=name+' +1';
 if(p8WriteBlocked()){setDirectStatus('保存状態を確認してください。現在は訂正できません。');return;}
 let api, snapshot, match;
 try{
  api=frame.contentWindow?.__p8CorrectionApi;
  snapshot=api?.entries();
  if(!snapshot?.ready){setDirectStatus('実戦や入力権限を確認してください。');return;}
  match=snapshot.entries.find(e=>e.action==='cancel'&&e.description===expected);
 }catch(_e){setDirectStatus('訂正機能に接続できません。');return;}
 if(!match){setDirectStatus(name+'に取り消せる記録がありません。');return;}
 if(!match.eligible){setDirectStatus(match.reason||'この記録は訂正できません。');return;}
 const epoch=foregroundEpoch;
 if(!await v122Confirm(name+'の直近の有効な1回を取り消しますか？\n他の入力はそのまま残ります。'))return;
 if(!foregroundUnchanged(epoch)||p8WriteBlocked()){
  setDirectStatus('操作状態が変わりました。保存状態を確認してください。');return;
 }
 const perfStarted=performance.now(),perfKey='訂正'+role;let perfOK=false;directPending=true;updateDirectButtons();setDirectStatus(name+'の訂正を保存中…');
 try{
  let result;
  try{result=await api.apply(match.sequence,'cancel',snapshot.sessionId);}
  catch(_e){result={status:'unknown'};}
  if(result?.status==='saved-and-refreshed'){perfOK=true;setDirectStatus(name+'を1回訂正しました。');}
  else if(result?.status==='rejected')setDirectStatus('訂正できませんでした：'+(result.reason||'対象を確認してください。'));
  else{directUncertain=true;setDirectStatus('保存結果が不明です。再操作せず、記録の照合を行ってください。');}
 }finally{directPending=false;updateDirectButtons();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
}
document.querySelectorAll('[data-fruit-minus]').forEach(btn=>btn.addEventListener('click',()=>{void correctLastFruit(btn.dataset.fruitMinus);}));

async function directCount(role){
 if(p8WriteBlocked()){setDirectStatus("未照合の操作記録があります。保存記録を照合してください。");return;}
 let api;
 try{api=frame.contentWindow?.__p8CountApi; if(!api?.state().ready){setDirectStatus('入力できません。台一覧で実戦の選択と入力状態を確認してください。');return;}}
 catch(_e){setDirectStatus('保存機能に接続できません。再入力せず、接続状態を確認してください。');return;}
 // Candidate5: do not count normal-play roles while an awarded bonus is unfinished.
 // The existing P31 API remains the source of truth; fail closed if its state is unknown.
 let bonusState;
 try{bonusState=api.bonusActions();}catch(_e){}
 if(!bonusState||!bonusState.ready){setDirectStatus('ボーナス状態を確認できません。保存はしていません。');return;}
 if(bonusState.completion||bonusState.pendingCount>0){await showIncompleteBonusWarning();return;}
 const perfStarted=performance.now(),perfKey=role==='grape'?'ぶどう':'チェリー';let perfOK=false;directPending=true;updateDirectButtons();
 try{
   const result=await api.count(role);
   if(result.status==='saved-and-refreshed'){perfOK=true;
     setDirectStatus('');sync();window.__stage12Flash?.(role);
   } else if(result.status==='rejected'){
     setDirectStatus('入力は受け付けられませんでした。実戦画面の状態を確認してください。');
   } else {
     directUncertain=true;setDirectStatus('保存結果が確定できません。再タップせず、下の「保存データを確認」を使ってください。');
   }
 }catch(_e){directUncertain=true;setDirectStatus('保存結果不明。再入力せず、下の「保存データを確認」を使ってください。');}
 finally{directPending=false;updateDirectButtons();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
}
// First D07F-native write flow. P31 still owns acceptance, persistence and replay.
const bonusDialog=document.createElement('dialog');
bonusDialog.id='p8-bonus-dialog';
bonusDialog.setAttribute('aria-label','ボーナス当選の記録');
bonusDialog.innerHTML=`<form method="dialog" class="p8-bonus-form"><h2 id="p8-bonus-heading">ボーナス当選</h2><label for="stage19-award-games">当選ゲーム数</label><button id="stage19-award-games" type="button" aria-haspopup="dialog" aria-controls="jgl15-keypad-dialog">未設定</button><p>数字をタップして修正</p><label for="p8-bonus-trigger">当選契機</label><select id="p8-bonus-trigger"><option value="不明">不明・判別できず</option><option value="単独">単独（確認済み）</option><option value="チェリー重複">チェリー重複（確認済み）</option></select><p>前回のボーナスが終了している場合は、先に「ボーナス終了・0Gに戻す」を押してください。チェリー回数は自動加算されません。</p><div class="p8-bonus-actions"><button value="cancel" type="button" data-p8-cancel>キャンセル</button><button id="p8-bonus-save" type="button">当選を記録</button></div><p id="p8-bonus-feedback" role="status" aria-live="polite"></p></form>`;
document.body.append(bonusDialog);
bonusDialog.querySelector('[data-p8-cancel]').addEventListener('click',()=>{if(!directPending)bonusDialog.close('cancel');});
let bonusType=null, bonusSessionId=null, stage19BonusContext=null, stage19BonusDraft=null;
// Snapshot of the selected session and current position. No writes occur here.
let stage19Diagnostic='OK';
function stage19ReadInput(requireReady=true){
 stage19Diagnostic='OK';
 if(document.hidden){stage19Diagnostic='D01:画面非表示';return null;}
 try{
  const api=frame.contentWindow?.__p8CountApi, session=frame.contentWindow?.__p8SessionApi?.state();
  const position=api?.gamePosition(), bonus=api?.bonusActions();
  if(!session?.selectedId){stage19Diagnostic='D02:実戦未選択';return null;}
  if(session.selectedStatus!=='ACTIVE'){stage19Diagnostic='D03:実戦状態';return null;}
  if(!position){stage19Diagnostic='D04:G数取得不可';return null;}
  if(!bonus){stage19Diagnostic='D05:当選状態取得不可';return null;}
  if(bonus.completion){stage19Diagnostic='D06:未消化あり';return null;}
  if(bonus.pendingCount>0){stage19Diagnostic='D07:保留あり';return null;}
  if(requireReady&&(p8WriteBlocked()||!api?.state().ready||!bonus.ready)){stage19Diagnostic='D08:保存準備未完了';return null;}
  return Object.freeze({sessionId:session.selectedId,current:position.current,personal:position.personal,
   measuredBoth:document.getElementById('p8-measured').checked,epoch:foregroundEpoch,frameDocument:frame.contentDocument});
 }catch(_e){stage19Diagnostic='D09:状態取得例外';return null;}
}
function stage19CaptureInput(){return stage19ReadInput(true);}
function stage19SameData(context){
 const next=stage19ReadInput(false);
 if(!context){stage19Diagnostic='D10:入力情報なし';return false;}
 if(!next)return false;
 if(next.sessionId!==context.sessionId){stage19Diagnostic='D11:実戦ID変更';return false;}
 if(next.current!==context.current){stage19Diagnostic='D12:現在G変更';return false;}
 if(next.personal!==context.personal){stage19Diagnostic='D13:本人G変更';return false;}
 if(next.measuredBoth!==context.measuredBoth){stage19Diagnostic='D14:実測設定変更';return false;}
 if(next.frameDocument!==context.frameDocument){stage19Diagnostic='D15:内部画面変更';return false;}
 return true;
}
function stage19SameInput(context){
 return stage19SameData(context)&&!!stage19ReadInput(true);
}
function stage19DiagnosticText(message,phase){
 return message+'［Fix1-Diag '+phase+' / '+stage19Diagnostic+'］';
}
function stage19ShowDraft(){bonusDialog.querySelector('#stage19-award-games').textContent=stage19BonusDraft===null?'未設定':stage19BonusDraft+' G';}
bonusDialog.querySelector('#stage19-award-games').addEventListener('click',()=>{
 if(!bonusDialog.open||!bonusType||directPending)return;
 const context=stage19BonusContext;
 if(!stage19SameData(context)){bonusDialog.querySelector('#p8-bonus-feedback').textContent=stage19DiagnosticText('実戦・ゲーム数・入力状態が変わりました。入力を開き直してください。','テンキー起動');return;}
 const keypad=window.__stage19Keypad;
 if(!keypad?.open(stage19BonusDraft,(target)=>{
  if(!bonusDialog.open||stage19BonusContext!==context)return;
  if(!stage19SameData(context)){bonusDialog.querySelector('#p8-bonus-feedback').textContent=stage19DiagnosticText('入力状態が変わりました。入力を開き直してください。','テンキー反映');return;}
  stage19BonusDraft=target;stage19ShowDraft();
 }))bonusDialog.querySelector('#p8-bonus-feedback').textContent='テンキーを開けませんでした。';
});
function showBonusForm(type){
 if(p8WriteBlocked()){setDirectStatus('未照合の操作記録があります。保存状態を確認してください。');return;}
 try{if(!frame.contentWindow?.__p8CountApi?.state().ready){setDirectStatus('入力できません。台一覧で実戦の選択と入力状態を確認してください。');return;}}
 catch(_e){setDirectStatus('実戦データの接続状態を確認してください。');return;}
 const context=stage19CaptureInput();
 if(!context){setDirectStatus('実戦・未消化ボーナス・入力状態を確認してください。');return;}
 if(bonusDialog.open)return;
 bonusType=type;
 bonusSessionId=context.sessionId;stage19BonusContext=context;stage19BonusDraft=context.current;stage19ShowDraft();
 bonusDialog.querySelector('#p8-bonus-heading').textContent=type+' 当選';
 bonusDialog.querySelector('#p8-bonus-trigger').value='不明';
 bonusDialog.querySelector('#p8-bonus-feedback').textContent='';
 bonusDialog.showModal();
}
bonusDialog.querySelector('#p8-bonus-save').addEventListener('click',async()=>{
 if(!bonusType||p8WriteBlocked())return;
 // A modal left open across Safari backgrounding or session switching must
 // never write the old choice into a different/current session.
 if(!bonusSessionId||frame.contentWindow?.__p8SessionApi?.state()?.selectedId!==bonusSessionId){
  bonusDialog.querySelector('#p8-bonus-feedback').textContent='操作対象の実戦が変わりました。保存せず入力を開き直してください。';
  return;
 }
 // Preserve the user's draft across backgrounding, but never auto-commit it.
 // A fresh foreground tap confirms the retained values for the same session.
 if(document.hidden){bonusDialog.querySelector('#p8-bonus-feedback').textContent='アプリ復帰後に内容を確認して保存してください。';return;}
 if(!stage19SameData(stage19BonusContext)){
  bonusDialog.querySelector('#p8-bonus-feedback').textContent=stage19DiagnosticText('実戦・ゲーム数・入力状態が変わりました。入力を開き直してください。','当選保存');return;
 }
 if(!Number.isSafeInteger(stage19BonusDraft)||stage19BonusDraft<0||stage19BonusDraft>9999999){
  bonusDialog.querySelector('#p8-bonus-feedback').textContent='当選ゲーム数を入力してください。';return;
 }
 if(!stage19ReadInput(true)){bonusDialog.querySelector('#p8-bonus-feedback').textContent=stage19DiagnosticText('入力権限を確認中です。入力内容は保持しています。保存可能になってから当選を記録してください。','当選保存準備');return;}
 const beforeAction=frame.contentWindow?.__p8CountApi?.bonusActions();
 if(beforeAction?.completion||beforeAction?.pendingCount>0){
  bonusDialog.querySelector('#p8-bonus-feedback').textContent='先に前回のボーナス終了または保留確認を行ってください。';
  return;
 }
 const btn=bonusDialog.querySelector('#p8-bonus-save');
 const feedback=bonusDialog.querySelector('#p8-bonus-feedback');
 const type=bonusType, trigger=bonusDialog.querySelector('#p8-bonus-trigger').value;
 const perfStarted=performance.now(),perfKey=type+'当選';let perfOK=false;directPending=true;btn.disabled=true;updateDirectButtons();feedback.textContent='保存処理中…';
 try{
  const api=frame.contentWindow?.__p8CountApi;
  if(!api?.state().ready){feedback.textContent='入力権限がないため記録できません。';return;}
  if(typeof api.awardBonusAtGames!=='function'){feedback.textContent='工程19の保存機能に接続できません。保存していません。';return;}
  const result=await api.awardBonusAtGames(type,trigger,stage19BonusDraft,stage19BonusContext.measuredBoth,stage19BonusContext.current,stage19BonusContext.sessionId);
  if(result.status==='saved-and-refreshed'){perfOK=true;
   bonusDialog.close();bonusType=null;setDirectStatus('');sync();window.__stage12Flash?.(type);
  }else if(result.status==='rejected'){feedback.textContent=result.reason||'操作を受け付けられませんでした。実戦状態を確認してください。';}
  else {directUncertain=true;feedback.textContent='保存結果を確認できません。再操作しないで保存照合を行ってください。';setDirectStatus(feedback.textContent);}
 }catch(_e){directUncertain=true;feedback.textContent='保存結果不明です。再操作しないでください。';setDirectStatus(feedback.textContent);}
 finally{directPending=false;btn.disabled=false;updateDirectButtons();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
});
bonusDialog.addEventListener('cancel',e=>{if(directPending)e.preventDefault();});
bonusDialog.querySelector('form').addEventListener('submit',e=>{if(directPending)e.preventDefault();});
bonusDialog.addEventListener('close',()=>{if(bonusDialog.open)return;bonusType=null;bonusSessionId=null;stage19BonusContext=null;stage19BonusDraft=null;if(directUncertain){setDirectStatus('保存結果不明。再度BB・RBを押さず保存記録を照合してください。');}});
// Bonus completion and pending review use the authoritative P31 event writer.
// The user confirms in D07F; no hidden P31 button is clicked.
async function stage19FinishOrCancel(action){
 if(p8WriteBlocked()||document.hidden)return;
 let api,target;
 try{api=frame.contentWindow?.__p8CountApi;target=api?.stage19BonusTarget();}catch(_e){}
 if(!target||!api?.state().ready||(action==='cancel'&&!target.canCancel)){setDirectStatus('対象の当選記録・入力状態を確認してください。');return;}
 const epoch=foregroundEpoch;
 if(action==='cancel'&&!await v122Confirm(target.type+'当選を取り消しますか？\nゲーム数はそのまま保持します。'))return;
 if(!foregroundUnchanged(epoch)||p8WriteBlocked())return;
 const perfStarted=performance.now(),perfKey=action==='complete'?'ボーナス終了':'当選取消';let perfOK=false;directPending=true;updateDirectButtons();syncCompletion();setDirectStatus('保存処理中…');
 try{
  const result=await api.stage19FinishOrCancel(action,target);
  if(result.status==='saved-and-refreshed'){perfOK=true;setDirectStatus(action==='complete'?'ボーナス終了・0Gに戻しました。':'当選を取り消しました。ゲーム数は保持されています。');sync();}
  else if(result.status==='rejected'){setDirectStatus(result.reason||'対象が変更されました。');sync();}
  else{directUncertain=true;setDirectStatus('保存結果が不明です。再操作せず保存記録を照合してください。');}
 }catch(_e){directUncertain=true;setDirectStatus('保存結果が不明です。再操作しないでください。');}
 finally{directPending=false;updateDirectButtons();syncCompletion();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
}
async function directBonusAction(action){
 if(action==='complete')return stage19FinishOrCancel('complete');
 if(p8WriteBlocked()){setDirectStatus('未照合の操作記録があります。保存状態を照合してください。');return;}
 let api,info;
 try{api=frame.contentWindow?.__p8CountApi;info=api?.bonusActions();}
 catch(_e){setDirectStatus('実戦データに接続できません。');return;}
 const target=action==='complete'?info?.completion:info?.review;
 if(!info?.ready||!target){setDirectStatus(action==='review'?(info?.reviewReason||'保留を確認できません。実戦状態を確認してください。'):'現在、このボーナス終了操作はできません。実戦の状態を確認してください。');syncBonusState();return;}
 const displayCurrent=api?.gamePosition()?.current;
 const message=action==='complete'?{kind:'bonus-completion',type:target.type,current:displayCurrent}:`${target.type}の保留を確認済みとして計上しますか？\nこの操作だけでは現在Gはリセットしません。`;
 const confirmationEpoch=foregroundEpoch;
 if(!await v122Confirm(message))return;
 if(!foregroundUnchanged(confirmationEpoch)||p8WriteBlocked()){
  setDirectStatus('確認中に画面または保存状態が変わりました。保存は開始していません。画面を確認してからもう一度操作してください。');
  sync();return;
 }
 directPending=true;updateDirectButtons();setDirectStatus('保存処理中…');
 try{
  const result=await api.bonusAction(action,action==='complete'?displayCurrent:null);
  if(result.status==='saved-and-refreshed'){setDirectStatus(`${target.type}の${action==='complete'?'ボーナス終了':'保留確認'}を保存しました。`);sync();}
  else if(result.status==='rejected'){setDirectStatus('状態が変更されたため操作を受け付けませんでした。');sync();}
  else{directUncertain=true;setDirectStatus('保存結果が不明です。再操作せず保存記録を照合してください。');}
 }catch(_e){directUncertain=true;setDirectStatus('保存結果が不明です。再操作しないでください。');}
 finally{directPending=false;updateDirectButtons();}
}
// Candidate5: confirmation is shown only after an attempted prohibited normal-play input.
// Never auto-complete: the player must explicitly confirm through the existing flow.
async function showIncompleteBonusWarning(){
 let info;
 try{info=frame.contentWindow?.__p8CountApi?.bonusActions();}catch(_e){}
 if(!info){setDirectStatus('ボーナス状態を確認できません。保存はしていません。');return;}
 const action=info.completion?'complete':info.review?'review':null;
 if(!action){
  setDirectStatus(info.reviewReason||'保留ボーナスの状態を確認してください。保存はしていません。');
  return;
 }
 const pendingOnly=action==='review';
 setDirectStatus(pendingOnly?'保留ボーナスの確認が必要です。G数・小役は保存していません。':'BB/RBのボーナス終了が未記録です。先に「ボーナス終了・0Gに戻す」を押してください。');
 const epoch=foregroundEpoch;
 const message=pendingOnly
  ? '保留ボーナスが残っています。\nゲーム数・小役は保存していません。\n\n保留の確認に進みますか？'
  : 'ボーナス消化が未完了です。\nゲーム数・小役は保存していません。\n\nボーナス終了の確認へ進みますか？';
 const go=await v122Confirm(message);
 if(!go||!foregroundUnchanged(epoch)||p8WriteBlocked())return;
 await directBonusAction(action);
}

// D07F Undo calls P31's event cancellation API, not its old UI button.
async function directUndo(){
 if(p8WriteBlocked()){setDirectStatus('未照合の操作があります。保存記録を確認してください。');return;}
 let api,proposal;
 try{api=frame.contentWindow?.__p8CountApi;proposal=api?.undoCandidate();}
 catch(_e){setDirectStatus('P31に接続できません。');return;}
 if(!proposal?.ready){setDirectStatus(proposal?.reason||'Undo対象の操作がありません。');return;}
 const confirmationEpoch=foregroundEpoch;
 if(!await v122Confirm(`${proposal.description} を取り消しますか？\n記録は履歴に残ります。`))return;
 if(!foregroundUnchanged(confirmationEpoch)||p8WriteBlocked()){
  setDirectStatus('確認中に画面または保存状態が変わったためUndoは開始していません。再確認してください。');sync();return;
 }
 const perfStarted=performance.now(),perfKey='Undo';let perfOK=false;directPending=true;updateDirectButtons();setDirectStatus('Undo保存処理中…');
 try{
  const result=await api.undoLatest();
  if(result.status==='saved-and-refreshed'){perfOK=true;setDirectStatus('直前操作の取消を保存しました。');sync();}
  else if(result.status==='rejected'){setDirectStatus(result.reason||'操作状態が変わりました。Undoは実行していません。');sync();}
  else{directUncertain=true;setDirectStatus('Undoの保存結果が不明です。再実行せず保存記録を照合してください。');}
 }catch(_e){directUncertain=true;setDirectStatus('Undoの保存結果が不明です。再操作しないでください。');}
 finally{directPending=false;updateDirectButtons();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
}
// Modal/confirmation operations are invoked only after the P31 pane is visibly opened.
// The P31 native handlers own cancellation, dependency checks, and event persistence.
// Navigation stays within D07F. Never display or click hidden P31 controls.
const sessionStatus=document.getElementById('p8-session-status');
function navigateD07F(tab,focusId){
 const button=document.getElementById('tab-'+tab);
 if(!button){setDirectStatus('移動先の画面が見つかりません。');return;}
 button.click();
 if(focusId){
  // Change tabs first; a hidden target cannot be scrolled into view reliably.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const target=document.getElementById(focusId);
   if(!target)return;
   document.activeElement?.blur?.();
   const sessionArea=target.closest('.p8-session-actions')||target;
   const top=Math.max(0,sessionArea.getBoundingClientRect().top+window.scrollY-90);
   window.scrollTo({top,behavior:'auto'});
  }));
 }
}
// Data management and session selection always use the native P31 handlers.
// Import/restore buttons are deliberately *not* auto-clicked: the user must
// select the intended JSON and check P31's safeguards inside the visible pane.
const dataToolStatus=document.getElementById('p8-tool-status');
// Reuse P31's read-only integrity audit without showing any P31 UI.
let stage23NativeAuditToken=0;
async function showNativeAudit(){
 const token=++stage23NativeAuditToken;
 const reportNode=document.getElementById('p8-tool-status');
 const api=frame.contentWindow?.__p8AuditApi;
 if(!api?.inspect){reportNode.textContent='整合性チェックを読み込めません。保存操作は行っていません。';return;}
 try{
  reportNode.textContent='保存済み原本を確認しています…';
  const r=await api.inspect();
  if(token!==stage23NativeAuditToken||reportNode.textContent!=='保存済み原本を確認しています…')return;
  if(!r?.ok){reportNode.textContent='整合性チェックを実行できません。保存操作は行っていません。';return;}
  const summary=r.passed?'整合性チェック：問題なし':`整合性チェック：${r.issueCount}件の要確認事項`;
  reportNode.replaceChildren();
  const heading=document.createElement('strong');heading.textContent=summary;
  const meta=document.createElement('p');meta.textContent=`確認したイベント ${r.checked}件／実戦 ${r.sessions??'—'}件`;
  reportNode.append(heading,meta);
  for(const item of (r.issues||[]).slice(0,30)){
   const line=document.createElement('p');
   line.textContent=`[${item.code}] ${item.message}${item.sessionId?'（実戦ID '+item.sessionId+'）':''}`;
   reportNode.append(line);
  }
  if(r.issueCount>30){const rest=document.createElement('p');rest.textContent=`ほか ${r.issueCount-30}件。原本JSONを保存して確認してください。`;reportNode.append(rest);}
 }catch(_e){if(token===stage23NativeAuditToken&&reportNode.textContent==='保存済み原本を確認しています…')reportNode.textContent='整合性チェックの結果を表示できません。保存操作は行っていません。';}
}
function showDataTool(button){
 dataToolStatus.textContent='この操作は現在の画面から直接実行できません。保存内容は変更していません。';
}
// Restore confirmation must be visible in the parent D07F document.
const restoreDialog=document.getElementById('d07f-restore-confirm');
window.__d07fConfirmRestore=request=>new Promise(resolve=>{
 if(!restoreDialog||typeof restoreDialog.showModal!=='function'||document.hidden||
    typeof request?.filename!=='string'||!Number.isSafeInteger(request?.eventCount)||request.eventCount<=0||restoreDialog.open){resolve(false);return;}
 const description=document.getElementById('d07f-restore-description');
 const approve=document.getElementById('d07f-restore-approve');
 const cancel=document.getElementById('d07f-restore-cancel');
 if(!description||!approve||!cancel){resolve(false);return;}
 description.textContent=request.individual?`「${request.filename}」の実戦記録を追加しますか？\n現在保存されている実戦記録は、そのまま残ります。`:`「${request.filename}」の全実戦記録を復元しますか？\n実戦記録がない場合のみ復元できます。`;
 const epoch=foregroundEpoch;
 let settled=false;
 function finish(approved){
  if(settled)return;
  settled=true;
  restoreDialog.removeEventListener('cancel',onCancel);
  document.removeEventListener('visibilitychange',onVisibility);
  window.removeEventListener('pagehide',onPageHide);
  approve.removeEventListener('click',onApprove);
  cancel.removeEventListener('click',onCancel);
  restoreDialog.removeEventListener('close',onClose);
  if(restoreDialog.open)restoreDialog.close();
  resolve(!!approved&&foregroundUnchanged(epoch));
 }
 function onCancel(e){if(e?.type==='cancel')e.preventDefault();finish(false);}
 function onVisibility(){if(document.hidden)finish(false);}
 function onPageHide(){finish(false);}
 function onApprove(){finish(true);}
 function onClose(){finish(false);}
 restoreDialog.addEventListener('cancel',onCancel);
 document.addEventListener('visibilitychange',onVisibility);
 window.addEventListener('pagehide',onPageHide);
 approve.addEventListener('click',onApprove);
 cancel.addEventListener('click',onCancel);
 restoreDialog.addEventListener('close',onClose);
 try{restoreDialog.showModal();}catch(_e){finish(false);}
});
// D07F direct JSON operations. P31 still owns the authoritative validation,
// empty-DB check and the confirmation before a restore.
const directBackupFile=document.getElementById('p8-direct-backup-file');
const directRestoreBtn=document.getElementById('p8-direct-restore');
let backupBusy=false;
// All D07F writes and session changes must yield during backup/import operations.
function p8WriteBlocked(){return backupBusy||directPending||directUncertain||window.__d07fLedgerBusy===true||hasJournal();}
// Read-only public gate for separately loaded D07F panels (ledger, etc.).
window.__d07fWriteGuard=()=>p8WriteBlocked();
window.__d07fMarkUncertain=()=>{directUncertain=true;setDirectStatus('保存結果が不明です。再送せず保存記録を照合してください。');updateDirectButtons();};
async function withBackupApi(fn,{restore=false}={}){
 if(backupBusy)return;
 // The restore confirmation is itself part of a write operation: prevent any
 // other D07F event writer from starting until P31 has finished or rejected it.
 if(p8WriteBlocked()){
  dataToolStatus.textContent='保存操作が進行中または未照合のため復元を開始できません。';return;
 }
 backupBusy=true;updateDirectButtons();populateSessionSelect();syncBonusState();syncCompletion();
 if(restore){directPending=true;updateDirectButtons();populateSessionSelect();}
 directRestoreBtn.disabled=true;
 try{
  const api=frame.contentWindow?.__p8BackupApi;
  if(!api)throw Error('保存機能がまだ読み込まれていません');
  await fn(api);
  if(restore){
   // The P31 API returns an explicit safety flag; presentation wording must
   // never decide whether another write is allowed.
   if(dataToolStatus.dataset.p8RestoreNeedsVerification==='true'){
    directUncertain=true;
    setDirectStatus('復元結果を確認するまで入力を停止します。保存記録を照合してください。');
   }
   delete dataToolStatus.dataset.p8RestoreNeedsVerification;
  }
 }catch(err){
  dataToolStatus.textContent='処理できません：'+(err?.message||String(err));
  if(restore){directUncertain=true;setDirectStatus('復元結果を確認できません。再操作せず保存状態を照合してください。');}
 }finally{
  backupBusy=false;updateDirectButtons();populateSessionSelect();syncBonusState();syncCompletion();
  if(restore)delete dataToolStatus.dataset.p8RestoreNeedsVerification;
  if(restore){directPending=false;updateDirectButtons();populateSessionSelect();sync();}
  try{directRestoreBtn.disabled=!frame.contentWindow?.__p8BackupApi?.status()?.validated;}catch(_e){directRestoreBtn.disabled=true;}
 }
}
directBackupFile.addEventListener('change',()=>withBackupApi(async api=>{
 const file=directBackupFile.files?.[0];if(!file)return;
 const result=await api.validate(file);
 dataToolStatus.textContent=result.ok?`ファイルの確認完了：実戦${result.sessionCount}件／記録${result.eventCount}件。${result.individual?"現在の実戦記録を残したまま追加できます。":"実戦記録がない場合のみ復元できます。"}`: `検証失敗：${result.reason}`;
}));
directRestoreBtn.addEventListener('click',()=>withBackupApi(async api=>{
 dataToolStatus.textContent='復元準備中…';
 const result=await api.restore(message=>{if(typeof message==='string')dataToolStatus.textContent=message;});
 // Reject an unknown API contract safely instead of accepting a string.
 if(!result||typeof result.message!=='string'||typeof result.requiresVerification!=='boolean'){
  dataToolStatus.dataset.p8RestoreNeedsVerification='true';
  throw Error('復元結果の形式を確認できません');
 }
 dataToolStatus.dataset.p8RestoreNeedsVerification=String(result.requiresVerification);
 dataToolStatus.textContent=result.message;
},{restore:true}));
// Compressed files need a fresh visible user gesture after async compression on iOS.
let stage23PreparedUrl=null;
function stage23ShowBackupResult(result){
 if(stage23PreparedUrl){URL.revokeObjectURL(stage23PreparedUrl);stage23PreparedUrl=null;}
 if(typeof result==='string'){dataToolStatus.textContent=result;return;}
 if(!result?.blob||typeof result.filename!=='string')throw Error('保存ファイルを作成できませんでした');
 const url=URL.createObjectURL(result.blob);stage23PreparedUrl=url;
 dataToolStatus.textContent='圧縮完了。下のリンクを押して保存してください。';
 const a=document.createElement('a');a.href=url;a.download=result.filename;a.textContent='圧縮ファイルを保存する';a.style.cssText='display:block;padding:14px;margin-top:8px;border:1px solid currentColor;border-radius:8px;text-align:center;font-weight:bold;';dataToolStatus.append(a);
}
document.querySelectorAll('[data-p8-tool]').forEach(button=>button.addEventListener('click',()=>{
 if(button.dataset.p8Tool==='auditSummary'){
  showNativeAudit();
 }else if(button.dataset.p8Tool==='exportSessionBtn'){
  withBackupApi(async api=>{if(typeof api.exportSession!=='function')throw Error('個別バックアップ機能を読み込めません。再読み込みしてください');dataToolStatus.textContent='ファイルを作成しています…';stage23ShowBackupResult(await api.exportSession(document.getElementById('p8-backup-compressed')?.checked===true));});
 }else if(button.dataset.p8Tool==='exportBtn'){
  withBackupApi(async api=>{dataToolStatus.textContent='ファイルを作成しています…';stage23ShowBackupResult(await api.export(document.getElementById('p8-backup-compressed')?.checked===true));});
 }else if(button.dataset.p8Tool==='importFile'){
  directBackupFile.click();
 }else if(button.dataset.p8Tool==='restoreBtn'){
  if(directRestoreBtn.disabled){dataToolStatus.textContent='先にJSONファイルを選択・検証してください。';return;}
  directRestoreBtn.click();
 }else if(button.dataset.p8Tool==='sessionsBtn'){navigateD07F('play','p8-session-select');}
 else showDataTool(button);
}));
// D07F session management uses P31's committed event writer; never synthetic clicks.
const sessionSelect=document.getElementById('p8-session-select');
let stage23SessionOptionsSignature=null;
function populateSessionSelect(){
 try{
  const state=frame.contentWindow?.__p8SessionApi?.state();if(!state)return;
  const keep=sessionSelect.value;
  const pendingChoice=!!sessionSelect.dataset.userChoice && state.sessions.some(x=>x.id===keep);
  const optionsSignature=JSON.stringify(state.sessions.map(x=>[x.id,x.date,x.store,x.number,x.status]));
  if(optionsSignature!==stage23SessionOptionsSignature){
  sessionSelect.replaceChildren();
  for(const item of state.sessions){
   const option=document.createElement('option');option.value=item.id;
   option.textContent=`${item.date}｜${item.store}｜${item.number?item.number+'番台':'台番号未登録'}（${({ACTIVE:'実戦中',PAUSED:'一時中断中',CLOSED_PENDING:'実戦終了（確認待ち）',CLOSED_CONFIRMED:'実戦終了',CLOSED:'実戦終了'})[item.status]||item.status}）`;
   sessionSelect.append(option);
  }
  stage23SessionOptionsSignature=optionsSignature;
  }
  // P31 owns the active session. Never override its selection with a stale DOM value.
  if(pendingChoice)sessionSelect.value=keep;
  else if(state.selectedId && state.sessions.some(x=>x.id===state.selectedId))sessionSelect.value=state.selectedId;
  else sessionSelect.selectedIndex=-1;
  for(const button of document.querySelectorAll('[data-p8-session-action]')){
   const action=button.dataset.p8SessionAction;
   button.disabled=!state.ready||(action==='resume'?state.selectedStatus==='ACTIVE':state.selectedStatus!=='ACTIVE')||p8WriteBlocked();
  }
 }catch(_e){}
}
const sessionStatusEl=document.getElementById('p8-session-status');
async function directSessionTransition(action){
 if(p8WriteBlocked()){sessionStatusEl.textContent='保存状態を確認するまで操作できません。';return;}
 const api=frame.contentWindow?.__p8SessionApi;const current=api?.state();
 if(!current?.ready){sessionStatusEl.textContent='入力権限または実戦状態を確認してください。';return;}
 const message=action==='pause'?'この実戦を中断しますか？':action==='resume'?'この実戦を新しい区間で再開しますか？':'この実戦を終了しますか？ 未消化があれば未確定終了として記録されます。';
 const confirmationEpoch=foregroundEpoch;
 if(!await v122Confirm(message))return;
 if(!foregroundUnchanged(confirmationEpoch)||p8WriteBlocked()){sessionStatusEl.textContent='確認中に画面または保存状態が変わりました。操作は開始していません。';return;}
 const perfStarted=performance.now(),perfKey='実戦'+action;let perfOK=false;directPending=true;populateSessionSelect();sessionStatusEl.textContent='保存処理中…';
 try{const result=await api.transition(action);
  if(result.status==='saved-and-refreshed'){perfOK=true;sessionStatusEl.textContent='実戦状態を保存しました。';sync();}
  else if(result.status==='rejected')sessionStatusEl.textContent='状態が変更されたため操作できません。';
  else{directUncertain=true;sessionStatusEl.textContent='保存結果が不明です。再操作しないでください。';}
 }catch(_e){directUncertain=true;sessionStatusEl.textContent='保存結果が不明です。再操作しないでください。';}
 finally{directPending=false;populateSessionSelect();updateDirectButtons();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
}
// Stage 11: Reuse the existing hall observation form in a modal.
// Only the presentation moves; the P31 ledger/save API and form handler remain unchanged.
const hallSection=document.querySelector('.p8-hall-panel');
const hallForm=document.getElementById('p8-hall-form');
const hallDialog=document.createElement('dialog');hallDialog.id='p8-hall-dialog';
const hallOpen=document.createElement('button');hallOpen.id='p8-hall-open';hallOpen.type='button';
hallOpen.textContent='ホール累計を確認・修正';
hallOpen.setAttribute('aria-haspopup','dialog');
if(hallSection&&hallForm){
 hallSection.before(hallOpen);
 const close=document.createElement('button');close.type='button';close.id='p8-hall-skip';
 close.textContent='入力せず実戦開始／閉じる';
 hallSection.append(close);
 // Stage 12: convenience for a genuine zero-start. This only PRE-FILLS the
 // existing hall-observation form. It does not save, clear or overwrite data.
 const zeroStart=document.createElement('button');zeroStart.type='button';zeroStart.id='stage12-zero-start';
 zeroStart.textContent='朝一・0G開始（入力をセット）';
 zeroStart.setAttribute('aria-describedby','stage12-zero-note');
 const zeroNote=document.createElement('p');zeroNote.id='stage12-zero-note';
 zeroNote.textContent='開始時に0G・BB0・RB0だった場合のみ選択。数値を確認し、下の保存ボタンで確定してください。既存の実戦記録は消しません。';
 hallForm.before(zeroStart,zeroNote);
 zeroStart.addEventListener('click',()=>{
  if(p8WriteBlocked()){document.getElementById('p8-hall-status').textContent='保存状態を確認するまで操作できません。';return;}
  const inputs=['totalG','currentG','bb','rb'].map(k=>hallForm.elements.namedItem(k));
  if(inputs.some(el=>!el)){document.getElementById('p8-hall-status').textContent='入力欄が見つかりません。';return;}
  // Do not silently overwrite values already typed by the user.
  if(inputs.some(el=>el.value.trim()!==''&&el.value.trim()!=='0')){
   document.getElementById('p8-hall-status').textContent='入力済みの数値があります。上書きせず中止しました。';return;
  }
  inputs.forEach(el=>{el.value='0';});
  document.getElementById('p8-hall-status').textContent='0G・BB0・RB0を入力しました。内容を確認して保存してください。';
 });
 hallDialog.append(hallSection);document.body.append(hallDialog);
 // Use the already field-tested Play tab re-tap navigation. This avoids
 // independently calculating page scroll position while Safari is restoring
 // focus and scroll after dismissing a native <dialog>.
 const jumpToCounter=()=>{
  window.setTimeout(()=>{
   if(hallDialog.open || document.hidden)return;
   const playTab=document.getElementById('tab-play');
   if(!playTab)return;
   // The click handler already resets the page and, when Play is active,
   // scrolls to the counter. No session or ledger state is modified.
   playTab.click();
   if(!playTab.classList.contains('selected'))playTab.click();
  },180);
 };
 const openHall=(initialEntry=false)=>{
  if(hallDialog.open)return;
  document.activeElement?.blur?.();
  hallDialog.showModal();
 };
 hallOpen.addEventListener('click',()=>openHall(false));
 close.addEventListener('click',()=>hallDialog.close());
 hallDialog.addEventListener('close',()=>{
  jumpToCounter();
 });
 document.addEventListener('p8-hall-saved',()=>{
  if(hallDialog.open)hallDialog.close();
 });
 // The summary shortcut should open the same dialog; never focus a hidden field.
 document.getElementById('jump-hall-total')?.addEventListener('click',()=>openHall(false));
 window.__p8OpenHallDialog=openHall;
}

// D07F native session creation. Validation and commit remain P31-owned.
const createDialog=document.createElement('dialog');createDialog.id='p8-create-dialog';
createDialog.innerHTML=`<form method="dialog" class="p8-bonus-form"><h2>新規実戦</h2><label>日付<input id="p8-create-date" type="date" required></label><label>店舗<input id="p8-create-store" maxlength="120" required></label><label>機種<select id="p8-create-machine"><option value="マイジャグラーV">マイジャグラーV</option><option value="マイジャグラーVI">マイジャグラーVI</option><option value="ネオアイムジャグラーEX">ネオアイムジャグラーEX</option><option value="ファンキージャグラー2">ファンキージャグラー2</option><option value="ゴーゴージャグラー3">ゴーゴージャグラー3</option><option value="ミスタージャグラー">ミスタージャグラー</option><option value="ウルトラミラクルジャグラー">ウルトラミラクルジャグラー</option><option value="ジャグラーガールズSS">ジャグラーガールズSS</option><option value="ハッピージャグラーVⅢ">ハッピージャグラーVⅢ</option><option value="other">その他（手入力）</option></select></label><label id="p8-create-machine-other-wrap" hidden>新しい機種名<input id="p8-create-machine-other" maxlength="120" placeholder="機種名を入力"></label><label>台番号<input id="p8-create-number" inputmode="numeric" maxlength="30" placeholder="未入力でも可"></label><label class="p8-measure-default"><input id="p8-create-measured" type="checkbox">この実戦では追加した全Gの小役を実測する（途中変更可）</label><div class="p8-bonus-actions"><button value="cancel" type="button" data-p8-cancel>キャンセル</button><button type="button" id="p8-create-save">作成する</button></div><p id="p8-create-feedback" role="status" aria-live="polite"></p></form>`;
document.body.append(createDialog);
createDialog.querySelector('#p8-create-machine').addEventListener('change',e=>{createDialog.querySelector('#p8-create-machine-other-wrap').hidden=e.target.value!=='other';});
createDialog.querySelector('[data-p8-cancel]').addEventListener('click',()=>{if(!directPending)createDialog.close('cancel');});
document.getElementById('p8-create-session')?.addEventListener('click',()=>{
 if(p8WriteBlocked()){sessionStatusEl.textContent='未照合の保存操作があります。';return;}
 const api=frame.contentWindow?.__p8SessionApi;
 if(!api?.state().ready){sessionStatusEl.textContent='入力権限と保存状態を確認してください。';return;}
 const local=new Date();const yyyy=local.getFullYear(),mm=String(local.getMonth()+1).padStart(2,'0'),dd=String(local.getDate()).padStart(2,'0');
 document.getElementById('p8-create-date').value=`${yyyy}-${mm}-${dd}`;
 document.getElementById('p8-create-feedback').textContent='';document.getElementById('p8-create-measured').checked=false;createDialog.showModal();p8UpdateDialogViewport();
});
createDialog.querySelector('#p8-create-save').addEventListener('click',async()=>{
 if(p8WriteBlocked())return;
 const get=id=>document.getElementById(id).value.trim();
 const input={date:get('p8-create-date'),store:get('p8-create-store'),machine:get('p8-create-machine')==='other'?get('p8-create-machine-other'):get('p8-create-machine'),number:get('p8-create-number')};
 const feedback=document.getElementById('p8-create-feedback');
 if(!input.date||!input.store||!input.machine){feedback.textContent='日付・店舗・機種を入力してください。';return;}
 const button=createDialog.querySelector('#p8-create-save');const perfStarted=performance.now(),perfKey='新規実戦';let perfOK=false;directPending=true;button.disabled=true;feedback.textContent='保存しています…';updateDirectButtons();
 try{
  const result=await frame.contentWindow?.__p8SessionApi?.create(input);
  if(result?.status==='saved-and-refreshed'){perfOK=true;const id=frame.contentWindow?.__p8SessionApi?.state()?.selectedId; if(id){setMeasuredPreference(id,document.getElementById('p8-create-measured').checked);lastMeasuredSession=null;restoreMeasuredPreference();}createDialog.close();sessionStatusEl.textContent='新規実戦を保存しました。ホール累計は任意です。';sync();requestAnimationFrame(()=>{document.getElementById('p8-hall-status').textContent='着席時のホール累計を入力できます。分からない場合はスキップしてください。';window.__p8OpenHallDialog?.(true);});}
  else if(result?.status==='rejected'){feedback.textContent=result.reason||'入力または権限を確認してください。';}
  else{directUncertain=true;feedback.textContent='保存結果が不明です。再作成せず保存記録を照合してください。';sessionStatusEl.textContent=feedback.textContent;}
 }catch(_e){directUncertain=true;feedback.textContent='保存結果が不明です。再作成しないでください。';sessionStatusEl.textContent=feedback.textContent;}
 finally{directPending=false;button.disabled=false;populateSessionSelect();updateDirectButtons();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
});
createDialog.addEventListener('cancel',e=>{if(directPending)e.preventDefault();});
createDialog.addEventListener('close',()=>{document.activeElement?.blur?.();});
// Keep the native modal inside Safari's actual visible viewport when its keyboard is open.
// Avoid input.scrollIntoView(): on iOS it can scroll the outer page instead of the dialog.
function p8UpdateDialogViewport(){
 const vv=window.visualViewport;
 const height=vv?.height;
 if(Number.isFinite(height)&&height>0){
  document.documentElement.style.setProperty('--p8-visual-height',`${Math.round(height)}px`);
 }
 if(!createDialog.open)return;
 const top=Number.isFinite(vv?.offsetTop)?vv.offsetTop:0;
 const visibleHeight=Number.isFinite(height)&&height>0?height:window.innerHeight;
 createDialog.style.top=`${Math.round(top+visibleHeight/2)}px`;
 createDialog.style.maxHeight=`${Math.max(160,Math.floor(visibleHeight-24))}px`;
}
window.visualViewport?.addEventListener('resize',p8UpdateDialogViewport);
window.visualViewport?.addEventListener('scroll',p8UpdateDialogViewport);
window.addEventListener('resize',p8UpdateDialogViewport);
createDialog.addEventListener('close',()=>{
 createDialog.style.removeProperty('top');
 createDialog.style.removeProperty('max-height');
});
createDialog.addEventListener('focusin',e=>{
 const target=e.target;
 if(!target?.matches?.('input,select,textarea'))return;
 requestAnimationFrame(()=>{
  p8UpdateDialogViewport();
  // Only move the dialog's own scroll area, never the document underneath.
  const dialogBox=createDialog.getBoundingClientRect();
  const fieldBox=target.getBoundingClientRect();
  const safeTop=dialogBox.top+16,safeBottom=dialogBox.bottom-72;
  if(fieldBox.bottom>safeBottom)createDialog.scrollTop+=fieldBox.bottom-safeBottom;
  else if(fieldBox.top<safeTop)createDialog.scrollTop-=safeTop-fieldBox.top;
 });
});
p8UpdateDialogViewport();
createDialog.querySelector('form').addEventListener('submit',e=>{if(directPending)e.preventDefault();});
document.querySelectorAll('[data-p8-session-action]').forEach(btn=>btn.addEventListener('click',()=>void directSessionTransition(btn.dataset.p8SessionAction)));
sessionSelect.addEventListener('change',()=>{sessionSelect.dataset.userChoice='true';});
document.getElementById('p8-session-switch-btn')?.addEventListener('click',async()=>{
 if(p8WriteBlocked()){sessionStatusEl.textContent='未照合の保存状態があります。';return;}
 const perfStarted=performance.now();
 const result=await frame.contentWindow?.__p8SessionApi?.select(sessionSelect.value);
 if(result?.status==='selected'){delete sessionSelect.dataset.userChoice;sessionStatusEl.textContent='選択した実戦を開きました。';populateSessionSelect();sync();stage23UiRecord('実戦切り替え',performance.now()-perfStarted);}
 else sessionStatusEl.textContent='実戦を切り替えられません。保存状態を確認してください。';
});
frame.addEventListener('load',populateSessionSelect);
setInterval(()=>{if(!document.hidden)populateSessionSelect();},3000);
document.querySelectorAll('[data-p8-native-action]').forEach(btn=>btn.addEventListener('click',()=>setDirectStatus('この操作は現在の画面から利用できません。記録は変更していません。')));
document.querySelectorAll('[data-p8-native-nav]').forEach(btn=>btn.addEventListener('click',()=>navigateD07F(btn.dataset.p8NativeNav==='historyRows'?'history':'play')));
document.querySelectorAll('[data-p31]').forEach(button=>button.addEventListener('click',()=>{
 const role=directRoles[button.dataset.p31];if(role){void directCount(role);}else if(['bbBtn','rbBtn'].includes(button.dataset.p31)){showBonusForm(button.dataset.p31==='bbBtn'?'BB':'RB');}else if(button.dataset.p31==='quickComplete'){void directBonusAction('complete');}else if(button.dataset.p31==='undoBtn'){const info=frame.contentWindow?.__p8CountApi?.bonusActions();if(info?.completion)void stage19FinishOrCancel('cancel');else void directUndo();}else{setDirectStatus('未対応の入力操作です。保存は行っていません。');}
}));
async function directGames(change=null,stage19Entry=null){
 if(p8WriteBlocked()){setDirectStatus('未照合の操作記録があります。保存記録を照合してください。');return;}
 const field=document.getElementById('p8-games');
 let api,target,current;
 try{
   api=frame.contentWindow?.__p8CountApi;
   if(!api?.state().ready){setDirectStatus('実戦の選択と入力状態を確認してください。');return;}
   current=api.gamePosition().current;
 }catch(_e){setDirectStatus('保存機能に接続できません。再入力しないでください。');return;}
 if(stage19Entry!==null){
   if(!stage19SameInput(stage19Entry.context)){setDirectStatus('実戦・ゲーム数・入力状態が変わりました。入力を開き直してください。');return;}
   target=stage19Entry.target;
   if(target===current){field.value='';setDirectStatus('現在Gは変更されていません。');return;}
 }else if(change!==null){
   if(!Number.isSafeInteger(current)){setDirectStatus('先に遊技台の現在Gを直接入力してください。');return;}
   target=current+change;
 }else{
   const raw=field.value.trim();
   if(!/^(0|[1-9]\d*)$/.test(raw)){setDirectStatus('現在Gは0以上の整数で入力してください。');return;}
   target=Number(raw);
 }
 if(!Number.isSafeInteger(target)||target<0||target>9999999){setDirectStatus('現在Gの範囲を確認してください。');return;}
 // Candidate5: correction/decrease is left available, while new play progression
 // and a same-value recording during an unfinished bonus are blocked.
 let bonusState;
 try{bonusState=api.bonusActions();}catch(_e){}
 if(!bonusState||!bonusState.ready){setDirectStatus('ボーナス状態を確認できません。保存はしていません。');return;}
 if(bonusState.completion||bonusState.pendingCount>0){
   await showIncompleteBonusWarning();return;
 }
 const perfStarted=performance.now(),perfKey=change===50?'+50G':change===-10?'-10G':'G直接入力';let perfOK=false;directPending=true;updateDirectButtons();setDirectStatus('');
 try{
   const result=await api.setCurrentGames(target,document.getElementById('p8-measured').checked);
   if(result.status==='saved-and-refreshed'){perfOK=true;
     field.value='';setDirectStatus(change===-10?'現在G '+target+'G に訂正しました。':'');sync();
   }else if(result.status==='rejected')setDirectStatus(result.reason||'入力できません。実戦状態を確認してください。');
   else{directUncertain=true;setDirectStatus('保存結果が不明です。再入力せず「保存データを確認」を使ってください。');}
 }catch(_e){directUncertain=true;setDirectStatus('保存結果が不明です。再入力せず保存記録を照合してください。');}
 finally{directPending=false;updateDirectButtons();if(perfOK)stage23UiRecord(perfKey,performance.now()-perfStarted);}
}
// Normal keypad uses the same existing save gate and current-G API as the direct input button.
window.__stage19NormalKeypad=Object.freeze({
 capture(){const context=stage19CaptureInput();if(!context)setDirectStatus('実戦・未消化ボーナス・保存状態を確認してください。');return context;},
 apply(target,context){return directGames(null,{target,context});}
});
document.getElementById('p8-games-submit').addEventListener('click',()=>void directGames());
document.getElementById('p8-games').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();document.getElementById('p8-games').blur();void directGames();}});
for(const [id,n] of [['p8-quick50',50],['p8-stage14-minus10',-10]])document.getElementById(id)?.addEventListener('click',()=>void directGames(n));
// Stage14 Candidate3: hide the legacy -50G shortcut; retain P31 cancellation API for historical records.
// UI preference only; never retroactively changes any GAMES_RECORDED event or inference denominator.
const measuredEl=document.getElementById('p8-measured');
const measuredPrefix='juglog_stage25_q11c_qa_ui_measure_session_v1:';
let lastMeasuredSession=null;
function currentMeasuredSession(){try{return frame.contentWindow?.__p8SessionApi?.state()?.selectedId||null;}catch{return null;}}
function setMeasuredPreference(id,checked){try{localStorage.setItem(measuredPrefix+id,checked?'true':'false');}catch{}}
function restoreMeasuredPreference(){
 const id=currentMeasuredSession();
 if(id===lastMeasuredSession)return;
 lastMeasuredSession=id;
 if(!id){measuredEl.checked=false;return;}
 try{measuredEl.checked=localStorage.getItem(measuredPrefix+id)==='true';}catch{measuredEl.checked=false;}
}
measuredEl.addEventListener('change',()=>{const id=currentMeasuredSession();if(id)setMeasuredPreference(id,measuredEl.checked);});


// A frame reload is NOT proof of commit. Keep the uncertainty lock.
frame.addEventListener('load',()=>{
 updateDirectButtons();
 if(directUncertain||hasJournal())setDirectStatus('未照合の操作記録があります。保存済みか照合するまで入力できません。');
});
const inspectBtn=document.createElement('button');
inspectBtn.id='p8-inspect-last';inspectBtn.type='button';inspectBtn.textContent='保存データを確認';
directMessage.after(inspectBtn);
const acknowledge=document.createElement('button');acknowledge.id='p8-ack-saved';acknowledge.type='button';
acknowledge.textContent='操作を再開';inspectBtn.after(acknowledge);
const reconcileRow=document.createElement('div');reconcileRow.className='v122-reconcile-row';inspectBtn.before(reconcileRow);reconcileRow.append(inspectBtn,acknowledge);
acknowledge.addEventListener('click',async()=>{
 if(directPending){setDirectStatus('保存処理中は解除できません。');return;}
 try{const api=frame.contentWindow?.__p8ReconcileApi;if(!api){setDirectStatus('照合APIに接続できません。');return;}
 const r=await api.acknowledgeSaved();if(r.ok){directUncertain=false;setDirectStatus('保存済みを確認しました。次の操作を許可します。');}
 else setDirectStatus('保存確定の照合条件を満たしていません（'+String(r?.reason||'原因不明')+'）。入力停止を維持します。');
 }catch(_e){setDirectStatus('照合に失敗しました。入力停止を維持します。');}
 finally{updateDirectButtons();}
});
inspectBtn.addEventListener('click',async()=>{
 if(directPending){setDirectStatus('操作処理中です。');return;}
 inspectBtn.disabled=true;
 try{
  const api=frame.contentWindow?.__p8ReconcileApi;
  if(!api){setDirectStatus('保存記録の照合機能に接続できません。入力停止を維持します。');return;}
  const r=await api.inspectLast();
  if(r?.state==='保存済み'){
   const projectionLabel=({
    'effective-in-memory-view':'メモリ上の有効履歴にも存在',
    'cancelled-or-restored-view':'メモリ上には存在するが有効履歴には非表示',
    'partial-in-memory-view':'メモリ上の履歴には一部のみ存在',
    'not-in-memory-view':'現在のメモリ上の履歴には存在しない'
   })[r.projection]||'画面側の状態は未確認';
   setDirectStatus('DB内の操作ID・内容は一致。画面側：'+projectionLabel+'（'+String(r.viewCount??'?')+'/'+String(r.expectedCount??'?')+'件）。受付段階：'+String(api.journal()?.stage||'不明')+'。自動復旧・再登録は行いません。');
  }else if(r?.state==='未保存'){
   setDirectStatus('DBに同一操作IDがありません。未保存キューを確認してください。自動再登録は行いません。');
  }else if(r?.state==='内容衝突'){
   setDirectStatus('保存内容が一致しません。操作を停止しバックアップを確保してください。');
  }else if(r?.reason==='no-accepted-attempt')setDirectStatus('照合対象の直前操作がありません。保存異常とは限りません。入力可否は実戦側の権限表示で確認してください。');
  else if(r?.reason==='corrupt-journal')setDirectStatus('操作記録の形式が不正です。入力停止を維持し、再入力しないでください。');
  else setDirectStatus('保存状態を判定できません（'+String(r?.reason||'原因不明')+'）。入力停止を維持します。');
 }catch(_e){setDirectStatus('DB読み取りに失敗しました。入力停止を維持します。');}
 finally{inspectBtn.disabled=false;updateDirectButtons();}
});

document.querySelector('.device')?.addEventListener('click',()=>navigateD07F('play','p8-session-select'));
document.querySelector('.menu')?.addEventListener('click',()=>navigateD07F('settings'));
// Completion type is derived from the P31 engine's rendered active bonus state.
// Never infer BB/RB from lifetime BB/RB counts or from a previous session.
const completeButton=document.querySelector('[data-p31="quickComplete"]');
// Candidate5 fixed convenience button: a second entry to the exact same P31
// completion transaction, never an independent write path.
const fixedComplete=document.createElement('button');
fixedComplete.id='stage14-fixed-complete';fixedComplete.type='button';fixedComplete.hidden=true;
fixedComplete.setAttribute('aria-label','ボーナス終了・0Gに戻す');
fixedComplete.addEventListener('click',()=>void directBonusAction(fixedComplete.dataset.action==='review'?'review':'complete'));
const fixedActions=document.createElement('div');
fixedActions.id='stage19-fixed-actions';fixedActions.hidden=true;
const fixedCancel=document.createElement('button');
fixedCancel.id='stage19-fixed-cancel';fixedCancel.type='button';fixedCancel.hidden=true;
fixedCancel.textContent='当選取り消し';fixedCancel.disabled=true;
fixedCancel.addEventListener('click',()=>void stage19FinishOrCancel('cancel'));
fixedActions.append(fixedComplete,fixedCancel);document.body.append(fixedActions);
// Pending review remains in P31's native confirmation UI. Never auto-confirm.
const reviewOpen=document.getElementById('p8-review-open');
const pendingCount=document.getElementById('p8-pending-count');
const uncompletedCount=document.getElementById('p8-uncompleted-count');
const reviewReason=document.createElement('span');
reviewReason.id='p8-review-reason';reviewReason.setAttribute('role','status');
reviewOpen?.closest('.p8-bonus-state')?.after(reviewReason);
function syncBonusState(){
 try{
  const info=frame.contentWindow?.__p8CountApi?.bonusActions();
  if(!info)throw Error('not loaded');
  pendingCount.textContent=String(info.pendingCount);
  const doc=frame.contentDocument;
  const n=doc?.getElementById('uncompletedN')?.textContent.trim();
  uncompletedCount.textContent=/^\d+$/.test(n||'')?n:'—';
  const writeBlocked=p8WriteBlocked();
  const canReview=Boolean(info.ready&&info.review&&!writeBlocked);
  reviewOpen.disabled=!canReview;
  const explanation=writeBlocked?'保存中・未照合の操作があります':
    canReview?'保留を確認できます':(info.reviewReason||'保留を確認できません。実戦状態を確認してください');
  reviewOpen.title=explanation;
  reviewReason.textContent=info.pendingCount>0&&!canReview?explanation:'';
 }catch(_e){
  pendingCount.textContent='—';uncompletedCount.textContent='—';reviewOpen.disabled=true;
  reviewOpen.title='実戦の状態を取得できません';
  reviewReason.textContent='状態を取得できません。実戦データの接続と状態を確認してください。';
 }
}
reviewOpen?.addEventListener('click',()=>{void directBonusAction('review');});
function syncCompletion(){
 if(!completeButton)return;
 try{
  const info=frame.contentWindow?.__p8CountApi?.bonusActions();
  if(!info)throw Error('no bonus state');
  const b=info.completion;
  const review=info.review;
  const playVisible=!document.getElementById('panel-play')?.hidden;
  const action=b?'complete':review?'review':null;
  completeButton.textContent=b?'ボーナス終了・0Gに戻す':'ボーナス終了（対象なし）';
  const undo=document.querySelector('[data-p31="undoBtn"]');
  if(undo){undo.textContent=b?'当選取り消し':'元に戻す';undo.disabled=b?(!info.ready||p8WriteBlocked()||!frame.contentWindow?.__p8CountApi?.stage19BonusTarget()?.canCancel):(!info.ready||p8WriteBlocked());}
  completeButton.disabled=!b||!info.ready||p8WriteBlocked();
  completeButton.title=b?'現在Gを0Gに戻して保存':'未消化ボーナスまたは入力権限を確認してください';
  fixedComplete.hidden=!playVisible||!action;
  fixedCancel.hidden=!playVisible||!b;
  fixedCancel.disabled=!info.ready||p8WriteBlocked()||!frame.contentWindow?.__p8CountApi?.stage19BonusTarget()?.canCancel;
  fixedComplete.dataset.action=action||'';
  fixedComplete.textContent=b?'ボーナス終了・0Gに戻す':review?review.type+' 保留確認':'';
  fixedComplete.disabled=!info.ready||p8WriteBlocked();
  fixedComplete.title=b?'現在Gを0Gに戻して保存':'保留ボーナスを確認後、ボーナス終了を記録してください';
  if(!action&&info.pendingCount>0&&playVisible){
   // A blocked review must remain visible as a recovery cue, never silently vanish.
   fixedComplete.hidden=false;
   fixedComplete.disabled=true;
   fixedComplete.textContent='保留ボーナスあり・状態確認が必要';
   fixedComplete.title=info.reviewReason||'台一覧から実戦状態を確認してください';
  }
 }catch(_e){completeButton.textContent='ボーナス終了（対象なし）';completeButton.disabled=true;completeButton.title='ボーナス状態を確認してください';fixedComplete.hidden=true;fixedCancel.hidden=true;fixedCancel.disabled=true;}
 fixedActions.hidden=fixedComplete.hidden&&fixedCancel.hidden;
 document.getElementById('panel-play')?.classList.toggle('stage19-fixed-visible',!fixedActions.hidden);
 document.getElementById('panel-play')?.classList.toggle('stage19-cancel-visible',!fixedCancel.hidden);
}

const map={totalG:'live-total',personalG:'live-personal',currentG:'live-current',bbN:'live-bb',rbN:'live-rb',grapeN:'live-grape',cherryN:'live-cherry',hallBBRate:'live-bb-rate',hallRBRate:'live-rb-rate',hallCombinedRate:'live-combined-rate',grapeRate:'live-grape-rate',cherryRate:'live-cherry-rate',hallProbBase:'live-prob-base'};
const missing=id=>id==='live-prob-base'?'観測待ち':'—';
function stage24RenderHall(info){
 const ok=info?.ok===true;
 const rate=n=>ok&&info.games>0&&n>0?'1/'+(info.games/n).toFixed(2):'—';
 const set=(id,value)=>{const el=document.getElementById(id);if(el&&el.textContent!==value)el.textContent=value;};
 set('stage24-hall-base',ok?(info.pending?'観測＋本人記録・保留'+info.pending+'件を除外':'観測＋本人記録'):(info?.reason||'ホール累計未入力'));
 set('stage24-hall-g',ok?info.games.toLocaleString()+'G':'—');
 set('stage24-hall-bb',ok?info.bb+'回':'—');
 set('stage24-hall-rb',ok?info.rb+'回':'—');
 set('stage24-hall-combined',ok?(info.bb+info.rb)+'回':'—');
 set('stage24-hall-bb-rate',rate(info?.bb));
 set('stage24-hall-rb-rate',rate(info?.rb));
 set('stage24-hall-combined-rate',rate(ok?info.bb+info.rb:0));
}
let lastSignature='';
function clear(){for(const target of Object.values(map)){document.getElementById(target).textContent=missing(target);}stage24RenderHall(null);for(const id of ['stage24-bb-key-rate','stage24-rb-key-rate'])document.getElementById(id).textContent='—';lastSignature='';}

function sync(){restoreMeasuredPreference();syncBonusState();syncCompletion();try{
const doc=frame.contentDocument;if(!doc||doc.readyState!=='complete'){clear();return;}
const session=doc.getElementById('playing');
if(!session||session.classList.contains('hidden')||session.hidden){
 clear();
 // A hidden P31 playing panel alone does not prove that the active session is
 // unselected: P31 may still be restoring its projection after iframe load.
 let selection=null;
 try{selection=frame.contentWindow?.__p8SessionApi?.state();}catch(_e){}
 if(!selection||!Array.isArray(selection.sessions)){
  status.textContent='実戦データを読み込み中です。';
 }else if(selection.selectedId){
  status.textContent='選択中の実戦データを同期中です。';
 }else{
  status.textContent='実戦が選択されていません。台一覧から実戦を確認してください。';
 }
 return;
}
const data={};for(const source of Object.keys(map)){const node=doc.getElementById(source);if(!node){clear();status.textContent='実戦の集計データを読み込めませんでした。';return;}data[source]=node.textContent.trim();}
// Display data and editability are independent: a lease can expire without
// changing any BB/RB/G counts. Never skip the capability/status update.
const grapeKey=document.getElementById('live-grape-key-rate'),cherryKey=document.getElementById('live-cherry-key-rate');if(grapeKey)grapeKey.textContent=data.grapeRate;if(cherryKey)cherryKey.textContent=data.cherryRate;
const signature=JSON.stringify(data);
if(signature!==lastSignature){
 lastSignature=signature;
 for(const [source,target] of Object.entries(map)){
  document.getElementById(target).textContent=data[source]||missing(target);
 }
}
// Stage12: primary rates are personal-session rates, independent of hall observations.
// Never use hall totals or measured-role denominator for bonus probabilities.
try{
 const api=frame.contentWindow?.__p8ViewsApi;
 const sess=typeof api?.personalSummary==='function'?api.personalSummary():(()=>{const view=api?.snapshot();return view?.ok?view.session:null;})();
 if(sess){
  const g=Number(sess.personalG),bb=Number(sess.bb),rb=Number(sess.rb);
  const format=(n)=>Number.isFinite(g)&&g>0&&Number.isFinite(n)&&n>0?'1/'+(g/n).toFixed(2):'—';
  document.getElementById('live-bb-rate').textContent=format(bb);
  document.getElementById('stage24-bb-key-rate').textContent=format(bb);
  document.getElementById('live-rb-rate').textContent=format(rb);
  document.getElementById('stage24-rb-key-rate').textContent=format(rb);
  document.getElementById('live-combined-rate').textContent=format(bb+rb);
  document.getElementById('live-prob-base').textContent='本人記録';
 }
}catch(_e){/* Keep the prior placeholders when the projection is unavailable. */}
try{stage24RenderHall(frame.contentWindow?.__p8ViewsApi?.hallSummary?.());}catch(_e){stage24RenderHall({reason:'台全体情報を確認できません'});}
const capability=frame.contentWindow?.__p8CountApi?.state();
if(directUncertain||hasJournal()){
 status.textContent='保存照合が必要です。記録の重複を避けるため入力停止中。';
}else if(directPending){
 status.textContent='保存処理中。ほかの操作はできません。';
}else if(!capability?.writer){
 const diagnosis=frame.contentWindow?.__p8PerfApi?.snapshot();
 status.textContent='現在は閲覧のみ可能です。'+(diagnosis?.leaseReason||'実戦の入力状態を確認してください。');
}else if(capability?.pending>0||capability?.busy){
 status.textContent='未完了の保存操作があります。保存状態を確認してください。';
}else if(capability?.ready){
 status.textContent='実戦データと同期中。記録操作ができます。';
}else{
 status.textContent='操作条件を満たしていません。実戦状態を確認してください。';
}
}catch(err){clear();status.textContent='保存機能に接続できません。同一サイトから起動してください。';}}

// Read-only tab projections. No direct IndexedDB access and no inferred payout/setting values.
const esc=v=>String(v??'—').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
let lastViewSignature='';
let stage23LastViewApi=null,stage23LastViewRevision=null;
function stage23ShouldSkipSnapshot(api,revision,signature){return !!revision&&api===stage23LastViewApi&&revision===stage23LastViewRevision&&!!signature&&signature!=='NONE';}
let historyDetailId=null;
let stage23HistoryRequestToken=0;
let stage23HistoryDirty=true;
function stage23HistoryVisible(){const panel=document.getElementById('panel-history');return !!panel&&!panel.hidden&&!document.hidden;}
async function renderSessionHistory(){
 const token=++stage23HistoryRequestToken;
 if(!stage23HistoryVisible()){stage23HistoryDirty=true;return;}
 stage23HistoryDirty=false;
 const container=document.getElementById('p8-history-content');if(!container)return;
 let api;try{api=frame.contentWindow?.__p8ViewsApi;}catch(_e){}
 if(!api?.listSessions||!api?.snapshotFor){container.textContent='実戦一覧を取得できません。保存機能の接続を確認してください。';return;}
 let sessions;try{sessions=api.listSessions();}catch(_e){container.textContent='実戦一覧を読み取れません。';return;}
 if(!Array.isArray(sessions)||!sessions.length){container.textContent='記録された実戦はありません。';return;}
 sessions.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(a.id).localeCompare(String(b.id)));
 if(historyDetailId&&!sessions.some(s=>s.id===historyDetailId))historyDetailId=null;
 const chosen=sessions.find(s=>s.id===historyDetailId)||sessions.find(s=>s.isActive)||sessions[0];
 let detail;
 try{detail=await api.snapshotFor(chosen.id);}catch(_e){detail={ok:false};}
 if(token!==stage23HistoryRequestToken||api!==frame.contentWindow?.__p8ViewsApi||!stage23HistoryVisible()){stage23HistoryDirty=true;return;}
 const heading=document.createElement('p');heading.textContent=`保存済み実戦 ${sessions.length}件・選択した実戦の訂正反映済みイベント`;
 const list=document.createElement('div');list.className='p8-history-sessions';
 const historySessionsToggle=document.createElement('button');historySessionsToggle.type='button';historySessionsToggle.className='stage14-history-sessions-toggle';
 let showAllSessions=false;
 const updateHistorySessions=()=>{const buttons=list.querySelectorAll('.p8-history-session');buttons.forEach((button,index)=>{button.hidden=!showAllSessions&&index>=3;});historySessionsToggle.textContent=showAllSessions?'最新3件だけ表示':`実戦をすべて表示（${sessions.length}件）`;historySessionsToggle.setAttribute('aria-expanded',String(showAllSessions));};
 historySessionsToggle.addEventListener('click',()=>{showAllSessions=!showAllSessions;updateHistorySessions();});
 for(const s of sessions){
  const btn=document.createElement('button');btn.type='button';btn.className='p8-history-session';
  btn.setAttribute('aria-pressed',String(s.id===chosen.id));
  btn.textContent=`${s.date||'日付不明'} ｜ ${s.store||'店舗未記録'} ｜ ${s.machine||'機種未記録'} ${s.number?s.number+'番':'台番号未登録'} ｜ ${s.personalG??'—'}G ｜ BB${s.bb??'—'} / RB${s.rb??'—'}${s.isActive?'（操作対象）':''}`;
  btn.addEventListener('click',()=>{historyDetailId=s.id;renderSessionHistory();});list.append(btn);
 }
 updateHistorySessions();
 if(sessions.length<=3)historySessionsToggle.hidden=true;
 // History selection changes the read-only preview only. Never silently switch
 // the P31 active session or apply a correction to another session.
 const actions=document.createElement('div');actions.className='p8-history-actions';
 const edit=document.createElement('button');edit.type='button';edit.textContent='この実戦を訂正対象にする';
 const advice=document.createElement('p');advice.className='p8-history-advice';
 const selectedActive=chosen.isActive===true;
 advice.textContent=selectedActive
   ? '現在の操作対象です。下の個別訂正・取消を利用できます。'
   : '現在は閲覧のみです。訂正する場合は、対象実戦への切り替えを確認してください。';
 edit.disabled=selectedActive||p8WriteBlocked();
 edit.addEventListener('click',async()=>{
   if(selectedActive||p8WriteBlocked())return;
   const api=frame.contentWindow?.__p8SessionApi;
   if(!api?.state()?.ready){advice.textContent='入力権限または保存状態を確認してください。';return;}
   const confirmationEpoch=foregroundEpoch;
   if(!await v122Confirm('この実戦を操作対象に切り替えますか？ 訂正内容は保存前に改めて確認します。'))return;
   if(!foregroundUnchanged(confirmationEpoch)||p8WriteBlocked()){advice.textContent='保存状態が変わりました。切り替えを中止しました。';return;}
   // Switching the active session is a selection operation, not an event write.
   // P31 retains ownership of the verified selection rules.
   const result=await api.select(chosen.id);
   if(result?.status==='selected'){
     historyDetailId=chosen.id;lastViewSignature='';sync();renderSessionHistory();
     sessionStatusEl.textContent='操作対象を切り替えました。';
   }else advice.textContent='対象実戦へ切り替えられません。保存状態を確認してください。';
 });
 actions.append(edit,advice);
 // Individual cancellation/restoration uses P31's committed-event validator.
 const corrections=document.createElement('div');corrections.className='p8-history-corrections v123-correction-history';const correctionSummary=document.createElement('button');correctionSummary.type='button';correctionSummary.className='v123-correction-toggle';correctionSummary.textContent='個別訂正・取消の履歴を表示';correctionSummary.setAttribute('aria-expanded','false');corrections.append(correctionSummary);let correctionRowCount=0;const showCorrections=(all)=>{corrections.querySelectorAll('.p8-correction-row').forEach((node,i)=>{node.hidden=!all&&i>=3;});correctionSummary.textContent=all?'履歴を閉じる（最新3件）':`訂正・取消の履歴をすべて表示（${correctionRowCount}件）`;correctionSummary.setAttribute('aria-expanded',String(all));};correctionSummary.addEventListener('click',()=>showCorrections(correctionSummary.getAttribute('aria-expanded')!=='true'));
 if(selectedActive){
   let capability;try{capability=frame.contentWindow?.__p8CorrectionApi?.entries();}catch(_e){}
   const h=document.createElement('h3');h.textContent='個別訂正・取消の復元';corrections.append(h);
   const hint=document.createElement('p');hint.textContent=['CLOSED_CONFIRMED','CLOSED_PENDING'].includes(chosen.status)
     ? '終了済み実戦のゲーム数・ぶどう・チェリーだけを訂正できます。終了状態は維持され、履歴に取消・復元が追記されます。'
     : '対象を確認して1操作ずつ確定します。依存する操作がある場合は訂正できません。';corrections.append(hint);
   if(capability?.sessionId===chosen.id){
     for(const item of capability.entries.slice(0,30)){
       const line=document.createElement('div');line.className='p8-correction-row';
       const name=document.createElement('span');name.textContent=`#${item.sequence} ${item.description}`;
       const btn=document.createElement('button');btn.type='button';btn.textContent=item.action==='cancel'?'取消':'取消を復元';
       btn.disabled=!item.eligible||p8WriteBlocked();btn.title=item.reason||'';btn.dataset.stage14Sequence=String(item.sequence);btn.dataset.stage14Action=item.action;const reason=document.createElement('small');reason.className='stage14-correction-reason';reason.textContent=item.reason||'現在は訂正できません';reason.hidden=!!item.eligible;name.append(reason);
       btn.addEventListener('click',async()=>{
         // Corrections share the same write gate as count, bonus, Undo and session operations.
         if(btn.disabled||p8WriteBlocked()){
           setDirectStatus('保存中または未照合の操作があります。個別訂正は実行できません。');return;
         }
         const message=`#${item.sequence} ${item.description} を${item.action==='cancel'?'取り消し':'復元'}しますか？`;
         const confirmationEpoch=foregroundEpoch;
         if(!await v122Confirm(message))return;
         // Reject approval after backgrounding, or if another writer took the gate.
         if(!foregroundUnchanged(confirmationEpoch)||p8WriteBlocked()){
           setDirectStatus('操作状態が変わりました。保存状態を確認してください。');return;
         }
         directPending=true;btn.disabled=true;updateDirectButtons();
         setDirectStatus('訂正の保存処理中…');
         try{
           let result;
           try{result=await frame.contentWindow.__p8CorrectionApi.apply(item.sequence,item.action,chosen.id);}
           catch(_e){result={status:'unknown'};}
           if(result?.status==='saved-and-refreshed'){
             lastViewSignature='';renderSessionHistory();setDirectStatus('訂正を保存し、表示を更新しました。');
           }else if(result?.status==='rejected'){
             setDirectStatus('訂正は受け付けられませんでした：'+(result.reason||'条件を確認してください'));
             renderSessionHistory();
           }else{
             directUncertain=true;
             setDirectStatus('訂正の保存結果が不明です。再操作せず、実戦画面の「保存データを確認」を使ってください。入力停止は維持します。');
           }
         }finally{directPending=false;updateDirectButtons();renderSessionHistory();}
       });
       line.append(name,btn);corrections.append(line);correctionRowCount++;line.hidden=correctionRowCount>3;
     }
   }else{const p=document.createElement('p');p.textContent='訂正機能に接続できません。';corrections.append(p);}
 }else{
   const p=document.createElement('p');p.textContent='この実戦は閲覧対象です。上の「この実戦を訂正対象にする」から切り替えてください。';corrections.append(p);
 }
 if(correctionRowCount<=3){correctionSummary.hidden=true;}else{showCorrections(false);}const detailTitle=document.createElement('h3');detailTitle.textContent=`${chosen.store||'店舗未記録'}・${chosen.number?chosen.number+'番台':'台番号未登録'}のイベント`;
 const info=document.createElement('p');info.textContent=detail?.ok?`有効イベント ${detail.events.length}件（この一覧は読み取り専用）`:'イベント詳細を読み取れません。';
 const ol=document.createElement('ol');ol.className='p8-event-list';
 if(detail?.ok){const ev=detail.events;const confirmedIds=new Set(ev.filter(e=>e.type==='BONUS_REVIEW_CONFIRMED'&&e.bonusId).map(e=>e.bonusId));
  for(const e of ev.slice().reverse()){
   const li=document.createElement('li'),label=document.createElement('span'),small=document.createElement('small');
   const names={SESSION_CREATED:'実戦開始',SEGMENT_STARTED:'区間開始',GAMES_RECORDED:'G数追加',GRAPE_COUNTED:'ぶどう',CHERRY_COUNTED:'チェリー',BONUS_AWARDED:'ボーナス当選',BONUS_COMPLETED:'ボーナス終了',HALL_SNAPSHOT_RECORDED:'ホール観測',SESSION_PAUSED:'一時中断',SESSION_RESUMED:'再開',SESSION_CLOSED_PENDING:'終了申請',SESSION_CLOSED_CONFIRMED:'終了確定',BONUS_REVIEW_CONFIRMED:'当選契機確認'};
   label.textContent=(names[e.type]||e.type)+(e.bonusType?`（${e.bonusType}）`:'')+(e.pendingReview&&!confirmedIds.has(e.bonusId)?'［保留］':'')+(e.delta!==null?` +${e.delta}G`:'');
   small.textContent=e.sequence===null?'順序不明':`#${e.sequence}`;li.append(label,small);ol.append(li);
  }
 }
 // Stage12: fold long event lists without deleting any events.
 const eventToggle=document.createElement('button');
 eventToggle.type='button';eventToggle.className='p8-event-toggle';
 const n=ol.children.length;
 const collapsed=n>5;
 const applyFold=(isFolded)=>{
   [...ol.children].forEach((li,i)=>{li.hidden=isFolded&&i>=5;});
   eventToggle.textContent=isFolded?`履歴をすべて表示（${n}件）`:'履歴を閉じる（直近5件）';
   eventToggle.setAttribute('aria-expanded',String(!isFolded));
 };
 if(collapsed){
  applyFold(true);
  eventToggle.addEventListener('click',()=>applyFold(eventToggle.getAttribute('aria-expanded')==='true'));
 }
 container.replaceChildren(heading,list,...(sessions.length>3?[historySessionsToggle]:[]),actions,corrections,detailTitle,info,...(collapsed?[eventToggle]:[]),ol);
}

let stage23DataTabKey='';
function stage23VisibleDataTab(){
 if(document.hidden)return '';
 for(const key of ['guess','graph','history']){
  const panel=document.getElementById('panel-'+key);
  if(panel&&!panel.hidden)return key;
 }
 return '';
}
function syncDataTabs(){
 const tab=stage23VisibleDataTab();
 if(!tab){stage23DataTabKey='';stage23HistoryDirty=true;return;}
 if(tab!==stage23DataTabKey){stage23DataTabKey=tab;lastViewSignature='';}
 if(tab==='history'){
  const api=frame.contentWindow?.__p8ViewsApi,revision=api?.revision?.();
  if(stage23HistoryDirty||api!==stage23LastViewApi||revision!==stage23LastViewRevision){
   stage23LastViewApi=api;stage23LastViewRevision=revision;
   void renderSessionHistory();
  }
  return;
 }
 const guess=document.getElementById('p8-guess-summary'),graph=document.getElementById('p8-graph-content'),history=document.getElementById('p8-history-content');
 if(!guess||!graph||!history)return;
 let api,revision,snapshot;try{api=frame.contentWindow?.__p8ViewsApi;revision=api?.revision?.();if(stage23ShouldSkipSnapshot(api,revision,lastViewSignature)){if(stage23HistoryDirty&&stage23HistoryVisible())void renderSessionHistory();return;}snapshot=api?.snapshot();}catch(_e){}
 if(!snapshot?.ok){
  if(lastViewSignature!=='NONE'){guess.textContent=graph.textContent=history.textContent='実戦が選択されていません。台一覧から実戦を選択してください。';lastViewSignature='NONE';}
  renderSessionHistory();
  return;
 }
 const signature=JSON.stringify(snapshot);if(signature===lastViewSignature){if(api!==stage23LastViewApi||revision!==stage23LastViewRevision)renderSessionHistory();stage23LastViewApi=api;stage23LastViewRevision=revision;return;}
 const s=snapshot.session,ev=snapshot.events;
 if(tab==='guess'){
 const rate=(count)=>s.personalG>0&&!s.hasUnmeasuredG&&s.measuredG===s.personalG&&count>0?'1/'+(s.measuredG/count).toFixed(2):'—';
 guess.innerHTML=`<p class="p8-provenance">データ元：選択中の実戦／確定記録</p><div class="p8-data-grid"><div>本人G<strong>${esc(s.personalG)}</strong></div><div>BB / RB<strong>${esc(s.bb)} / ${esc(s.rb)}</strong></div><div>ぶどう<strong>${esc(s.grape)}　${esc(rate(s.grape))}</strong></div><div>チェリー<strong>${esc(s.cherry)}　${esc(rate(s.cherry))}</strong></div></div><p>小役実測G：${esc(s.measuredG)} ／ 本人G：${esc(s.personalG)}</p><p>小役確率：${s.hasUnmeasuredG||s.measuredG!==s.personalG?'全ゲーム実測条件を満たさないため未算出':'全ゲーム実測時のみ算出'}</p><p class="p8-provenance">BB・RB限定の参考推測と、小役を含む暫定参考推測は別々に表示します。ぶどうは全ゲーム実測などの条件を満たす場合のみ使用し、チェリーは選択時のみ総合参考推測に使用します。</p>`;

 const hall=s.hallObservation;
 const useHall=!!hall&&Number.isSafeInteger(hall.totalG)&&hall.totalG>0&&Number.isSafeInteger(hall.bb)&&hall.bb>=0&&Number.isSafeInteger(hall.rb)&&hall.rb>=0&&hall.bb+hall.rb<=hall.totalG;
 const liveHall=window.JGLStage13Estimator?.hallFromEvents(ev,s.id);
 const hasLiveHall=!!liveHall?.ok && liveHall.games>0 && liveHall.bb+liveHall.rb<=liveHall.games;
 const bonusScope=hasLiveHall?{games:liveHall.games,bb:liveHall.bb,rb:liveHall.rb}:useHall?{games:hall.totalG,bb:hall.bb,rb:hall.rb}:{games:s.personalG,bb:s.bb,rb:s.rb};
 const prediction=window.P8MachineEstimator?.estimate({machine:s.machine,...bonusScope});
 const extra=window.P8SmallRoleEstimator?.estimate({machine:prediction?.machineId,games:s.personalG,bb:s.bb,rb:s.rb,grape:s.grape,measuredG:s.measuredG,hasUnmeasuredG:s.hasUnmeasuredG});
 const guessSection=document.createElement('section');guessSection.className='p8-machine-prediction';
 if(prediction?.ok){
  const h=document.createElement('h3');h.textContent=prediction.machine+'｜BB・RB限定参考推測';guessSection.append(h);
  const hallZeroStart=!!hall&&hall.totalG===0&&hall.currentG===0&&hall.bb===0&&hall.rb===0;
  const scopeLabel=hasLiveHall?'ホール累計（本人追加を自動反映）':useHall?'ホール累計（同一観測）':hallZeroStart?'朝一0G開始・本人実戦':'本人実戦（ホール累計未登録）';
  const intro=document.createElement('p');intro.textContent=`${scopeLabel}｜対象 ${prediction.games}G｜BB ${prediction.bb}・RB ${prediction.rb}`;guessSection.append(intro);
  const table=document.createElement('table');table.className='p8-prob-table';
  const tbody=document.createElement('tbody');
  for(const row of prediction.settings){
   const tr=document.createElement('tr');const c1=document.createElement('th'),c2=document.createElement('td');
   c1.textContent=`設定${row.setting}`;
   const bar=document.createElement('span');bar.className='p8-estimate-bar';bar.setAttribute('aria-hidden','true');
   const fill=document.createElement('span');fill.className='p8-estimate-fill';fill.style.width=`${Math.max(0,Math.min(100,row.percent))}%`;bar.append(fill);
   const num=document.createElement('span');num.textContent=`${row.percent.toFixed(1)}%`;num.className='p8-estimate-percent';
   c2.append(bar,num);tr.append(c1,c2);tbody.append(tr);
  }
  table.append(tbody);guessSection.append(table);
  const label=document.createElement('p');label.className='p8-estimate-disclaimer';label.textContent='表示割合は設定1〜6に同じ事前重みを置いたモデル上の相対値です。ホールの実際の設定配分・勝率を表しません。';guessSection.append(label);
  const note=document.createElement('p');note.textContent=prediction.note+' '+prediction.warning;guessSection.append(note);
  const source=document.createElement('a');source.href=prediction.source;source.target='_blank';source.rel='noopener noreferrer';source.textContent='数値の出典：北電子公式製品情報';guessSection.append(source);
 }else{
  const warn=document.createElement('p');warn.textContent='設定推測：'+(prediction?.reason||'推測エンジンを読み込めません。');guessSection.append(warn);
 }
 // BB/RB fallback is inserted only when unified estimate is unavailable.
 // Stage13 isolated read-only combined estimate. No mutation of the engine data.
 const measuredComplete=s.personalG>0&&!s.hasUnmeasuredG&&s.measuredG===s.personalG;
 const stage13Machine=window.P8MachineEstimator?.identify(s.machine);
 // Derive non-overlap cherries from existing counted cherries and confirmed bonus triggers.
 // Unknown triggers are not subtracted and are disclosed as a reliability caveat.
 const cherryRefAvailable=Array.isArray(window.JGLStage13References?.get(stage13Machine)?.nonOverlapCherry);
 const cherryDerived=window.JGLStage13CherryAuto?.derive(ev,{cherry:s.cherry,grape:s.grape,
   measuredG:s.measuredG,measuredComplete});
 const cherryAvailable=cherryRefAvailable && cherryDerived?.ok===true;
 const prefKey='juglog_stage25_q11c_qa_ui_cherry_option_fix2_v1:'+encodeURIComponent(s.id);
 let remembered=false;try{remembered=window.localStorage.getItem(prefKey)==='true';}catch(_e){}
 const cherryWanted=cherryAvailable && remembered;
 const combined=window.JGLStage13Estimator?.estimate({machine:stage13Machine,...bonusScope,
   measuredGames:measuredComplete?s.measuredG:undefined,grape:measuredComplete?s.grape:undefined,
   nonOverlapCherry:cherryWanted?cherryDerived.nonOverlap:undefined,
   nonOverlapVerified:cherryWanted});
 {
  const section=document.createElement('section');section.className='p8-machine-prediction';
  const head=document.createElement('h3');head.textContent='設定推測（BB/RB・利用可能な小役）';section.append(head);
  const desc=document.createElement('p');desc.textContent=combined?.ok?`BB/RB：${bonusScope.games}G・BB${bonusScope.bb}・RB${bonusScope.rb}／ぶどう：${combined.used.grape?s.measuredG+'G・'+s.grape+'回を使用':'未使用'}／非重複チェリー：${combined.used.nonOverlapCherry?'使用':'未使用'}`:'計算待ち：'+(combined?.reason||'推測データを確認できません。');
  section.append(desc);
  const choice=document.createElement('label');choice.className='jgl-cherry-choice';
  const check=document.createElement('input');check.type='checkbox';check.checked=cherryWanted;
  check.disabled=!cherryAvailable;check.setAttribute('aria-label','非重複チェリーを推測に含める');
  check.addEventListener('change',()=>{
    try{window.localStorage.setItem(prefKey,String(check.checked));}catch(_e){}
    lastViewSignature='';syncDataTabs();
  });
  choice.append(check,document.createTextNode(' 非重複チェリーを推測に含める（任意）'));
  section.append(choice);
  const helper=document.createElement('p');helper.className='p8-estimate-disclaimer';
  if(!cherryRefAvailable){helper.textContent='この機種はガリぞう氏の非重複チェリー参考値を確認できないため、推測には使用しません。';}
  else if(!cherryDerived?.ok){helper.textContent=cherryDerived?.reason||'チェリー計算データがありません。';}
  else {helper.textContent=`チェリー${cherryDerived.totalCherries}回 − 確認済みチェリー重複${cherryDerived.overlapping}回 ＝ 非重複チェリー${cherryDerived.nonOverlap}回（自動計算）`+
    (cherryDerived.unknown>0?`。当選契機不明・未確認${cherryDerived.unknown}件は差し引いていません。推測精度は記録内容に依存します。`:'。推測精度は利用者の記録内容に依存します。');}
  section.append(helper);
  if(combined?.ok){const table=document.createElement('table');table.className='p8-prob-table';const tbody=document.createElement('tbody');
  for(const row of combined.settings){const tr=document.createElement('tr'),th=document.createElement('th'),td=document.createElement('td');th.textContent='設定'+row.setting;td.textContent=row.percent.toFixed(1)+'%';tr.append(th,td);tbody.append(tr);}table.append(tbody);section.append(table);}
  const note=document.createElement('p');note.className='p8-estimate-disclaimer';note.textContent='機種別ぶどう参考値は暫定値。非重複チェリーは総チェリー回数から確認済みチェリー重複当選を差し引いて自動算出し、任意で使用します。当選契機不明や未確認がある場合は参考精度に注意してください。参考割合は近似値で、設定や勝率を保証しません。';section.append(note);
  if(combined?.ok){guess.append(section);}else{guess.append(guessSection);}
 }

 }
 // Legacy personal-only estimate intentionally omitted from the normal view; underlying data remains unchanged.
 if(tab==='graph'){

 // Use the same confirmed-bonus rule as the P31 projection. A pending award
 // is counted only if its BONUS_REVIEW_CONFIRMED event is effective.
 const confirmedIds=new Set(ev.filter(e=>e.type==='BONUS_REVIEW_CONFIRMED'&&e.bonusId).map(e=>e.bonusId));
 let bb=0,rb=0,pending=0;const steps=[];
 for(const e of ev){if(e.type==='BONUS_AWARDED'){
  if(e.bonusType!=='BB'&&e.bonusType!=='RB')continue;
  if(e.pendingReview && (!e.bonusId||!confirmedIds.has(e.bonusId))){pending++;continue;}
  if(e.bonusType==='BB')bb++;else rb++;
  steps.push({bb,rb});
 }}
 // A disagreement is visible rather than silently publishing an incorrect graph.
 if(bb!==s.bb||rb!==s.rb){graph.textContent='グラフ集計と保存済み確定件数に差があります。安全のため表示を停止しました。';}
 else if(!steps.length){graph.textContent=pending?'確定済み当選はありません。保留中の当選はグラフから除外しています。':'確定した当選イベントがありません。';}
 else{
  const max=Math.max(1,bb,rb),w=310,height=140,offset=15,step=Math.max(1,(w-offset*2)/Math.max(1,steps.length));
  const line=(k)=>'0,'+height+' '+steps.map((p,i)=>`${Math.round(offset+(i+1)*step)},${Math.round(height-p[k]/max*(height-18))}`).join(' ');
  graph.innerHTML=`<div class="p8-data-grid"><div>BB<strong>${bb}</strong></div><div>RB<strong>${rb}</strong></div></div><svg role="img" aria-label="確定済み当選イベント順の累積BBとRB" viewBox="0 0 320 150" width="100%" height="160" preserveAspectRatio="xMidYMid meet"><polyline fill="none" stroke="#ff7296" stroke-width="3" points="${line('bb')}"/><polyline fill="none" stroke="#73c9ff" stroke-width="3" points="${line('rb')}"/></svg><p>ピンク：BB ／ 水色：RB ／ 確定${steps.length}件${pending?' ／ 保留'+pending+'件除外':''}</p>`;
 }
 }
 lastViewSignature=signature;stage23LastViewApi=api;stage23LastViewRevision=revision;
}
frame.addEventListener('load',()=>{lastViewSignature='';stage23LastViewApi=null;stage23LastViewRevision=null;stage23SessionOptionsSignature=null;populateSessionSelect();sync();syncDataTabs();});
syncCompletion();
// Refresh history when its tab becomes visible, not on every count in Play.
const stage23HistoryPanel=document.getElementById('panel-history');
if(typeof MutationObserver==='function'){
 const observer=new MutationObserver(()=>{
  if(!stage23HistoryVisible()){stage23HistoryRequestToken++;stage23HistoryDirty=true;}
  syncDataTabs();
 });
 for(const key of ['play','guess','graph','history','settings']){
  const panel=document.getElementById('panel-'+key);
  if(panel)observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
 }
}
setInterval(()=>{if(!document.hidden){sync();syncDataTabs();updateDirectButtons();}},1200);
// Stage23: resume visible presentation promptly without changing save or lease logic.
document.addEventListener('visibilitychange',()=>{if(!document.hidden){populateSessionSelect();sync();syncDataTabs();updateDirectButtons();}});


const qaPanel=document.createElement('section');qaPanel.style.cssText='position:relative;z-index:1000;background:#173b32;color:white;padding:12px;margin:8px;border:2px solid orange';qaPanel.innerHTML='<strong>Q11-3 隔離専用・修正後回帰検証</strong><p>8,013Gの個別実戦ZIPを選択してください。</p><input type="file" id="qaFile" accept=".zip,.json"><button id="qaRun">自動回帰検証開始</button><button id="qaCopy" disabled>結果コピー</button><pre id="qaOut" style="white-space:pre-wrap;overflow-wrap:anywhere">未実施</pre>';document.body.prepend(qaPanel);
const qo=document.getElementById('qaOut'),qr=document.getElementById('qaRun'),qc=document.getElementById('qaCopy');let result=null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){for(let i=0;i<300;i++){if(document.hidden)throw Error('画面非表示');const x=fn();if(x)return x;await sleep(30);}throw Error(label+' タイムアウト');}
const ready=()=>until(()=>!directPending&&!p8WriteBlocked()&&frame.contentWindow?.__p8CountApi?.state().ready,'入力準備');
const tab=name=>{const x=document.querySelector('.bottom button[data-target="'+name+'"]');if(!x)throw Error('タブなし '+name);x.click();};
const correctionButtons=()=>Array.from(document.querySelectorAll('.p8-correction-row button[data-stage14-sequence]'));
async function history(){tab('history');await sleep(50);await renderSessionHistory();await until(()=>correctionButtons().length,'履歴表示');}
async function confirmAction(fn,approve=true){const promise=fn();const dialog=await until(()=>document.querySelector('dialog.v122-confirm[open]'),'確認');const btn=Array.from(dialog.querySelectorAll('button')).find(x=>x.textContent===(approve?'OK':'キャンセル'));if(!btn)throw Error('確認ボタンなし');btn.click();await promise;await ready();}
async function applyHistory(seq,action){await history();const btn=await until(()=>correctionButtons().find(b=>b.dataset.stage14Sequence===String(seq)&&b.dataset.stage14Action===action&&!b.disabled),'訂正候補');if(btn.closest('.p8-correction-row')?.hidden)document.querySelector('.v123-correction-toggle')?.click();await confirmAction(()=>btn.click());await history();}
function checkUpdate(){qaTrace={calls:0,ms:0};const t=performance.now();try{updateDirectButtons();return {calls:qaTrace.calls,ms:performance.now()-t};}finally{qaTrace=null;}}
qr.onclick=async()=>{qr.disabled=true;qc.disabled=true;let fatal=null,source=null,checks={},details={};const add=(k,v)=>{checks[k]=!!v;qo.textContent=Object.entries(checks).map(([k,v])=>k+' '+(v?'OK':'NG')).join('\n');if(!v)throw Error(k+' 不一致');};
try{const q=frame.contentWindow?.__q11bQA,api=frame.contentWindow?.__p8CorrectionApi;if(!q||!api)throw Error('隔離エンジン未準備');const file=document.getElementById('qaFile').files[0];if(!file)throw Error('ZIPを選択してください');source=await q.load(file);const point=source.points.at(-1);const initial=await q.seed(point.n);tab('play');sync();await ready();
details.play=checkUpdate();add('playNoCorrectionScan',details.play.calls===0);
await directCount('grape');await ready();add('grapePlus',q.state().grape===initial.grape+1);
await confirmAction(()=>correctLastFruit('grape'),false);add('grapeCancelDialog',q.state().grape===initial.grape+1);
await confirmAction(()=>correctLastFruit('grape'));add('grapeMinus',q.state().grape===initial.grape);
await directCount('cherry');await ready();add('cherryPlus',q.state().cherry===initial.cherry+1);
await confirmAction(()=>correctLastFruit('cherry'));add('cherryMinus',q.state().cherry===initial.cherry);
await directGames(50);await ready();const gAdded=q.state();add('gamesPlus',gAdded.g===initial.g+50);
await history();details.history=checkUpdate();add('historyScanRetained',details.history.calls===1&&correctionButtons().length>0);
const cap=api.entries(),target=cap.entries.find(x=>x.action==='cancel'&&x.eligible&&x.sequence===gAdded.events);if(!target)throw Error('G訂正候補なし');
await applyHistory(target.sequence,'cancel');add('gamesCancel',q.state().g===initial.g);
await applyHistory(target.sequence,'restore');add('gamesRestore',q.state().g===initial.g+50);
await history();const latest=api.entries();add('historyEligibility',correctionButtons().every(b=>{const x=latest.entries.find(e=>String(e.sequence)===b.dataset.stage14Sequence&&e.action===b.dataset.stage14Action);return b.disabled===!x?.eligible;}));
directPending=true;try{updateDirectButtons();add('historyBlockedWhilePending',correctionButtons().every(b=>b.disabled));}finally{directPending=false;updateDirectButtons();}
add('historyEnabledAfterPending',correctionButtons().some(b=>!b.disabled));
for(const name of ['guess','graph','settings','play']){tab(name);await sleep(50);const d=checkUpdate();details[name]=d;add(name+'NoCorrectionScan',d.calls===0);}
await directCount('grape');await ready();add('playAfterTabSwitch',q.state().grape===initial.grape+1);
const final=q.state();add('eventCount',final.events===initial.events+8);add('finalTotals',final.g===initial.g+50&&final.grape===initial.grape+1&&final.cherry===initial.cherry&&final.bb===initial.bb&&final.rb===initial.rb);
for(const [k,v] of Object.entries(await q.check(point.n)))add(k,v);
}catch(e){fatal=e?.message||String(e);}finally{qaTrace=null;directPending=false;}
result={sourceCommit:'0806bf99ec36a194b71bc986ab0e60b9ea79391b',scope:'isolated parent UI, real correction confirmation and engine API; pending gate simulated; no actual lease expiry or physical touch',source,checks,details,fatal,integrityPass:!fatal&&Object.values(checks).every(Boolean)};qo.textContent+=(fatal?'\n中断 '+fatal:'\n検証完了')+'\n総合 '+result.integrityPass;qc.disabled=false;};
qc.onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(result,null,2));qc.textContent='コピー済み';}catch{qo.textContent+='\n'+JSON.stringify(result,null,2);}};
})();
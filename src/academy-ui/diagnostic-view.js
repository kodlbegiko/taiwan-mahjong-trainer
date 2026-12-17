import {tileAccessibleName,tileFaceMarkup} from '../tile-visuals.js';
import {TASK_NAMES} from './public-facade.js';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(text,action,attrs='')=>'<button type="button" class="primary academy-action" data-diagnostic-action="'+action+'" '+attrs+'>'+text+'</button>';
function gradeTable(result){
  const count=o=>o.correct+' / '+o.total;
  const row=(label,b,a)=>'<tr><th scope="row">'+label+'</th><td>'+count(b)+'</td><td>'+count(a)+'</td></tr>';
  return '<h2 id="diagnostic-focus" tabindex="-1">前後作答比較</h2><div class="academy-data-table-wrap">'+
    '<table class="academy-data-table"><thead><tr><th scope="col">題型</th><th scope="col">前測全對</th><th scope="col">後測全對</th></tr></thead><tbody>'+
    Object.entries(TASK_NAMES).map(([mode,label])=>row(label,result.before.byMode[mode],result.after.byMode[mode])).join('')+
    row('合計',result.before,result.after)+'</tbody></table></div>'+
    '<p>這是同一瀏覽器兩份不同題組的結果。題組只配對部分結構特徵，未由真人校準；不能用差值證明學習效果或實戰牌技提升。</p>';
}
function prompt(view,selected){
  const q=view.question,isDiscard=q.taskType==='discard';
  const draw=(tile, interactive)=>{
    const body=tileFaceMarkup(tile),name=esc(tileAccessibleName(tile));
    return !interactive?'<span class="academy-hand-tile tile" role="img" aria-label="'+name+'">'+body+'</span>':
      '<button type="button" class="academy-choice tile" data-diagnostic-action="pick" data-tile="'+tile+
      '" aria-pressed="'+selected.includes(tile)+'" aria-label="'+name+'">'+body+'</button>';
  };
  return '<h2 id="diagnostic-focus" tabindex="-1">'+(view.phase==='before'?'前測':'後測')+' '+q.number+' / '+q.total+
    ' · '+esc(TASK_NAMES[q.taskType])+'</h2><p>'+
    (isDiscard?'選出牌效率最高的一張捨牌，再確認。':'選出全部可和牌種；若你判斷沒有，可空白提交。')+'</p>'+
    '<div class="academy-live-hand" role="group" aria-label="手牌">'+q.hand.map(t=>draw(t,false)).join('')+'</div>'+
    '<div class="academy-choice-grid" role="group" aria-label="作答選項">'+q.options.map(t=>draw(t,true)).join('')+'</div>'+
    '<p aria-live="polite">已選 '+selected.length+' 種</p>'+
    button('確認作答','submit','data-question="'+esc(q.id)+'"'+(isDiscard&&!selected.length?' disabled':''));
}
export function renderStructuralDiagnostic(view,selected=[],error=''){
  const heading='<header class="academy-page-head"><p class="academy-overline">STRUCTURAL CHECK · 獨立題組</p>'+
    '<h1 id="academy-page-heading" tabindex="-1">牌效率前後測</h1>'+
    '<p>前後各六題：何切、聽牌、多面聽各兩題。先做前測，練完再做不同牌面的後測。'+
    '兩份都交卷才顯示分數，不計入課程、能力或複習紀錄。</p></header>';
  const notice=error?'<p class="academy-alert" role="status">'+esc(error)+'</p>':'';
  const back='<button type="button" class="secondary academy-action" data-action="page" data-page="training">回牌效率練習</button>';
  let body='';
  if(view?.phase==='idle'){
    body='<h2>開始前測</h2><p>題組不重複，並避開正式題庫和可讀的本機練習歷史。'+
      '請不要提前查題；本機網頁不是防作弊考場。每個瀏覽器只保留一次比較。</p>'+
      button('開始前測','start','data-phase="before"');
  }else if(view?.phase==='pause'){
    body='<h2 id="diagnostic-focus" tabindex="-1">前測已保存</h2><p>先回去練習。想檢查表現時再開始後測，現在不顯示答案或分數。</p>'+
      button('練完了，開始後測','start','data-phase="after"');
  }else if(view?.phase==='complete')body=gradeTable(view.result);
  else if(view?.question)body=prompt(view,selected);
  return heading+'<section id="structural-diagnostic" class="academy-surface">'+notice+body+back+'</section>';
}

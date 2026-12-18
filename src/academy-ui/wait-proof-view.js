import {tileAccessibleName} from '../tile-visuals.js';

const groupName={sequence:'順子',triplet:'刻子',pair:'將眼'};
const tiles=group=>group.map(tileAccessibleName).join('、');

function eyeFailure(checks){
  if(!Array.isArray(checks))return '';
  if(!checks.length)return '<p>摸入後沒有任何對子，無法選將眼。</p>';
  const best=checks.reduce((a,b)=>b.maxMelds>a.maxMelds?b:a);
  const remaining=row=>tiles(row.leftover);
  const line=row=>'以'+tileAccessibleName(row.eye)+'作將眼，最多 '+row.maxMelds+
    ' 組面子；例如剩下 '+remaining(row)+'。';
  return '<p data-wait-best-eye="'+best.eye+'">試過每個將眼，最接近和牌的其中一種：'+line(best)+'</p>'+
    '<details class="wait-eye-details"><summary>檢查全部 '+checks.length+' 種將眼</summary>'+
    '<p>每列優先湊出最多面子；所列剩牌只是一種拆法留下的牌，可能有其他拆法。</p>'+
    '<ul>'+checks.map(row=>'<li data-wait-eye="'+row.eye+'">'+line(row)+'</li>').join('')+'</ul></details>';
}

/** A proof is present only in the graded UI. Renders an example, not every decomposition. */
export function renderWaitProof(proof){
  if(proof?.version!==1&&proof?.version!==2)return '';
  const winners=proof.winners.map(({tile,missed,eye,melds})=>
    '<li data-wait-witness="'+tile+'"><strong>'+(missed?'漏選：':'選對：')+tileAccessibleName(tile)+
    '</strong><ul><li data-witness-pair>將眼：'+tiles(eye)+'</li>'+
    melds.map(({kind,tiles:group})=>'<li data-witness-meld>'+groupName[kind]+'：'+tiles(group)+'</li>').join('')+'</ul></li>').join('');
  const wrong=proof.falseChoices.map(({tile,localGroup,eyeChecks})=>'<li data-wait-false="'+tile+'"><strong>誤選：'+
    tileAccessibleName(tile)+'</strong>。'+(localGroup?'雖可先組成'+groupName[localGroup.kind]+'（'+tiles(localGroup.tiles)+'），':'加入後，')+
    '整手仍無法拆成五面子一將眼。'+eyeFailure(eyeChecks)+'</li>').join('');
  return '<details class="explanation-panel" data-wait-proof="v'+proof.version+'"><summary>為什麼這張能和、那張不能？</summary>'+
    '<p>每張可和牌只列一種完整拆法。先看將眼，再核對五組面子；不是唯一拆法，也不估計牌牆機率。</p>'+
    '<ul class="wait-witnesses">'+winners+'</ul>'+(wrong?'<p><strong>再看誤選</strong></p><ul>'+wrong+'</ul>':'')+'</details>';
}

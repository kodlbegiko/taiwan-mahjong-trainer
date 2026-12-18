import {tileAccessibleName} from '../tile-visuals.js';

const groupName={sequence:'順子',triplet:'刻子',pair:'將眼'};
const tiles=group=>group.map(tileAccessibleName).join('、');

/** A proof is present only in the graded UI. Renders an example, not every decomposition. */
export function renderWaitProof(proof){
  if(proof?.version!==1)return '';
  const winners=proof.winners.map(({tile,missed,eye,melds})=>
    '<li data-wait-witness="'+tile+'"><strong>'+(missed?'漏選：':'選對：')+tileAccessibleName(tile)+
    '</strong><ul><li data-witness-pair>將眼：'+tiles(eye)+'</li>'+
    melds.map(({kind,tiles:group})=>'<li data-witness-meld>'+groupName[kind]+'：'+tiles(group)+'</li>').join('')+'</ul></li>').join('');
  const wrong=proof.falseChoices.map(({tile,localGroup})=>'<li data-wait-false="'+tile+'"><strong>誤選：'+
    tileAccessibleName(tile)+'</strong>。'+(localGroup?'雖可先組成'+groupName[localGroup.kind]+'（'+tiles(localGroup.tiles)+'），':'加入後，')+
    '整手仍無法拆成五面子一將眼。</li>').join('');
  return '<details class="explanation-panel" data-wait-proof="v1"><summary>為什麼這張能和、那張不能？</summary>'+
    '<p>每張可和牌只列一種完整拆法。先看將眼，再核對五組面子；不是唯一拆法，也不估計牌牆機率。</p>'+
    '<ul class="wait-witnesses">'+winners+'</ul>'+(wrong?'<p><strong>再看誤選</strong></p><ul>'+wrong+'</ul>':'')+'</details>';
}

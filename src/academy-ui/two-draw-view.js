import {tileAccessibleName,tileFaceMarkup} from '../tile-visuals.js';
const tile=t=>tileAccessibleName(t);
const button=(label,action,attrs='')=>'<button class="secondary academy-action" type="button" data-action="'+action+'" '+attrs+'>'+label+'</button>';
const rows=proof=>proof.routes.map(r=>'<tr data-two-draw-route="'+r.discard+'"><th scope="row">'+tile(r.discard)+
  '</th><td>1</td><td>'+r.immediate+'</td><td>'+r.wins+' / '+r.total+'</td></tr>').join('');

function branches(proof){
  return proof.routes.map(r=>'<details class="explanation-panel"><summary>切'+tile(r.discard)+'：第一摸後怎麼選？</summary>'+
    '<p>每列只看第一摸後手牌；捨牌相同效果時列其中一種。第二摸還未知。</p>'+
    '<ul>'+r.firstDraws.filter(x=>x.remaining>0).map(x=>'<li>摸'+tile(x.tile)+'（'+x.copies+' 張）後切'+
      tile(x.nextDiscard)+'：第二摸可和 '+x.waits.map(w=>tile(w.tile)+' × '+w.copies).join('、')+'</li>').join('')+
    '</ul></details>').join('');
}
export function renderTwoDrawExample(example,proof){
  const top='<header class="academy-page-head"><p class="academy-overline">牌效率 · 同分示例</p>'+
    '<h1 id="academy-page-heading" tabindex="-1">同分何切：多看一摸</h1>'+
    '<p>先選要捨哪張。一巡評分並列時，再看哪些第一摸能留下更多第二摸和牌路線。這是示例，不記入成績或前後測。</p></header>';
  const hand='<div class="academy-live-hand" role="group" aria-label="手牌">'+example.hand.map(t=>
    '<span class="tile academy-hand-tile" role="img" aria-label="'+tile(t)+'">'+tileFaceMarkup(t)+'</span>').join('')+'</div>';
  const options='<div class="academy-choice-grid" role="group" aria-label="選擇捨牌">'+example.options.map(t=>
    '<button class="academy-choice tile" type="button" data-action="two-draw-pick" data-tile="'+t+
    '" aria-label="捨'+tile(t)+'"'+(proof?' disabled':'')+'>'+tileFaceMarkup(t)+'</button>').join('')+'</div>';
  const feedback=proof?'<div id="two-draw-result" tabindex="-1"><h3>第一摸同分，兩摸結果不一定相同</h3>'+
    '<p>你切'+tile(proof.chosen)+'：'+proof.chosenShanten+' 向聽，'+proof.chosenCopies+' 張有效進張。'+
    (proof.oneTurnGrade==='perfect'?'原評分仍是並列最佳。':'這張不是一巡最佳；下表只比較一巡並列的捨牌。')+'</p>'+
    '<div class="academy-data-table-wrap"><table class="academy-data-table"><thead><tr><th scope="col">捨牌</th>'+
    '<th scope="col">向聽</th><th scope="col">第一摸有效張</th><th scope="col">兩摸和牌有序組合</th></tr></thead>'+
    '<tbody>'+rows(proof)+'</tbody></table></div>'+
    '<p>假設只從未見牌中摸兩次、不放回；選完第一摸後的捨牌才看第二摸。不算其他玩家、花牌、副露、台數或放槍，這不是實戰勝率。</p>'+
    branches(proof)+(example.number+1<example.total?button('下一副示例','two-draw-next'):'<p>四副示例已看完。</p>')+'</div>':'';
  return top+'<section class="academy-surface"><h2 id="two-draw-prompt" tabindex="-1">示例 '+(example.number+1)+' / '+example.total+
    '</h2>'+hand+options+feedback+button('返回牌效率練習','page','data-page="training"')+'</section>';
}

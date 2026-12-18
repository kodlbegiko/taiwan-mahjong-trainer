import {knownTileCounts,toCounts} from '../tiles.js';
import {findWinningDecomposition,winningTiles} from './waits.js';

function localGroup(hand,tile){
  const counts=toCounts(hand);
  if(tile<27){
    for(let start=tile-2;start<=tile;start++){
      if(start<0||start%9>6||Math.floor(start/9)!==Math.floor(tile/9))continue;
      const tiles=[start,start+1,start+2];
      if(tiles.every(x=>x===tile||counts[x]>0))return {kind:'sequence',tiles};
    }
  }
  if(counts[tile]>=2)return {kind:'triplet',tiles:[tile,tile,tile]};
  if(counts[tile]>=1)return {kind:'pair',tiles:[tile,tile]};
  return null;
}

/** Derived after submission; does not alter canonical grades or stored records. */
export function buildWaitProof(exercise,chosen){
  if(!exercise||!['tenpai','multi_wait'].includes(exercise.taskType))throw new TypeError('只支援聽張題拆解');
  const {hand,visibleTiles,answer}=exercise;
  const remaining=knownTileCounts(hand,visibleTiles);
  if(!Array.isArray(chosen)||new Set(chosen).size!==chosen.length||
     chosen.some(tile=>!Number.isInteger(tile)||tile<0||tile>=remaining.length||remaining[tile]===4)){
    throw new RangeError('作答含不合法或已用盡的牌');
  }
  const exact=winningTiles(hand,visibleTiles);
  if(!exact.length||JSON.stringify(exact)!==JSON.stringify(answer.winningTiles)||
     JSON.stringify(exact.map(x=>x.tile))!==JSON.stringify(answer.expectedTiles)){
    throw new RangeError('拆解與正式聽張答案不符');
  }
  const winners=exact.map(item=>{
    const shape=findWinningDecomposition([...hand,item.tile]);
    if(!shape)throw new Error('正式答案缺少完整和牌拆法');
    return {...item,missed:!chosen.includes(item.tile),...shape};
  });
  const winningSet=new Set(exact.map(x=>x.tile));
  const falseChoices=chosen.filter(tile=>!winningSet.has(tile)).sort((a,b)=>a-b).map(tile=>({
    tile,localGroup:localGroup(hand,tile),
  }));
  return {version:1,winners,falseChoices};
}

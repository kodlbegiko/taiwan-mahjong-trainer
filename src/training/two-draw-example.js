import {knownTileCounts} from '../tiles.js';
import {rankDiscards,gradeAnswer} from '../practice.js';
import {improvingDraws} from '../shanten.js';
import {isWinningHand} from './waits.js';

const CASES=[
  [37,[1,1,1,1,2,2,4,4,4,5,7,7,13,13,13,17,17]],
  [57,[2,2,2,5,11,11,12,15,16,17,19,20,21,25,31,31,31]],
  [98,[6,7,7,8,19,20,20,20,20,22,23,24,24,27,29,29,29]],
  [181,[1,1,1,3,3,5,5,6,7,8,15,15,25,25,31,31,31]],
];
const cache=new Map();
const remove=(hand,tile)=>{
  const i=hand.indexOf(tile);
  if(i<0)throw new RangeError('捨牌不在手中');
  return [...hand.slice(0,i),...hand.slice(i+1)];
};

/** Exact ordered-copy counting, ONLY for a closed one-shanten hand after the
 * first discard. Own draws only. The middle discard cannot see the last draw. */
export function countTwoDrawRoute(hand17,discard,visible=[]){
  const known=knownTileCounts(hand17,visible);
  const pool=Array.from(known,n=>4-n);
  const size=pool.reduce((sum,n)=>sum+n,0);
  const start=remove(hand17,discard);
  const initial=improvingDraws(start,[...visible,discard]);
  if(initial.shanten!==1)throw new RangeError('兩摸和牌示例僅支援捨牌後一向聽');

  // If a target can be reached in two extra tiles from one shanten, the
  // first draw necessarily contributes one of the two missing target tiles.
  let wins=0;
  const firstDraws=size<2?[]:initial.draws.map(({tile,count})=>{
    if(count!==pool[tile])throw new Error('第一摸與未見牌池不一致');
    const nextHand=[...start,tile];
    const nextPool=pool.map((n,i)=>n-(i===tile?1:0));
    let best=null;
    for(const nextDiscard of [...new Set(nextHand)].sort((a,b)=>a-b)){
      const held=remove(nextHand,nextDiscard);
      const waits=[];
      for(let next=0;next<34;next++){
        if(nextPool[next]>0&&isWinningHand([...held,next])){
          waits.push({tile:next,copies:nextPool[next]});
        }
      }
      const remaining=waits.reduce((sum,x)=>sum+x.copies,0);
      if(!best||remaining>best.remaining)best={nextDiscard,remaining,waits};
    }
    wins+=count*best.remaining;
    return {tile,copies:count,...best};
  });
  return {discard,immediate:initial.copies,wins,total:size*(size-1),firstDraws};
}

function getCase(number){
  if(!Number.isInteger(number)||number<0||number>=CASES.length)throw new RangeError('找不到指定的兩摸示例');
  return CASES[number];
}
export function twoDrawExample(number){
  const [id,hand]=getCase(number);
  return {id,number,total:CASES.length,hand:[...hand],options:[...new Set(hand)]};
}

export function revealTwoDrawExample(number,chosen){
  const [id,hand]=getCase(number);
  if(!cache.has(id)){
    const ranking=rankDiscards(hand);
    const immediate=ranking[0];
    const tied=ranking.filter(x=>x.shanten===immediate.shanten&&x.copies===immediate.copies);
    if(immediate.shanten!==1||tied.length<2)throw new Error('兩摸示例的原評分已變更');
    const routes=tied.map(({tile})=>countTwoDrawRoute(hand,tile));
    if(new Set(routes.map(x=>x.wins)).size<2)throw new Error('兩摸示例沒有可比較的差異');
    cache.set(id,{ranking,routes});
  }
  const {ranking,routes}=cache.get(id);
  const original=gradeAnswer(ranking,chosen);
  return {
    chosen,oneTurnGrade:original.grade,chosenShanten:original.answer.shanten,
    chosenCopies:original.answer.copies,routes:JSON.parse(JSON.stringify(routes)),
  };
}

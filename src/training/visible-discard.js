import {createExercise} from './exercises.js';
import {rankDiscards} from '../practice.js';
import {isWinningHand} from './waits.js';
import {handShapeKey,isDiagnosticReservedHand} from './diagnostic-bank.js';

// Fixed counterexamples chosen only when the same hand has disjoint best
// discard sets before/after using the supplied public tiles.
const BANK = [
  [135,"intermediate",[6,6,19,19],"ex3-026b36b3-0"],
  [199,"intermediate",[31,31,32,32],"ex3-4cadc6ab-0"],
  [343,"intermediate",[2,2,7,7,20,20,20],"ex3-f358aa18-0"],
  [358,"intermediate",[0,0,13,13,13,33,33],"ex3-48dcc926-0"],
  [593,"intermediate",[6,6,7,7,7,26,26],"ex3-cff0be56-0"],
  [798,"intermediate",[2,2,16,16,16,19,19],"ex3-736af5ab-0"],
];
const cache=new Map();
const legacyIdentities=new Map(BANK.map(([number,,,id])=>[id,'visible-discard-v1-'+number]));
export function isVisibleDiscardDrillExercise(exercise){
  return typeof exercise?.seed==='string'&&legacyIdentities.get(exercise.id)===exercise.seed;
}
const bestSet=ranking=>ranking.filter(x=>x.shanten===ranking[0].shanten&&x.copies===ranking[0].copies);

function compareRow(before,after){
  if(before.tile!==after.tile||before.shanten!==after.shanten)throw new Error('同一張捨牌的結構向聽不一致');
  const newDraws=new Map(after.draws.map(x=>[x.tile,x.count]));
  const reductions=before.draws.map(x=>({tile:x.tile,count:x.count-(newDraws.get(x.tile)??0)}))
    .filter(x=>x.count>0);
  if(reductions.reduce((n,x)=>n+x.count,0)!==before.copies-after.copies)throw new Error('進張扣除不一致');
  return {tile:before.tile,shanten:before.shanten,before:before.copies,after:after.copies,reductions};
}

/** Compares the SAME hand; no new score or synthetic Exercise snapshot. */
export function explainVisibleDiscard(exercise){
  if(exercise?.taskType!=='discard'||!exercise.visibleTiles.length)return null;
  const without=rankDiscards(exercise.hand,[]);
  const withPublic=exercise.answer.ranking;
  const old=bestSet(without),current=bestSet(withPublic);
  if(old.some(x=>current.some(y=>x.tile===y.tile)))return null;
  const left=old[0],right=current[0];
  if(left.shanten!==right.shanten)throw new Error('公開牌不能改變結構向聽');
  return {
    previousBest:old.map(x=>x.tile),currentBest:current.map(x=>x.tile),
    rows:[compareRow(left,withPublic.find(x=>x.tile===left.tile)),
      compareRow(without.find(x=>x.tile===right.tile),right)],
  };
}

export function nextVisibleDiscardDrill(seen=new Set()){
  for(const [number,level,visibleTiles,id] of BANK){
    if(!cache.has(id)){
      const ex=createExercise({seed:'visible-discard-v1-'+number,level,taskType:'discard',visibleTiles});
      if(ex.id!==id||isDiagnosticReservedHand(ex.hand)||isWinningHand(ex.hand)||!explainVisibleDiscard(ex)){
        throw new Error('公開牌何切缺少可核對的反轉證據');
      }
      cache.set(id,{exercise:ex,shape:handShapeKey(ex.hand)});
    }
    const {exercise,shape}=cache.get(id);
    if(!seen.has(shape))return JSON.parse(JSON.stringify(exercise));
  }
  return null;
}

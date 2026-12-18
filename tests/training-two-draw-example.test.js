import test from 'node:test';
import assert from 'node:assert/strict';
import {countTwoDrawRoute,twoDrawExample,revealTwoDrawExample} from '../src/training/two-draw-example.js';
import {rankDiscards} from '../src/practice.js';
import {shanten} from '../src/shanten.js';
import {toCounts,sortTiles} from '../src/tiles.js';
import {generateTenpaiHand} from '../src/training/waits.js';
import {createSeededRandom,randomInt} from '../src/training/random.js';
import {handShapeKey,isDiagnosticReservedHand} from '../src/training/diagnostic-bank.js';
import {createExercise} from '../src/training/exercises.js';
import {BANK_SPEC} from '../src/academy/catalog.js';
import {listScenarioQuestionRefs,getScenarioPublicQuestion} from '../src/academy/scenario-scorers.js';
import {nextMistakeDrill} from '../src/training/mistake-drills.js';
import {nextVisibleDiscardDrill} from '../src/training/visible-discard.js';
const remove=(a,t)=>{const b=[...a];b.splice(b.indexOf(t),1);return b;};

test('fixed examples are reproducible, isolated from existing banks, and separate the official first-draw tie',()=>{
  const other=new Set(BANK_SPEC.map(x=>handShapeKey(createExercise({
    seed:x.seed,index:x.index,taskType:x.taskType,level:x.legacyLevel,
  }).hand)));
  for(const ref of listScenarioQuestionRefs())other.add(handShapeKey(getScenarioPublicQuestion(ref).prompt.legacyHand));
  for(const kind of ['higher-shanten','lower-ukeire','missed-winning-tile','false-winning-tile','visible']){
    const seen=new Set();
    let q;
    while((q=kind==='visible'?nextVisibleDiscardDrill(seen):nextMistakeDrill(kind,seen))){
      const k=handShapeKey(q.hand);seen.add(k);other.add(k);
    }
  }
  for(let i=0;i<4;i++){
    const e=twoDrawExample(i),k=handShapeKey(e.hand);
    assert.ok(!other.has(k)&&!isDiagnosticReservedHand(e.hand));
    other.add(k);
    const rng=createSeededRandom('next-draw-quality-v1-'+e.id);
    const original=generateTenpaiHand(rng);
    original.splice(randomInt(original.length,rng),1);
    for(let j=0;j<2;j++){
      const counts=toCounts(original),allowed=Array.from({length:34},(_,t)=>t).filter(t=>counts[t]<4);
      original.push(allowed[randomInt(allowed.length,rng)]);
    }
    assert.deepEqual(sortTiles(original),e.hand);
    assert.deepEqual(Object.keys(e).sort(),['hand','id','number','options','total']);
    const ranking=rankDiscards(e.hand),best=ranking[0];
    const p=revealTwoDrawExample(i,best.tile);
    assert.equal(p.oneTurnGrade,'perfect');
    assert.ok(p.routes.every(r=>r.immediate===best.copies&&r.total===119*118));
    assert.ok(new Set(p.routes.map(r=>r.wins)).size>=2);
  }
  const proof=revealTwoDrawExample(0,7);
  assert.equal(proof.oneTurnGrade,'perfect','八萬仍屬原評分並列');
  assert.deepEqual(proof.routes.map(r=>[r.discard,r.immediate,r.wins,r.total]),[[2,16,96,14042],[7,16,80,14042]]);
  assert.deepEqual(proof.routes.map(r=>r.firstDraws.find(d=>d.tile===17).remaining),[8,4]);
});

test('counts exact ordered physical copies on a tiny pool without seeing the second draw',()=>{
  const hand=twoDrawExample(0).hand, known=toCounts(hand);
  const pool=[0,0,3,3,6,7,17,17];
  const limited=toCounts(pool),visible=[];
  for(let t=0;t<34;t++){
    assert.ok(known[t]+limited[t]<=4);
    for(let j=0;j<4-known[t]-limited[t];j++)visible.push(t);
  }
  let nums=[];
  for(const discard of [2,7]){
    const held=remove(hand,discard);
    // Independent check considers every first draw and counts separate copies.
    let expected=0;
    for(const [i,first] of pool.entries()){
      const current=[...held,first];
      expected+=Math.max(...[...new Set(current)].map(mid=>{
        const beforeSecond=remove(current,mid);
        return pool.filter((last,j)=>i!==j&&shanten([...beforeSecond,last])===-1).length;
      }));
    }
    const observed=countTwoDrawRoute(hand,discard,visible);
    assert.deepEqual([observed.wins,observed.total],[expected,pool.length*(pool.length-1)]);
    nums.push(expected);
  }
  assert.ok(nums.every(n=>n>0));
});

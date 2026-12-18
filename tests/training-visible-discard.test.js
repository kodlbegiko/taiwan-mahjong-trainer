import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,replayExercise} from '../src/training/exercises.js';
import {explainVisibleDiscard,nextVisibleDiscardDrill} from '../src/training/visible-discard.js';
import {rankDiscards,gradeAnswer} from '../src/practice.js';
import {nextMistakeDrill} from '../src/training/mistake-drills.js';
import {handShapeKey,isDiagnosticReservedHand} from '../src/training/diagnostic-bank.js';
import {BANK_SPEC} from '../src/academy/catalog.js';
import {listScenarioQuestionRefs,getScenarioPublicQuestion} from '../src/academy/scenario-scorers.js';

test('six disjoint and replayable public-tile cases reverse the best answer on the same hand',()=>{
  const forbidden=new Set(BANK_SPEC.map(x=>handShapeKey(createExercise({
    seed:x.seed,index:x.index,taskType:x.taskType,level:x.legacyLevel,
  }).hand)));
  for(const ref of listScenarioQuestionRefs())forbidden.add(handShapeKey(getScenarioPublicQuestion(ref).prompt.legacyHand));
  for(const tag of ['higher-shanten','lower-ukeire','missed-winning-tile','false-winning-tile']){
    const visited=new Set();
    let drill;
    while((drill=nextMistakeDrill(tag,visited))){
      const key=handShapeKey(drill.hand);
      visited.add(key);forbidden.add(key);
    }
  }
  const seen=new Set();
  for(let i=0;i<6;i++){
    const ex=nextVisibleDiscardDrill(seen),key=handShapeKey(ex.hand);
    assert.ok(!seen.has(key)&&!forbidden.has(key)&&!isDiagnosticReservedHand(ex.hand));
    seen.add(key);
    assert.deepEqual(replayExercise(ex),ex);
    const evidence=explainVisibleDiscard(ex);
    assert.deepEqual(evidence.currentBest,ex.answer.optimalTiles);
    assert.ok(evidence.previousBest.every(tile=>!evidence.currentBest.includes(tile)));
    assert.ok(evidence.previousBest.every(tile=>gradeAnswer(ex.answer.ranking,tile).grade==='acceptable'));
    const [before,after]=evidence.rows;
    assert.equal(before.shanten,after.shanten);
    assert.ok(before.before>after.before&&before.after<after.after);
    for(const r of evidence.rows){
      assert.equal(r.reductions.reduce((n,x)=>n+x.count,0),r.before-r.after);
      assert.ok(r.reductions.every(x=>ex.visibleTiles.filter(tile=>tile===x.tile).length===x.count));
    }
  }
  assert.equal(nextVisibleDiscardDrill(seen),null);
});
test('pinned example compares 南 and 二索 at the same three shanten; original formal grade is unchanged',()=>{
  const ex=nextVisibleDiscardDrill();
  assert.equal(ex.id,'ex3-026b36b3-0');
  const result=explainVisibleDiscard(ex),[south,twoBamboo]=result.rows;
  assert.deepEqual([south.tile,south.shanten,south.before,south.after],[28,3,42,40]);
  assert.deepEqual([twoBamboo.tile,twoBamboo.shanten,twoBamboo.before,twoBamboo.after],[19,3,41,41]);
  assert.equal(gradeAnswer(rankDiscards(ex.hand),28).grade,'perfect');
  assert.equal(gradeAnswer(ex.answer.ranking,28).grade,'acceptable');
  assert.equal(gradeAnswer(ex.answer.ranking,19).grade,'perfect');
  assert.equal(explainVisibleDiscard({...ex,visibleTiles:[]}),null);
});

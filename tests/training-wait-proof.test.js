import test from 'node:test';
import assert from 'node:assert/strict';
import {findWinningDecomposition,winningTiles} from '../src/training/waits.js';
import {buildWaitProof} from '../src/training/wait-proof.js';
import {getCanonicalExercise} from '../src/academy/question-internal.js';
import {gradeAcademyQuestion,toPublicQuestion} from '../src/academy/questions.js';
import {createExercise,replayExercise} from '../src/training/exercises.js';
import {sortTiles} from '../src/tiles.js';
import {shanten} from '../src/shanten.js';

function assertWitness(full,{eye,melds}){
  assert.equal(eye.length,2);
  assert.equal(eye[0],eye[1]);
  assert.equal(melds.length,5);
  for(const {kind,tiles:[a,b,c]} of melds){
    if(kind==='triplet')assert.equal(a===b&&b===c,true);
    else{
      assert.equal(kind,'sequence');
      assert.ok(a<27&&a%9<=6&&b===a+1&&c===b+1);
    }
  }
  assert.deepEqual(sortTiles([...eye,...melds.flatMap(x=>x.tiles)]),sortTiles(full));
}

test('official missed and wrong waits carry exact decompositions only after grading',()=>{
  const ref={questionId:'academy-q-002',questionVersion:'1.0.0'};
  const ex=getCanonicalExercise(ref.questionId);
  const key='academy.wait-proof';
  assert.ok(!JSON.stringify(toPublicQuestion(ref)).includes(key));
  const wrong=gradeAcademyQuestion(ref,[19,24]);
  const proof=wrong.explanation.extensions[key];
  assert.equal(proof.version,1);
  assert.deepEqual(proof.winners.map(w=>({tile:w.tile,missed:w.missed})),[
    {tile:19,missed:false},{tile:20,missed:true},{tile:23,missed:true},
  ]);
  for(const w of proof.winners)assertWitness([...ex.hand,w.tile],w);
  assert.deepEqual(proof.falseChoices,[{tile:24,localGroup:{kind:'sequence',tiles:[22,23,24]}}]);
  assert.equal(findWinningDecomposition([...ex.hand,24]),null);
  assert.ok(shanten([...ex.hand,24])>=0);
  assert.deepEqual(replayExercise(ex),ex);
});

test('witnesses conserve exactly 17 tiles over generated hands, do not invent wins, and are deterministic',()=>{
  let total=0;
  for(let i=0;i<40;i++){
    const ex=createExercise({seed:'wait-witness-oracle-'+i,taskType:i%2?'tenpai':'multi_wait'});
    const proof=buildWaitProof(ex,[]);
    assert.deepEqual(proof,buildWaitProof(ex,[]));
    for(const w of proof.winners){
      const full=[...ex.hand,w.tile];
      assertWitness(full,w);
      assert.equal(shanten(full),-1);
      total++;
    }
    for(const t of [0,10,19,27]){
      if(ex.hand.filter(x=>x===t).length===4)continue;
      const full=[...ex.hand,t],w=findWinningDecomposition(full);
      assert.equal(Boolean(w),shanten(full)===-1);
    }
  }
  assert.ok(total>=60);
});

test('proof excludes exhausted visible tiles and rejects contradictory or illegal choices',()=>{
  const original=getCanonicalExercise('academy-q-002');
  const ex=structuredClone(original);
  ex.visibleTiles=[20,20,20,20];
  ex.answer.winningTiles=winningTiles(ex.hand,ex.visibleTiles);
  ex.answer.expectedTiles=ex.answer.winningTiles.map(w=>w.tile);
  const proof=buildWaitProof(ex,[19]);
  assert.deepEqual(proof.winners.map(w=>w.tile),[19,23]);
  assert.throws(()=>buildWaitProof(ex,[20]),/已用盡/);
  assert.throws(()=>buildWaitProof(ex,[19,19]),/不合法/);
  assert.throws(()=>buildWaitProof({...ex,answer:original.answer},[]),/答案不符/);
});

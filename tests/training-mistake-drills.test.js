import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,replayExercise} from '../src/training/exercises.js';
import {nextMistakeDrill,nextMixedPracticeDrill} from '../src/training/mistake-drills.js';
import {mistakeFocusesFor,practiceDrillKindsForSkill} from '../src/training/mistake-types.js';
import {handShapeKey,isDiagnosticReservedHand} from '../src/training/diagnostic-bank.js';
import {BANK_SPEC} from '../src/academy/catalog.js';
import {listScenarioQuestionRefs,getScenarioPublicQuestion} from '../src/academy/scenario-scorers.js';

const groups=['higher-shanten','lower-ukeire','missed-winning-tile','false-winning-tile'];

test('all focused drills have a reproducible contrast, are distinct and avoid formal and diagnostic hands',()=>{
  const formal=new Set(BANK_SPEC.map(s=>handShapeKey(createExercise({
    seed:s.seed,index:s.index,taskType:s.taskType,level:s.legacyLevel,
  }).hand)));
  for(const ref of listScenarioQuestionRefs()){
    formal.add(handShapeKey(getScenarioPublicQuestion(ref).prompt.legacyHand));
  }
  const all=new Set();
  for(const group of groups){
    const viewed=new Set();
    for(let i=0;i<6;i++){
      const e=nextMistakeDrill(group,viewed);
      const shape=handShapeKey(e.hand);
      assert.ok(!viewed.has(shape)&&!formal.has(shape)&&!all.has(shape)&&!isDiagnosticReservedHand(e.hand));
      all.add(shape);viewed.add(shape);
      assert.deepEqual(replayExercise(e),e);
      const best=e.answer.ranking?.[0];
      if(group==='higher-shanten')assert.ok(e.answer.ranking.some(r=>r.shanten>best.shanten&&r.copies>best.copies));
      if(group==='lower-ukeire')assert.ok(e.answer.ranking.some(r=>r.shanten===best.shanten&&r.copies<best.copies));
      if(group==='missed-winning-tile')assert.ok(e.answer.expectedTiles.length>=3);
      if(group==='false-winning-tile'){
        const sequences=Array.from({length:27},(_,i)=>i).filter(i=>i%9<7).map(i=>[i,i+1,i+2]);
        assert.ok(sequences.some(seq=>seq.some(tile=>!e.answer.expectedTiles.includes(tile)&&
          e.hand.filter(t=>t===tile).length<4&&seq.filter(t=>t!==tile).every(t=>e.hand.includes(t)))));
      }
    }
    assert.equal(nextMistakeDrill(group,viewed),null,'known hands cannot be marketed as unseen');
  }
  assert.equal(all.size,24);
});

test('does not suggest unsupported, scenario, or mismatched explanations',()=>{
  assert.deepEqual(mistakeFocusesFor(['__proto__','higher-shanten','higher-shanten','missed-winning-tile'],'discard'),
    ['higher-shanten']);
  assert.deepEqual(mistakeFocusesFor(['false-winning-tile','missed-winning-tile'],'tenpai'),
    ['false-winning-tile','missed-winning-tile']);
  assert.deepEqual(mistakeFocusesFor(['higher-shanten'],'scenario'),[]);
  assert.equal(nextMistakeDrill('__proto__'),null);
});

test('mixed practice alternates the task families over fresh hands, without changing the input set',()=>{
  const visited=new Set();
  let previous=null;
  const list=[];
  for(let i=0;i<24;i++){
    const q=nextMixedPracticeDrill(previous,visited);
    const shape=handShapeKey(q.exercise.hand);
    assert.ok(!visited.has(shape));
    assert.equal(visited.size,i);
    visited.add(shape);
    previous=q.kind;
    list.push(q.exercise.taskType);
  }
  assert.deepEqual(list,Array(6).fill(['discard','multi_wait','discard','tenpai']).flat());
  assert.equal(nextMixedPracticeDrill(previous,visited),null);
});

test('if a lane is already seen, mixed ignores its same-shape hands and keeps the canonical exercise',()=>{
  const first=nextMistakeDrill('missed-winning-tile');
  const seen=new Set([handShapeKey(first.hand)]);
  const next=nextMixedPracticeDrill('higher-shanten',seen);
  assert.equal(next.kind,'missed-winning-tile');
  assert.notEqual(next.exercise.id,first.id);
  assert.deepEqual(replayExercise(next.exercise),next.exercise);
  assert.equal(seen.size,1);
});

test('diagnostic skills are explicitly mapped to validated drill choices, not guessed error causes',()=>{
  const expected={
    'efficiency.shanten':['higher-shanten'],
    'efficiency.ukeire':['lower-ukeire'],
    'efficiency.discard':['higher-shanten','lower-ukeire'],
    'waits.enumeration':['missed-winning-tile','false-winning-tile'],
    'waits.multi':['missed-winning-tile'],
  };
  for(const [tagId,kinds] of Object.entries(expected)){
    assert.deepEqual(practiceDrillKindsForSkill(tagId),kinds);
    for(const kind of kinds)assert.ok(nextMistakeDrill(kind));
  }
  for(const key of ['public.visible-count','strategy.risk-awareness','__proto__',null]){
    assert.deepEqual(practiceDrillKindsForSkill(key),[]);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {BANK_SPEC} from '../../src/academy/catalog.js';
import {listScenarioQuestionRefs,getScenarioPublicQuestion} from '../../src/academy/scenario-scorers.js';
import {createExercise,createLivePracticeExercise} from '../../src/training/exercises.js';
import {isWinningHand} from '../../src/training/waits.js';
import {DIAGNOSTIC_FORMS,handShapeKey,isDiagnosticReservedHand} from '../../src/training/diagnostic-bank.js';
import {createStructuralDiagnostic,DIAGNOSTIC_STORAGE_KEY} from '../../src/academy/structural-diagnostic.js';

const {before,after}=DIAGNOSTIC_FORMS;
const fixture=s=>createExercise({seed:s.seed,taskType:s.taskType,level:'intermediate'});
const answer=e=>e.taskType==='discard'?e.answer.optimalTiles[0]:e.answer.expectedTiles;
const match=e=>e.taskType==='discard'?
  [e.answer.ranking[0].shanten,Math.floor(e.answer.ranking[0].copies/6),e.answer.optimalTiles.length].join(':'):
  [e.answer.expectedTiles.length,e.answer.winningTiles.reduce((sum,x)=>sum+x.copies,0)].join(':');
function store(){
  const map=new Map([['tw-mahjong-trainer:archive:v3','original!'],['tw-mahjong-master-academy:state:v1','original!']]);
  return {map,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
}
test('paired diagnostic is disjoint from all formal structural and scenario shapes',()=>{
  const all=[...before,...after],keys=new Set(all.map(s=>s.shapeKey));
  assert.equal(keys.size,12);
  assert.deepEqual(before.map(x=>x.taskType),after.map(x=>x.taskType));
  assert.deepEqual(before.map(x=>x.match),after.map(x=>x.match));
  for(const spec of all){
    const ex=fixture(spec);
    assert.equal(spec.shapeKey,handShapeKey(ex.hand));
    assert.equal(spec.match,match(ex));
    assert.ok(isDiagnosticReservedHand(ex.hand));
    if(ex.taskType==='discard')assert.equal(isWinningHand(ex.hand),false);
    assert.ok(!isDiagnosticReservedHand(createLivePracticeExercise({seed:spec.seed,taskType:spec.taskType}).hand));
    const relabel=ex.hand.map(t=>t<27?((Math.floor(t/9)+1)%3)*9+8-t%9:t);
    assert.equal(handShapeKey(relabel),spec.shapeKey);
  }
  for(const x of BANK_SPEC){
    const q=createExercise({seed:x.seed,index:x.index,taskType:x.taskType,level:x.legacyLevel});
    assert.equal(keys.has(handShapeKey(q.hand)),false,x.questionId);
  }
  for(const ref of listScenarioQuestionRefs()){
    const view=getScenarioPublicQuestion(ref);
    assert.equal(keys.has(handShapeKey(view.prompt.legacyHand)),false,ref.questionId);
  }
});

test('only two final score tables are shown after both fixed forms, with readback and no side effects',()=>{
  const storage=store();let svc=createStructuralDiagnostic(storage);
  assert.equal(svc.view().phase,'idle');
  assert.throws(()=>svc.start('after'),/依序/);
  svc.start('before');
  const seen=new Set();
  for(const phase of ['before','after']){
    if(phase==='after'){
      assert.deepEqual(svc.view(),{phase:'pause',total:6});
      svc=createStructuralDiagnostic(storage);
      svc.start('after');
    }
    for(const spec of DIAGNOSTIC_FORMS[phase]){
      const view=svc.view(),ex=fixture(spec);
      assert.deepEqual(Object.keys(view.question).sort(),['hand','id','number','options','taskType','total']);
      assert.equal(view.result,undefined);
      assert.ok(!seen.has(view.question.id));seen.add(view.question.id);
      assert.throws(()=>svc.answer('stale-question',answer(ex)),/題目已更新/);
      const choice=phase==='after'?answer(ex):
        ex.taskType==='discard'?ex.answer.ranking.find(x=>!ex.answer.optimalTiles.includes(x.tile)).tile:[];
      svc.answer(view.question.id,choice);
    }
  }
  const v=svc.view();
  assert.equal(v.phase,'complete');
  assert.equal(v.result.before.correct,0);
  assert.equal(v.result.after.correct,6);
  assert.equal(v.result.after.byMode.multi_wait.correct,2);
  assert.equal(storage.map.get('tw-mahjong-trainer:archive:v3'),'original!');
  assert.equal(storage.map.get('tw-mahjong-master-academy:state:v1'),'original!');
  assert.throws(()=>svc.start('before'),/依序/);
});

test('duplicate exposure, invalid choices and broken or denied storage fail closed',()=>{
  const storage=store(),key=DIAGNOSTIC_STORAGE_KEY;
  const svc=createStructuralDiagnostic(storage,{hasExposedExercise:reserved=>reserved(fixture(before[0]).hand)});
  assert.throws(()=>svc.start('before'),/已有同形題/);
  assert.equal(storage.getItem(key),null);
  const blocked=createStructuralDiagnostic({...storage,setItem(){}});
  assert.throws(()=>blocked.start('before'),/未能讀回/);
  const open=createStructuralDiagnostic(storage);
  open.start('before');
  assert.throws(()=>open.answer(open.view().question.id,-1),/請選擇/);
  assert.equal(open.view().question.number,1);
  storage.setItem(key,'{"unreadable"');
  assert.throws(()=>open.start('before'),SyntaxError);
  assert.equal(storage.getItem(key),'{"unreadable"');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise} from '../src/training/exercises.js';
import {createDecisionRecord} from '../src/training/records.js';
import {emptyArchive, ARCHIVE_STORAGE_KEY} from '../src/storage/archive.js';
import {getAcademySnapshot,readLegacyArchive,ACADEMY_LESSONS,getScenarioLayoutFixture} from '../src/academy-ui/public-facade.js';
import {projectScenarioForUI} from '../src/academy-ui/scenario.js';

function storage(items) {
  const map = new Map(Object.entries(items));
  return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),data:map};
}
test('Academy adapter is read-only and uses canonical v3 evidence',()=>{
  const exercise=createExercise({seed:'academy-public-golden',index:0,taskType:'discard',level:'beginner'});
  const decision=createDecisionRecord(exercise,exercise.answer.optimalTiles[0],
    {durationMs:8500,timestamp:'2026-11-17T10:00:00.000Z',attemptId:'academy-v3-golden'});
  const raw=JSON.stringify({...emptyArchive(),exercises:[exercise],records:[decision]});
  const store=storage({[ARCHIVE_STORAGE_KEY]:raw});
  const snap=getAcademySnapshot(store,'2026-11-19T10:00:00.000Z');
  assert.equal(snap.stats.attempts,1);
  assert.equal(snap.stats.perfectRate,1);
  assert.equal(snap.review.length,1);
  assert.equal(snap.review[0].available,true);
  assert.equal(snap.review[0].isDue,true);
  assert.equal(snap.recommendation.kind,'review');
  assert.equal(store.data.get(ARCHIVE_STORAGE_KEY),raw);
  assert.equal(store.data.size,1);
  assert.equal(JSON.stringify(snap).includes('answerKey'),false);
  assert.equal(JSON.stringify(snap).includes('optimalTiles'),false);
  assert.equal(snap.capability.adaptive,false);
});
test('Corrupt archive blocks fallback without overwriting originals',()=>{
  const raw='{"broken":';
  const store=storage({[ARCHIVE_STORAGE_KEY]:raw,'tw-mahjong-trainer:session:v1':'[]'});
  assert.equal(readLegacyArchive(store).status,'error');
  assert.equal(getAcademySnapshot(store,'2026-11-19T11:00:00Z').stats,null);
  assert.equal(store.data.get(ARCHIVE_STORAGE_KEY),raw);
});
test('Lessons are limited to V0.2 guide paths; no fabricated V1 courses',()=>{
  assert.deepEqual(ACADEMY_LESSONS.map(x=>x.mode),['discard','tenpai','multi_wait']);
  assert.equal(ACADEMY_LESSONS[2].prerequisites[0],ACADEMY_LESSONS[1].id);
});
test('Unverified PlayerView fixture has no legal moves or opponent secrets',()=>{
  const fixture=getScenarioLayoutFixture();
  const view=projectScenarioForUI(fixture);
  assert.equal(view.fixtureOnly,true);
  assert.equal(view.hand.length,17);
  assert.deepEqual(view.legalActions,[]);
  assert.equal(view.canScore,false);
  assert.equal(JSON.stringify(fixture).includes('"wall"'),false);
  assert.equal(JSON.stringify(fixture).includes('"answerKey"'),false);
  const tampered=structuredClone(fixture);
  tampered.opponents[0].concealed=['t:0:0'];
  assert.throws(()=>projectScenarioForUI(tampered),/PlayerView/);
});


test('Official UI bridge uses strict public Q shape and fails closed on answer keys', async ()=>{
  const {createAcademyBridge,ACADEMY_CONTRACT}=await import('../src/academy-ui/academy-bridge.js');
  const fakeStorage=new Map();
  const storage={getItem:k=>fakeStorage.get(k)??null,setItem:(k,v)=>fakeStorage.set(k,v)};
  const lesson={schemaVersion:1,contractVersion:ACADEMY_CONTRACT,lessonId:'academy-l1-01',
    lessonVersion:'1.0.0',titleZhTW:'正式介面測試',objectives:['test'],
    prerequisiteLessonIds:[],questionRefs:[{questionId:'academy-q-001',questionVersion:'1.0.0'}],
    contentBlocks:[],status:'published'};
  const q={schemaVersion:1,contractVersion:ACADEMY_CONTRACT,questionId:'academy-q-001',
    questionVersion:'1.0.0',status:'validated',taskType:'discard',
    prompt:{legacyHand:[...Array(17)].map((_,i)=>i),options:['0','1'],visibleTiles:[]}};
  let bad=false;
  const source={contractVersion:ACADEMY_CONTRACT,getLessons:()=>[lesson],
    getQuestionRefs:()=>lesson.questionRefs,
    getPublicQuestion:()=>bad?{...q,answerKey:{acceptedTileTypes:[0]}}:q,
    getDashboard:({asOf})=>({contractVersion:ACADEMY_CONTRACT,
      profile:{schemaVersion:1,contractVersion:ACADEMY_CONTRACT,profileId:'fixture',
        updatedAt:asOf,calibrationStatus:'uncalibrated',skills:[]},
      reviewPlan:{schemaVersion:1,contractVersion:ACADEMY_CONTRACT,planId:'fixture',
        settings:{timezone:'Asia/Taipei'},items:[]}}),
    submitStructuralAnswer:()=>{throw new Error('test-only no grade')},
  };
  const bridge=createAcademyBridge(source,storage,{fixtureOnly:true});
  assert.equal(bridge.lessons.length,1);
  bad=true;
  assert.throws(()=>bridge.startLesson(lesson.lessonId),/QuestionPublic/);
  bad=false;
  const publicQ=bridge.startLesson(lesson.lessonId);
  assert.equal(Object.hasOwn(publicQ,'answerKey'),false);
  assert.deepEqual(bridge.select(0),[0]);
  assert.equal(bridge.submit(),null);
  assert.equal(bridge.phase,'failed');
  assert.equal(bridge.result,null);
});

test('R7.4 diagnosis UI renders only versioned coherent public evidence, never mastery',async()=>{
  const {renderSkillDiagnostics}=await import('../src/academy-ui/academy-live.js');
  const at='2026-11-25T00:00:00Z';
  const skills=[
    {tagId:'efficiency.ukeire',attempts:8,meanScore:0.5,estimatedProficiency:0.5},
    {tagId:'efficiency.shanten',attempts:6,meanScore:1,estimatedProficiency:null},
    {tagId:'strategy.defense',attempts:0,meanScore:null,estimatedProficiency:null},
    {tagId:'waits.enumeration',attempts:10,meanScore:0.9,estimatedProficiency:0.9},
  ];
  const first=[5,1,0,8], means=[0.4,1,null,0.875], repeat=[3,5,0,2], repeats=[2/3,1,null,1];
  const rows=skills.map((s,i)=>({tagId:s.tagId,attempts:s.attempts,observedMean:s.meanScore,
    firstPracticeAttempts:first[i],firstPracticeMean:means[i],repeatedPracticeAttempts:repeat[i],repeatedPracticeMean:repeats[i],
    guidedPracticeAttempts:0,legacyUnclearPracticeAttempts:0,
    uniqueQuestionCount:first[i],status:['practice-priority','insufficient-evidence','unobserved','observed-high-score'][i]}));
  const skillBreakdown=skills.map((s,i)=>({tagId:s.tagId,practiceAttempts:s.attempts,
    eligiblePracticeAttempts:s.attempts,assessmentAttempts:0,firstPracticeAttempts:first[i],
    guidedPracticeAttempts:0,legacyUnclearPracticeAttempts:0,
    firstPracticeScoreSum:means[i]*first[i],repeatedPracticeAttempts:repeat[i],repeatedPracticeScoreSum:repeats[i]*repeat[i]}));
  const dashboard={durable:true,pendingRecovery:{remaining:0,results:[]},
    profile:{updatedAt:at,calibrationStatus:'uncalibrated',skills,
      evidenceBreakdown:{practiceExposureVersion:'shape-first-practice/2.0.0',skillBreakdown}},
    recommendation:{generatedAsOf:at,calibrationStatus:'uncalibrated',skillDiagnostics:rows,
      diagnosticPolicy:{version:'first-practice-priority/3.0.0',minFirstAttempts:5,practiceScoreThreshold:0.8,calibratedMastery:false,separatesAppGuidance:true}}};
  const html=renderSkillDiagnostics(dashboard);
  for(const text of ['優先練習','證據不足','尚未評估','首答表現良好','40%','100%','未經真人校準'])
    assert.ok(html.includes(text),text);
  assert.ok(html.includes('data-skill-diagnostics="verified"'));
  assert.deepEqual([...html.matchAll(/data-live-action="practice-skill" data-error="([^"]+)"/g)].map(m=>m[1]),
    ['lower-ukeire']);
  assert.match(html,/有效進張枚數/);
  assert.match(html,/不能判定錯因/);
  const readOnly=renderSkillDiagnostics(dashboard,{practiceActions:false});
  assert.match(readOnly,/data-skill-diagnostics="verified"/);
  assert.doesNotMatch(readOnly,/data-live-action="practice-skill"/);
  const different=structuredClone(dashboard);
  different.profile.skills[2]={...skills[0],tagId:'strategy.defense'};
  different.profile.evidenceBreakdown.skillBreakdown[2]={...skillBreakdown[0],tagId:'strategy.defense'};
  different.recommendation.skillDiagnostics[2]={...rows[0],tagId:'strategy.defense'};
  assert.match(renderSkillDiagnostics(different),/暫無對應練習：strategy.defense/);
  const overlapping=structuredClone(dashboard);
  overlapping.profile.skills[3]={...skills[0],tagId:'efficiency.discard'};
  overlapping.profile.evidenceBreakdown.skillBreakdown[3]={...skillBreakdown[0],tagId:'efficiency.discard'};
  overlapping.recommendation.skillDiagnostics[3]={...rows[0],tagId:'efficiency.discard'};
  assert.deepEqual([...renderSkillDiagnostics(overlapping).matchAll(/data-live-action="practice-skill" data-error="([^"]+)"/g)].map(m=>m[1]),
    ['higher-shanten','lower-ukeire']);
  assert.doesNotMatch(renderSkillDiagnostics(dashboard,{practiceNotice:'<untrusted>'}),/<untrusted>/);
  const withCues=structuredClone(dashboard);
  withCues.profile.skills[0].attempts=10;
  Object.assign(withCues.profile.evidenceBreakdown.skillBreakdown[0],{
    practiceAttempts:10,guidedPracticeAttempts:1,legacyUnclearPracticeAttempts:1,
  });
  Object.assign(withCues.recommendation.skillDiagnostics[0],{
    attempts:10,guidedPracticeAttempts:1,legacyUnclearPracticeAttempts:1,
  });
  const cueHTML=renderSkillDiagnostics(withCues);
  assert.match(cueHTML,/有提示 1 次；舊補練提示狀態不明 1 次/);
  withCues.recommendation.skillDiagnostics[0].guidedPracticeAttempts=2;
  assert.match(renderSkillDiagnostics(withCues),/data-skill-diagnostics="unavailable"/);

  for(const mutate of [
    d=>{delete d.recommendation;},d=>{d.durable=false;},d=>{d.pendingRecovery={remaining:1,results:[{recovered:false}]};},
    d=>{d.pendingRecovery=null;},d=>{d.pendingRecovery={remaining:0,results:[{recovered:false}]};},
    d=>{d.recommendation.generatedAsOf='2026-11-24T00:00:00Z';},
    d=>{d.recommendation.skillDiagnostics[0].observedMean=0.99;},
    d=>{d.recommendation.skillDiagnostics[0].firstPracticeMean=0.99;},
    d=>{d.profile.evidenceBreakdown.skillBreakdown[0].eligiblePracticeAttempts=9;},
    d=>{d.profile.evidenceBreakdown.practiceExposureVersion='obsolete';},
    d=>{d.recommendation.skillDiagnostics[1].status='observed-high-score';},
    d=>{d.recommendation.skillDiagnostics.push(d.recommendation.skillDiagnostics[0]);},
    d=>{d.recommendation.diagnosticPolicy.calibratedMastery=true;},
  ]){
    const d=structuredClone(dashboard);mutate(d);
    const unavailable=renderSkillDiagnostics(d);
    assert.match(unavailable,/data-skill-diagnostics="unavailable"/);
    assert.doesNotMatch(unavailable,/data-live-action="practice-skill"/);
  }
});

test('verified archive is read once per lesson refresh and once per review batch',async()=>{
  const {createAcademyBridge,ACADEMY_CONTRACT}=await import('../src/academy-ui/academy-bridge.js');
  const {getCanonicalExercise}=await import('../src/academy/question-internal.js');
  const {toPublicQuestion}=await import('../src/academy/questions.js');
  const {getLessonPublic}=await import('../src/academy/lessons.js');
  const questionId='academy-q-002',questionVersion='1.0.0',lessonId='academy-l1-01';
  const q={questionId,questionVersion};
  const ex=getCanonicalExercise(questionId);
  const timestamp='2026-11-25T00:00:00.000Z';
  const records=Array.from({length:8},(_,i)=>createDecisionRecord(ex,ex.answer.expectedTiles,{
    durationMs:50,timestamp,attemptId:'proof-'+i,
  }));
  const links=records.map(record=>({...q,lessonId,recordRef:{kind:'legacy-v3',id:record.id}}));
  const raw=JSON.stringify({...emptyArchive(),exercises:[ex],records});
  let bytes=raw,reads=0;
  const guarded={getItem(key){
    if(key!==ARCHIVE_STORAGE_KEY)return null;
    reads++;return bytes;
  }};
  const source={
    contractVersion:ACADEMY_CONTRACT,getLessons:()=>[getLessonPublic(lessonId)],
    getQuestionRefs:()=>[q],getPublicQuestion:toPublicQuestion,
    getDashboard:()=>({profile:{contractVersion:ACADEMY_CONTRACT},
      reviewPlan:{contractVersion:ACADEMY_CONTRACT,items:[]}}),
    getProvenanceLinks:()=>links,submitStructuralAnswer:()=>{},
  };
  const bridge=createAcademyBridge(source,guarded,{now:()=>timestamp});
  assert.equal(reads,1);
  assert.equal(bridge.links.links.length,8);
  assert.equal(bridge.progress(bridge.lessons[0]).completed,1);
  const reviewItems=links.map(link=>({...q,sourceRecordRefs:[link.recordRef]}));
  reads=0;
  assert.deepEqual(bridge.reviewLinks(reviewItems),links);
  assert.equal(reads,1);

  // Another tab removes one record after refresh: the next review must not
  // reuse stale proof from the earlier batch, even if the sidecar still has it.
  bytes=JSON.stringify({...emptyArchive(),exercises:[ex],records:records.slice(1)});
  assert.equal(bridge.reviewLinks(reviewItems)[0],null);
  assert.deepEqual(bridge.reviewLinks(reviewItems).slice(1),links.slice(1));
  // A valid-looking but different canonical exercise with the same record ID
  // still cannot prove the earlier link.
  const other=getCanonicalExercise('academy-q-003');
  const replacement=createDecisionRecord(other,other.answer.expectedTiles,{
    durationMs:50,timestamp,attemptId:records[0].id,
  });
  bytes=JSON.stringify({...emptyArchive(),exercises:[ex,other],records:[replacement,...records.slice(1)]});
  assert.equal(bridge.reviewLinks(reviewItems)[0],null);
  bytes='{"invalid":';
  assert.deepEqual(bridge.reviewLinks(reviewItems),Array(8).fill(null));
  bridge.refresh();
  assert.equal(bridge.progress(bridge.lessons[0]).completed,0);
  assert.equal(bytes,'{"invalid":');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise} from '../../src/training/exercises.js';
import {createDecisionRecord} from '../../src/training/records.js';
import {advanceReview,buildReviewQueue,MAX_REVIEW_INTERVAL_DAYS} from '../../src/training/progress.js';
import {emptyArchive,exportTrainingJSON,ARCHIVE_STORAGE_KEY} from '../../src/storage/archive.js';
import {createMasterAcademyFacade} from '../../src/integration/master-academy-facade.js';

const day=86_400_000;
test('many consecutive repeats still yield a finite interval, and a miss resets the interval',()=>{
  const ex=createExercise({seed:'finite-wait-review',taskType:'tenpai'});
  const records=Array.from({length:40},(_,i)=>createDecisionRecord(ex,ex.answer.expectedTiles,{
    timestamp:new Date(Date.UTC(2026,10,24,0,i)).toISOString(),durationMs:1000,attemptId:'review-cap-'+i,
  }));
  let last=null;
  const intervals=records.map(r=>(last=advanceReview(last,r)).intervalDays);
  assert.deepEqual(intervals.slice(0,3),[1,3,8]);
  assert.ok(intervals.every(i=>i<=90));
  assert.equal(last.intervalDays,MAX_REVIEW_INTERVAL_DAYS);
  assert.equal(Date.parse(last.dueAt)-Date.parse(records.at(-1).timestamp),90*day);
  const incorrect=createDecisionRecord(ex,[],{
    timestamp:'2026-11-24T01:00:00.000Z',durationMs:1000,attemptId:'review-cap-miss',
  });
  const queue=buildReviewQueue([...records,incorrect],{asOf:'2026-11-25T00:00:00.000Z',includeNotDue:true});
  assert.equal(queue[0].intervalDays,1);
  assert.equal(queue[0].repetitions,0);
});

test('real Academy rebuild reads an older archive with many repeats, fails neither dashboard nor raw evidence',()=>{
  const ex=createExercise({seed:'growth-classic-cap',taskType:'tenpai'});
  const records=Array.from({length:25},(_,i)=>createDecisionRecord(ex,ex.answer.expectedTiles,{
    timestamp:new Date(Date.UTC(2026,10,24,0,i)).toISOString(),durationMs:1000,attemptId:'growth-cap-'+i,
  }));
  const raw=exportTrainingJSON({...emptyArchive(),exercises:[ex],records});
  const data=new Map([[ARCHIVE_STORAGE_KEY,raw]]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const view=createMasterAcademyFacade(storage).getDashboard({asOf:'2026-11-25T00:00:00.000Z'});
  assert.equal(view.reviewPlan.algorithmVersion,'adaptive-review/1.1.0');
  assert.equal(view.reviewPlan.items.length,1);
  assert.equal(Date.parse(view.reviewPlan.items[0].dueAt)-Date.parse(records.at(-1).timestamp),90*day);
  assert.equal(data.get(ARCHIVE_STORAGE_KEY),raw);
});

test('verified scenario repeats use the same 90-day cap without touching the legacy archive',async()=>{
  const learning=await import('../../src/academy/index.js');
  const {buildAbilityProfile}=await import('../../src/adaptive/ability.js');
  const {buildReviewPlan}=await import('../../src/adaptive/review.js');
  const {APPROVED_LEGACY_REGISTRY}=await import('../../src/integration/master-academy-facade.js');
  const ref=learning.listScenarioQuestionRefs()[0];
  const q=learning.toPublicQuestion(ref);
  const correct=q.prompt.options.find(choice=>learning.gradeScenarioQuestion(ref,choice).grade==='perfect');
  assert.ok(correct);
  const records=Array.from({length:25},(_,i)=>({
    kind:'academy-v1',
    question:q,
    record:learning.submitAcademyAnswer(ref,correct,{
      timestamp:new Date(Date.UTC(2026,10,24,0,i)).toISOString(),durationMs:1000,attemptId:'public-review-cap-'+i,
    }).record,
  }));
  const asOf='2026-11-25T00:00:00.000Z';
  const profile=buildAbilityProfile({records,registry:APPROVED_LEGACY_REGISTRY,asOf,
    validateAcademyDecisionRecord:learning.validateAcademyDecisionRecord});
  const view=buildReviewPlan({profile,records,asOf,
    validateAcademyDecisionRecord:learning.validateAcademyDecisionRecord,
    validateAcademyQuestion:question=>learning.validateScenarioQuestion(question,{publicOnly:true}),
    questionCatalog:[{...ref,available:true,taskType:'scenario',questionSnapshot:q}],
  });
  assert.equal(view.items.length,1);
  assert.equal(view.items[0].reasonCodes.some(x=>x.startsWith('unavailable:')),false);
  assert.equal(Date.parse(view.items[0].dueAt)-Date.parse(records.at(-1).record.timestamp),90*day);
});

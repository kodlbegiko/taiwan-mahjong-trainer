import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise} from '../../src/training/exercises.js';
import {createDecisionRecord} from '../../src/training/records.js';
import {buildAbilityProfile} from '../../src/adaptive/ability.js';
import {practiceExposureKey} from '../../src/adaptive/practice-evidence.js';
import {emptyArchive,exportTrainingJSON,ARCHIVE_STORAGE_KEY} from '../../src/storage/archive.js';
import {createMasterAcademyFacade,APPROVED_LEGACY_REGISTRY} from '../../src/integration/master-academy-facade.js';

const timestamp='2026-11-25T00:00:00.000Z';
function fixture(repeats=20){
  const exercises=Array.from({length:5},(_,i)=>createExercise({seed:'growth-first-evidence-v1-'+i,taskType:'tenpai'}));
  const records=Array.from({length:5+repeats},(_,i)=>{
    const q=exercises[i<5?i:0];
    return createDecisionRecord(q,i<3?[]:q.answer.expectedTiles,{
      timestamp:new Date(Date.UTC(2026,10,24,0,i)).toISOString(),durationMs:1800,attemptId:'growth-case-'+i,
    });
  });
  return {exercises,records};
}

test('40% first attempts remain weak after 20 exact repeats lift the all-attempt mean to 88%',()=>{
  const {exercises,records}=fixture();
  const raw=exportTrainingJSON({...emptyArchive(),exercises,records});
  const data=new Map([[ARCHIVE_STORAGE_KEY,raw]]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const view=createMasterAcademyFacade(storage).getDashboard({asOf:timestamp});
  const row=view.recommendation.skillDiagnostics.find(x=>x.tagId==='waits.enumeration');
  assert.deepEqual([row.observedMean,row.firstPracticeAttempts,row.firstPracticeMean,row.repeatedPracticeAttempts,row.repeatedPracticeMean],
    [0.88,5,0.4,20,1]);
  assert.equal(row.status,'practice-priority');
  assert.ok(view.recommendation.evidencePriorityTags.includes('waits.enumeration'));
  assert.equal(data.get(ARCHIVE_STORAGE_KEY),raw);
});
test('same public-context shape groups paired relabels, different IDs and the same wait task',()=>{
  const ex=fixture(0).exercises[0];
  const key=(q)=>practiceExposureKey('legacy-v3',{exerciseSnapshot:q});
  const map=t=>t<27?((Math.floor(t/9)+1)%3)*9+8-t%9:t===27?28:t===28?27:t;
  const available=6;
  const original={...ex,visibleTiles:[available]};
  const relabeled={...original,id:'renamed',taskType:'multi_wait',hand:original.hand.map(map),visibleTiles:[map(available)]};
  assert.equal(key(original),key(relabeled));
  assert.notEqual(key(original),key({...relabeled,visibleTiles:[]}));
  assert.notEqual(key(original),key({...relabeled,taskType:'discard'}));
  assert.notEqual(key(original),key({...original,visibleTiles:[available,available]}));
});
test('error-only mappings cannot manufacture a fresh sample; held assessments stay out of practice',()=>{
  const {records}=fixture(0), entries=records.map(record=>({kind:'legacy-v3',record})).reverse();
  const registry={...APPROVED_LEGACY_REGISTRY,legacyMappings:{
    errorTypes:{'missed-winning-tile':['waits.multi']},taskTypes:{tenpai:['waits.enumeration']},
  }};
  const profile=buildAbilityProfile({records:entries,registry,asOf:timestamp,
    assessmentRefs:[{kind:'legacy-v3',id:records[0].id}]});
  const rows=profile.extensions['adaptive.evidence'].skillBreakdown;
  const error=rows.find(x=>x.tagId==='waits.multi');
  assert.ok(error.practiceAttempts>0);
  assert.equal(error.eligiblePracticeAttempts,0);
  assert.equal(error.firstPracticeAttempts,0);
  const skill=rows.find(x=>x.tagId==='waits.enumeration');
  assert.equal(skill.assessmentAttempts,1);
  assert.equal(skill.firstPracticeAttempts,4);
  assert.equal(skill.firstPracticeScoreSum,2);
});

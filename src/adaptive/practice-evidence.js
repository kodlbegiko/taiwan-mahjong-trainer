import {toCounts} from '../tiles.js';
import {isMistakeDrillExercise} from '../training/mistake-drills.js';
import {isVisibleDiscardDrillExercise} from '../training/visible-discard.js';

export const PRACTICE_EXPOSURE_VERSION='shape-first-practice/2.0.0';
export const PRACTICE_DIAGNOSTIC_POLICY=Object.freeze({
  version:'first-practice-priority/3.0.0',minFirstAttempts:5,practiceScoreThreshold:0.8,calibratedMastery:false,
  separatesAppGuidance:true,
});

function signatures(hand,visible){
  const own=toCounts(hand),seen=toCounts(visible);
  const pairs=Array.from(own,(n,i)=>String(n)+String(seen[i]));
  const suits=[0,9,18].map(i=>{
    const group=pairs.slice(i,i+9);
    return [group.join(''),group.reverse().join('')].sort()[0];
  }).sort();
  return [...suits,pairs.slice(27).sort().join('')].join('/');
}

/** Deduplicate same structural choice despite exercise/lesson IDs or tile
 * relabels. Keep the observed public context in the same permutation. */
export function practiceExposureKey(kind,record){
  if(kind==='academy-v1'){
    return JSON.stringify([kind,record.questionRef.questionId,record.questionRef.questionVersion]);
  }
  const e=record.exerciseSnapshot;
  const family=e.taskType==='discard'?'discard':'waits';
  return JSON.stringify([kind,e.ruleVersion,family,signatures(e.hand,e.visibleTiles)]);
}

// Old fixed-bank records contain both pre-answer presentations but no flag.
// Preserve their scores and exposure; do not guess which of them was guided.
export function practiceCueCategory(kind,record){
  if(kind!=='legacy-v3')return 'ordinary';
  if(record.practiceCue==='shown')return 'guided';
  if(record.practiceCue==='not-shown')return 'ordinary';
  return isMistakeDrillExercise(record.exerciseSnapshot)||isVisibleDiscardDrillExercise(record.exerciseSnapshot)
    ?'legacy-unclear':'ordinary';
}

export function summarizePracticePartition(evidence,attempts){
  if(!evidence)return null;
  const {firstPracticeAttempts:first,repeatedPracticeAttempts:repeat,practiceAttempts:practice,
    eligiblePracticeAttempts:eligible,assessmentAttempts:assessment,
    guidedPracticeAttempts:guided,legacyUnclearPracticeAttempts:unclear,
    firstPracticeScoreSum:fs,repeatedPracticeScoreSum:rs}=evidence;
  if(![first,repeat,practice,eligible,assessment,guided,unclear,attempts].every(n=>Number.isSafeInteger(n)&&n>=0)||
    first+repeat!==eligible||eligible+guided+unclear>practice||practice+assessment!==attempts||
    !Number.isFinite(fs)||fs<0||fs>first+1e-9||(!first&&fs!==0)||
    !Number.isFinite(rs)||rs<0||rs>repeat+1e-9||(!repeat&&rs!==0))return null;
  return {
    firstPracticeAttempts:first,firstPracticeMean:first?Math.min(1,fs/first):null,
    guidedPracticeAttempts:guided,legacyUnclearPracticeAttempts:unclear,
    repeatedPracticeAttempts:repeat,repeatedPracticeMean:repeat?Math.min(1,rs/repeat):null,
  };
}

export function practiceStatus(attempts,firstPracticeAttempts,firstPracticeMean){
  if(!attempts)return 'unobserved';
  if(firstPracticeAttempts<PRACTICE_DIAGNOSTIC_POLICY.minFirstAttempts||!Number.isFinite(firstPracticeMean)){
    return 'insufficient-evidence';
  }
  return firstPracticeMean<PRACTICE_DIAGNOSTIC_POLICY.practiceScoreThreshold?'practice-priority':'observed-high-score';
}

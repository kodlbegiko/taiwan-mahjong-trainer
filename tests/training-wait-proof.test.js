import test from 'node:test';
import assert from 'node:assert/strict';
import {findWinningDecomposition,winningTiles} from '../src/training/waits.js';
import {buildWaitProof} from '../src/training/wait-proof.js';
import {getCanonicalExercise} from '../src/academy/question-internal.js';
import {gradeAcademyQuestion,toPublicQuestion} from '../src/academy/questions.js';
import {createExercise,replayExercise} from '../src/training/exercises.js';
import {sortTiles,toCounts} from '../src/tiles.js';
import {renderWaitProof} from '../src/academy-ui/wait-proof-view.js';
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

// Independent brute-force oracle chooses any legal meld, not necessarily
// one containing the smallest tile; unused tiles are simply left in place.
const allMelds=[
  ...Array.from({length:34},(_,i)=>({tiles:[i,i,i],need:[[i,3]]})),
  ...[0,9,18].flatMap(s=>Array.from({length:7},(_,i)=>{
    const tiles=[s+i,s+i+1,s+i+2];
    return {tiles,need:tiles.map(t=>[t,1])};
  })),
];
function canPack(counts,n,memo=new Map()){
  if(!n)return true;
  const key=n+'/'+counts.join('');
  if(memo.has(key))return memo.get(key);
  let success=false;
  for(const {need} of allMelds){
    if(!need.every(([t,c])=>counts[t]>=c))continue;
    for(const [t,c] of need)counts[t]-=c;
    success=canPack(counts,n-1,memo);
    for(const [t,c] of need)counts[t]+=c;
    if(success)break;
  }
  memo.set(key,success);
  return success;
}
function checkRefutation(hand,tile,checks){
  const full=[...hand,tile],counts=toCounts(full);
  assert.deepEqual(checks.map(x=>x.eye),[...counts].flatMap((c,i)=>c>=2?[i]:[]));
  for(const row of checks){
    const {eye,maxMelds,melds,leftover}=row;
    assert.equal(melds.length,maxMelds);
    assert.ok(maxMelds>=0&&maxMelds<5);
    assert.equal(leftover.length,15-3*maxMelds);
    for(const {kind,tiles} of melds){
      assert.equal(kind,tiles[0]===tiles[2]?'triplet':'sequence');
      assert.ok(allMelds.some(m=>JSON.stringify(m.tiles)===JSON.stringify(tiles)));
    }
    assert.deepEqual(sortTiles([eye,eye,...melds.flatMap(m=>m.tiles),...leftover]),sortTiles(full));
    counts[eye]-=2;
    assert.equal(canPack(counts,maxMelds+1),false);
    counts[eye]+=2;
  }
}

test('official missed and wrong waits carry exact decompositions only after grading',()=>{
  const ref={questionId:'academy-q-002',questionVersion:'1.0.0'};
  const ex=getCanonicalExercise(ref.questionId);
  const key='academy.wait-proof';
  assert.ok(!JSON.stringify(toPublicQuestion(ref)).includes(key));
  const wrong=gradeAcademyQuestion(ref,[19,24]);
  const proof=wrong.explanation.extensions[key];
  assert.equal(proof.version,2);
  assert.deepEqual(proof.winners.map(w=>({tile:w.tile,missed:w.missed})),[
    {tile:19,missed:false},{tile:20,missed:true},{tile:23,missed:true},
  ]);
  for(const w of proof.winners)assertWitness([...ex.hand,w.tile],w);
  assert.equal(proof.falseChoices.length,1);
  const [{tile,localGroup,eyeChecks}]=proof.falseChoices;
  assert.equal(tile,24);
  assert.deepEqual(localGroup,{kind:'sequence',tiles:[22,23,24]});
  checkRefutation(ex.hand,tile,eyeChecks);
  assert.deepEqual(eyeChecks.map(x=>[x.eye,x.maxMelds,x.leftover]),[
    [15,3,[15,19,19,21,22,24]],[19,4,[21,22,24]],
    [21,3,[19,19,21,21,22,24]],[23,4,[19,19,21]],[26,3,[19,19,21,22,24,26]],
  ]);
  assert.equal(wrong.score,0.25);
  assert.equal(wrong.grade,'improve');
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

test('false-wait witnesses are exhaustive across generated hands and handle no possible eye',()=>{
  for(let i=0;i<16;i++){
    const ex=createExercise({seed:'wait-false-witness-'+i,taskType:i%2?'tenpai':'multi_wait'});
    const counts=toCounts(ex.hand);
    const falseTiles=Array.from({length:34},(_,t)=>(i+t)%34)
      .filter(t=>counts[t]<4&&!ex.answer.expectedTiles.includes(t)).slice(0,4);
    const proof=buildWaitProof(ex,falseTiles);
    assert.deepEqual(proof,buildWaitProof(ex,[...falseTiles].reverse()));
    for(const wrong of proof.falseChoices)checkRefutation(ex.hand,wrong.tile,wrong.eyeChecks);
  }
  const hand=[...Array.from({length:15},(_,i)=>i),27];
  const waits=winningTiles(hand);
  const ex={hand,visibleTiles:[],taskType:'tenpai',answer:{winningTiles:waits,expectedTiles:waits.map(x=>x.tile)}};
  assert.deepEqual(ex.answer.expectedTiles,[27]);
  const proof=buildWaitProof(ex,[33]);
  assert.deepEqual(proof.falseChoices,[{tile:33,localGroup:null,eyeChecks:[]}]);
  assert.match(renderWaitProof(proof),/沒有任何對子/);
  const older={version:1,winners:proof.winners,falseChoices:[{tile:33,localGroup:null}]};
  assert.match(renderWaitProof(older),/整手仍無法/);
  assert.doesNotMatch(renderWaitProof(older),/沒有任何對子|檢查全部/);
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

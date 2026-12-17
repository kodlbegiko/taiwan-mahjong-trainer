import {createExercise} from '../training/exercises.js';
import {createDecisionRecord} from '../training/records.js';
import {TILE_COUNT,toCounts} from '../tiles.js';
import {DIAGNOSTIC_VERSION,DIAGNOSTIC_FORMS,handShapeKey,isDiagnosticReservedHand} from '../training/diagnostic-bank.js';

export const DIAGNOSTIC_STORAGE_KEY='tw-mahjong-trainer:structural-diagnostic:v1';
const phases=['before','after'];
const modes=['discard','tenpai','multi_wait'];
const size=DIAGNOSTIC_FORMS.before.length;
const cache=new Map();

function exercise(phase,index){
  const spec=DIAGNOSTIC_FORMS[phase][index];
  if(!cache.has(spec.seed)){
    const ex=createExercise({seed:spec.seed,taskType:spec.taskType,level:'intermediate'});
    if(handShapeKey(ex.hand)!==spec.shapeKey)throw new Error('測驗題庫版本與牌面不符');
    cache.set(spec.seed,ex);
  }
  return cache.get(spec.seed);
}
function options(ex){
  if(ex.taskType==='discard')return [...new Set(ex.hand)];
  const known=toCounts([...ex.hand,...ex.visibleTiles]);
  return Array.from({length:TILE_COUNT},(_,id)=>id).filter(id=>known[id]<4);
}
function verifiedChoice(ex,choice){
  const allowed=options(ex);
  if(ex.taskType==='discard'){
    if(!Number.isInteger(choice)||!allowed.includes(choice))throw new Error('請選擇一張手牌');
    return choice;
  }
  if(!Array.isArray(choice)||new Set(choice).size!==choice.length||
      choice.some(tile=>!Number.isInteger(tile)||!allowed.includes(tile)))throw new Error('聽牌選項不合法');
  return [...choice].sort((a,b)=>a-b);
}
function totals(phase,answers){
  const byMode=Object.fromEntries(modes.map(mode=>[mode,{correct:0,total:0}]));
  let correct=0;
  answers.forEach(({choice},index)=>{
    const ex=exercise(phase,index);
    const result=createDecisionRecord(ex,choice,{timestamp:'2000-01-01T00:00:00.000Z',durationMs:0});
    byMode[ex.taskType].total++;
    if(result.grade==='perfect'){
      correct++;
      byMode[ex.taskType].correct++;
    }
  });
  return {correct,total:answers.length,byMode};
}
function validate(state){
  if(!state||state.version!==DIAGNOSTIC_VERSION||!['idle','before','pause','after','complete'].includes(state.phase)
    ||!phases.every(p=>Array.isArray(state[p])&&state[p].length<=size))throw new Error('本機測驗紀錄格式不符');
  const pre=state.before.length,post=state.after.length;
  const valid={idle:!pre&&!post,before:pre<size&&!post,pause:pre===size&&!post,
    after:pre===size&&post<size,complete:pre===size&&post===size};
  if(!valid[state.phase])throw new Error('測驗的前後順序不符');
  for(const phase of phases)state[phase].forEach((entry,index)=>{
    const ex=exercise(phase,index);
    if(entry?.id!==ex.id)throw new Error('測驗紀錄與固定題序不符');
    verifiedChoice(ex,entry.choice);
  });
  return state;
}
export function createStructuralDiagnostic(storage,{hasExposedExercise=()=>false}={}){
  function read(){
    if(!storage||typeof storage.getItem!=='function')throw new Error('本機儲存不可用，不能確保測驗順序');
    const raw=storage.getItem(DIAGNOSTIC_STORAGE_KEY);
    return raw===null?{version:DIAGNOSTIC_VERSION,phase:'idle',before:[],after:[]}:validate(JSON.parse(raw));
  }
  function save(state){
    const raw=JSON.stringify(state);
    storage.setItem(DIAGNOSTIC_STORAGE_KEY,raw);
    if(storage.getItem(DIAGNOSTIC_STORAGE_KEY)!==raw)throw new Error('測驗紀錄未能讀回，未確認保存');
  }
  return {
    view(){
      const state=read();
      if(state.phase==='complete')return {phase:state.phase,
        result:{before:totals('before',state.before),after:totals('after',state.after)}};
      if(!phases.includes(state.phase))return {phase:state.phase,total:size};
      const index=state[state.phase].length;
      const ex=exercise(state.phase,index);
      // Do not expose seed, rankings, correct tiles, record bytes or the next hand.
      return {phase:state.phase,question:{id:ex.id,number:index+1,total:size,
        taskType:ex.taskType,hand:[...ex.hand],options:options(ex)}};
    },
    start(phase){
      const state=read();
      if(phase==='before'&&state.phase!=='idle'||phase==='after'&&state.phase!=='pause'
        ||!phases.includes(phase))throw new Error('請依序完成前測與後測，無法重考同一份題');
      if(hasExposedExercise(isDiagnosticReservedHand))throw new Error('可讀的本機練習紀錄已有同形題，這份比較不適用');
      state.phase=phase;save(state);
    },
    answer(id,choice){
      const state=read();
      if(!phases.includes(state.phase))throw new Error('沒有等待作答的題目');
      const {phase}=state,ex=exercise(phase,state[phase].length);
      if(id!==ex.id)throw new Error('題目已更新，請重新確認');
      state[phase].push({id,choice:verifiedChoice(ex,choice)});
      if(state[phase].length===size)state.phase=phase==='before'?'pause':'complete';
      save(state);
    },
  };
}

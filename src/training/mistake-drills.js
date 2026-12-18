import {createExercise} from './exercises.js';
import {isWinningHand} from './waits.js';
import {handShapeKey,isDiagnosticReservedHand} from './diagnostic-bank.js';
import {mistakeFocus} from './mistake-types.js';

const BANK={
  "higher-shanten": [
    [
      0,
      "ex3-5b0034a5-0"
    ],
    [
      1,
      "ex3-1ce712ce-0"
    ],
    [
      2,
      "ex3-97ee758f-0"
    ],
    [
      3,
      "ex3-62ddb210-0"
    ],
    [
      4,
      "ex3-5c36f569-0"
    ],
    [
      5,
      "ex3-729d67b2-0"
    ]
  ],
  "lower-ukeire": [
    [
      0,
      "ex3-5bdcba13-0"
    ],
    [
      1,
      "ex3-d4943314-0"
    ],
    [
      2,
      "ex3-c53f70b9-0"
    ],
    [
      3,
      "ex3-9034ea42-0"
    ],
    [
      4,
      "ex3-d10c5f5f-0"
    ],
    [
      5,
      "ex3-01593d20-0"
    ]
  ],
  "missed-winning-tile": [
    [
      0,
      "ex3-8389da76-0"
    ],
    [
      15,
      "ex3-1309c5d0-0"
    ],
    [
      17,
      "ex3-3b236fea-0"
    ],
    [
      18,
      "ex3-8247416d-0"
    ],
    [
      22,
      "ex3-8353f3be-0"
    ],
    [
      23,
      "ex3-e79bfda7-0"
    ]
  ],
  "false-winning-tile": [
    [
      0,
      "ex3-2d5e75d8-0"
    ],
    [
      1,
      "ex3-fb45a279-0"
    ],
    [
      2,
      "ex3-4e691b36-0"
    ],
    [
      4,
      "ex3-f0b2d2bc-0"
    ],
    [
      5,
      "ex3-b7a6765d-0"
    ],
    [
      6,
      "ex3-bf0880fa-0"
    ]
  ]
};
const cache=new Map();
const legacyIdentities=new Map(Object.entries(BANK).flatMap(([error,cases])=>
  cases.map(([num,id])=>[id,'mistake-drill-v1-'+error+'-'+num])));
export function isMistakeDrillExercise(exercise){
  return typeof exercise?.seed==='string'&&legacyIdentities.get(exercise.id)===exercise.seed;
}

function hasSequenceDecoy(ex){
  for(let t=0;t<27;t++){
    if(ex.answer.expectedTiles.includes(t)||ex.hand.filter(tile=>tile===t).length>=4)continue;
    for(let d=0;d<3;d++){
      const a=t-d;
      if(a<0||a%9>6||Math.floor(a/9)!==Math.floor(t/9))continue;
      if([a,a+1,a+2].every(tile=>tile===t||ex.hand.includes(tile)))return true;
    }
  }
  return false;
}
function hasTeachingContrast(error,ex){
  const best=ex.answer.ranking?.[0];
  if(error==='higher-shanten')return !isWinningHand(ex.hand)&&
    ex.answer.ranking.some(r=>r.shanten>best.shanten&&r.copies>best.copies);
  if(error==='lower-ukeire')return !isWinningHand(ex.hand)&&
    ex.answer.ranking.some(r=>r.shanten===best.shanten&&r.copies<best.copies);
  if(error==='missed-winning-tile')return ex.answer.expectedTiles.length>=3;
  return error==='false-winning-tile'&&hasSequenceDecoy(ex);
}

export function nextMistakeDrill(error,seenHands=new Set()){
  const focus=mistakeFocus(error);
  if(!focus)return null;
  for(const [num,id] of BANK[error]){
    if(!cache.has(id)){
      const ex=createExercise({seed:'mistake-drill-v1-'+error+'-'+num,taskType:focus.taskType,level:'intermediate'});
      if(ex.id!==id||isDiagnosticReservedHand(ex.hand)||!hasTeachingContrast(error,ex)){
        throw new Error('補練題版本或結構證據不符');
      }
      cache.set(id,{ex,shape:handShapeKey(ex.hand)});
    }
    const {ex,shape}=cache.get(id);
    if(!seenHands.has(shape))return JSON.parse(JSON.stringify(ex));
  }
  return null;
}

// Alternate discard and waits while both still have a genuinely fresh hand.
const MIX_ORDER=['higher-shanten','missed-winning-tile','lower-ukeire','false-winning-tile'];
export function nextMixedPracticeDrill(previousKind,seenHands=new Set()){
  const last=MIX_ORDER.indexOf(previousKind);
  for(let offset=1;offset<=MIX_ORDER.length;offset++){
    const kind=MIX_ORDER[(last+offset)%MIX_ORDER.length];
    const exercise=nextMistakeDrill(kind,seenHands);
    if(exercise)return {kind,exercise};
  }
  return null;
}

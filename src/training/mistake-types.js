const definitions=Object.freeze({
  'higher-shanten':Object.freeze({title:'先比向聽',taskType:'discard',hint:'先淘汰會增加向聽的選擇，再比較剩下方案的進張。'}),
  'lower-ukeire':Object.freeze({title:'同向聽再比進張',taskType:'discard',hint:'向聽相同才比較有效進張；比剩餘張數，不只比有幾種牌。'}),
  'missed-winning-tile':Object.freeze({title:'找齊所有聽張',taskType:'multi_wait',hint:'找到第一張後繼續檢查。試著換一組將眼，直到把所有可和牌都找齊。'}),
  'false-winning-tile':Object.freeze({title:'排除假聽張',taskType:'tenpai',hint:'候選牌能湊成一組順子，不代表整副牌能和；還要確認剩餘牌能拆完五面子一將眼。'}),
});
export function mistakeFocus(error){
  return Object.hasOwn(definitions,error)?definitions[error]:null;
}
export function mistakeFocusesFor(errors,sourceTask){
  if(!Array.isArray(errors)||!['discard','tenpai','multi_wait'].includes(sourceTask))return [];
  return [...new Set(errors)].filter(error=>{
    const focus=mistakeFocus(error);
    return focus&&(sourceTask==='discard')===(focus.taskType==='discard');
  });
}

// Practice choices for a broad score are not claims about an observed error.
const practiceKindsBySkill=Object.freeze({
  'efficiency.shanten':Object.freeze(['higher-shanten']),
  'efficiency.ukeire':Object.freeze(['lower-ukeire']),
  'efficiency.discard':Object.freeze(['higher-shanten','lower-ukeire']),
  'waits.enumeration':Object.freeze(['missed-winning-tile','false-winning-tile']),
  'waits.multi':Object.freeze(['missed-winning-tile']),
});
const noPracticeKinds=Object.freeze([]);
export function practiceDrillKindsForSkill(tagId){
  return Object.hasOwn(practiceKindsBySkill,tagId)?practiceKindsBySkill[tagId]:noPracticeKinds;
}

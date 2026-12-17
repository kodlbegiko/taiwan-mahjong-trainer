import {toCounts} from '../tiles.js';

// Fixed paired samples. These are matched on declared structural features,
// not calibrated as equally difficult for people. Reuse requires a new version.
export const DIAGNOSTIC_VERSION='structural-paired/1.0.0';
const specs={
  "before": [
    {
      "seed": "isolated-structure-v1-discard-3",
      "taskType": "discard",
      "shapeKey": "000011120/001010010/010030001/0000013",
      "match": "2:7:1"
    },
    {
      "seed": "isolated-structure-v1-discard-5",
      "taskType": "discard",
      "shapeKey": "000010311/000100001/000102130/0000011",
      "match": "3:10:2"
    },
    {
      "seed": "isolated-structure-v1-tenpai-1",
      "taskType": "tenpai",
      "shapeKey": "000000030/000011214/002000002/0000000",
      "match": "2:4"
    },
    {
      "seed": "isolated-structure-v1-tenpai-5",
      "taskType": "tenpai",
      "shapeKey": "000002000/003001110/300000203/0000000",
      "match": "2:4"
    },
    {
      "seed": "isolated-structure-v1-multi_wait-0",
      "taskType": "multi_wait",
      "shapeKey": "000000002/000011111/000114003/0000000",
      "match": "2:7"
    },
    {
      "seed": "isolated-structure-v1-multi_wait-4",
      "taskType": "multi_wait",
      "shapeKey": "000000030/000000130/111030111/0000000",
      "match": "3:11"
    }
  ],
  "after": [
    {
      "seed": "isolated-structure-v1-discard-12",
      "taskType": "discard",
      "shapeKey": "000101001/001113211/002000001/0000001",
      "match": "2:7:1"
    },
    {
      "seed": "isolated-structure-v1-discard-14",
      "taskType": "discard",
      "shapeKey": "000030010/001011011/011300001/0000011",
      "match": "3:10:2"
    },
    {
      "seed": "isolated-structure-v1-tenpai-2",
      "taskType": "tenpai",
      "shapeKey": "000000000/000011103/002003002/0000003",
      "match": "2:4"
    },
    {
      "seed": "isolated-structure-v1-tenpai-6",
      "taskType": "tenpai",
      "shapeKey": "000000000/000000300/000000411/0000223",
      "match": "2:4"
    },
    {
      "seed": "isolated-structure-v1-multi_wait-1",
      "taskType": "multi_wait",
      "shapeKey": "000000000/000011141/002300030/0000000",
      "match": "2:7"
    },
    {
      "seed": "isolated-structure-v1-multi_wait-5",
      "taskType": "multi_wait",
      "shapeKey": "000000003/000130300/011100111/0000000",
      "match": "3:11"
    }
  ]
};
export const DIAGNOSTIC_FORMS=Object.freeze(Object.fromEntries(Object.entries(specs)
  .map(([form,rows])=>[form,Object.freeze(rows.map(Object.freeze))])));

export function handShapeKey(hand){
  const counts=Array.from(toCounts(hand));
  const suits=[0,9,18].map(i=>{
    const suit=counts.slice(i,i+9);
    return [suit.join(''),suit.reverse().join('')].sort()[0];
  }).sort();
  // All honors are interchangeable in these closed five-meld + one-eye
  // shape questions. Use the stricter identity even if a variant has river data.
  return [...suits,counts.slice(27).sort().join('')].join('/');
}
const reserved=new Set(Object.values(DIAGNOSTIC_FORMS).flat().map(spec=>spec.shapeKey));
export const isDiagnosticReservedHand=hand=>reserved.has(handShapeKey(hand));

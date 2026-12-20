const assert=require('node:assert/strict'),fs=require('node:fs');
const data=JSON.parse(fs.readFileSync('questions.json','utf8')),qs=data.questions;
const norm=s=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').trim();
assert.equal(data.schemaVersion,'2.0.0');assert.equal(qs.length,1200);
for(const k of ['id','promptZh','answerEn'])assert.equal(new Set(qs.map(x=>norm(x[k]))).size,1200,k);
const frames=new Map();for(const q of qs){
 assert.ok(q.id.startsWith('V2-'));assert.ok(q.grammarZh&&q.grammarTopic&&data.sources[q.sourceId]);
 assert.equal(q.contentOrigin,'original');assert.ok(q.acceptedAnswers.includes(q.answerEn));
 assert.ok(!/[\[\]|]/.test(q.answerEn+q.promptZh));assert.ok(!/\b(\w+) \1\b/i.test(q.answerEn),q.answerEn);
 frames.set(q.pattern,(frames.get(q.pattern)||0)+1);
}
assert.equal(frames.size,600);assert.ok([...frames.values()].every(x=>x===2));
for(const cat of data.categories){const group=qs.filter(q=>q.category===cat.id);assert.equal(group.length,200);
 for(let i=0;i<200;i+=10){const stage=group.slice(i,i+10);assert.equal(new Set(stage.map(q=>q.pattern)).size,10);assert.equal(new Set(stage.map(q=>q.difficulty)).size,1)}
}
for(const [d,n] of Object.entries(data.difficultyCounts))assert.equal(qs.filter(q=>q.difficulty===d).length,n);
assert.equal(JSON.parse(fs.readFileSync('questions-v1.json','utf8')).questions.length,1200);
console.log('PASS: V2 1200 unique bilingual prompts and answers, 600 expression families x 2, 120 mixed stages, source labels, grammar notes, difficulty distribution and V1 bank');

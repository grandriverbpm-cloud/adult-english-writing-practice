const fs=require('node:fs');const path=require('node:path');const root=path.resolve(__dirname,'..');
const vm=require('node:vm');const assert=require('node:assert/strict');
const questions=JSON.parse(fs.readFileSync(path.join(root,'questions.json'),'utf8'));
const cache=new Map(), elements=new Map(), listeners={};
function node(id){if(!elements.has(id))elements.set(id,{id,innerHTML:'',textContent:'',value:'',style:{setProperty(){}},classList:{add(){},remove(){},toggle(){}},addEventListener(){},blur(){},focus(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)}
const doc={querySelector:s=>node(s.slice(1)),documentElement:{style:{setProperty(){}}},activeElement:node('body'),addEventListener:(name,fn)=>listeners[name]=fn};
const window={innerHeight:844,visualViewport:{height:844,addEventListener(){}},addEventListener(){}};
const ctx=vm.createContext({console,document:doc,window,screen:{height:844},location:{protocol:'https:'},navigator:{},localStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)},fetch:async(url)=>({ok:true,json:async()=>url.includes('questions-v1')?JSON.parse(fs.readFileSync(path.join(root,'questions-v1.json'),'utf8')):questions}),setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){}});
const js=fs.readFileSync(path.join(root,'app.js'),'utf8');vm.runInContext(js,ctx);
const run=expr=>vm.runInContext(expr,ctx);
setImmediate(()=>{
 assert.equal(run('data.totalQuestions'),1200);
 assert.equal(run('groups.daily.length'),20);
 assert.equal(run('groups.daily[0].length'),10);
 assert.match(node('main').innerHTML,/選擇情境/);
 assert.equal(run('unlocked("daily",1)'),false);
 run("startSession(groups.daily[0].map(q=>q.id),'stage','daily',0)");
 for(let i=0;i<10;i++){
  node('answer').value=i===1?'incorrect test response':questions.questions[i].acceptedAnswers.at(-1).toUpperCase().replace(/\.$/,'');
  run('submitAnswer()');
  if(i===1){assert.equal(run('session.feedback.resolved'),false);run('finishAnswer(false)');assert.equal(run('state.items["V2-0002"].needsReview'),true)}
  else assert.equal(run('session.feedback.correct'),true);
  assert.equal(run('session.feedback.resolved'),true);
  run('nextQuestion()');
 }
 assert.equal(run('view'),'summary');
 assert.equal(run('session.correct'),9);
 assert.equal(run('state.stages["daily:0"]'),9);
 assert.equal(run('unlocked("daily",1)'),true);
 assert.equal(run('state.totalAttempts'),10);
 assert.equal(run('state.totalCorrect'),9);
 assert.equal(run('wrongIds().length'),1);
 assert.equal(run('state.bestStreak'),8);
 assert.equal(run('state.xp'),95);
 run("startSession(wrongIds(),'wrong')");
 node('answer').value=questions.questions[1].answerEn;
 run('submitAnswer();nextQuestion()');
 assert.equal(run('wrongIds().length'),0);
 assert.equal(run('state.totalAttempts'),11);
 assert.equal(run('state.totalCorrect'),10);
 // Different-calendar-day mastery simulation.
 run('state.items["V2-0002"].correctDays=["2001-01-01"];state.items["V2-0002"].lastDate="2001-01-01";');
 assert.equal(run('dueIds().includes("V2-0002")'),true);
 run('startSession(["V2-0002"],"due")');
 node('answer').value=questions.questions[1].answerEn;run('submitAnswer();nextQuestion()');
 assert.equal(run('state.items["V2-0002"].mastered'),true);
 assert.equal(run('countMastered()'),1);
 assert.equal(run('byId.has("EN-0001")'),true);
 run('state.items["EN-0001"]={attempts:2,mastered:true,needsReview:true}');
 assert.equal(run('countMastered()'),1);
 assert.equal(run('wrongIds().includes("EN-0001")'),true);
 assert.equal(run('legacyCount()'),1);
 run('delete state.items["EN-0001"]');
 // Self-review for a non-matching equivalent; don't auto-mark as correct.
 run('startSession(["V2-0003"],"wrong")');node('answer').value='an arbitrary unmatched answer';run('submitAnswer()');
 assert.equal(run('session.feedback.correct'),false);assert.equal(run('session.feedback.resolved'),false);
 run('finishAnswer(true,true);nextQuestion()');assert.equal(run('session.xp'),7);
 // settings and review render
 ['home','review','settings','achievements'].forEach(view=>{run('goto('+JSON.stringify(view)+')');assert.ok(node('main').innerHTML.length>100)});
 run('settingsTab="language";goto("settings")');assert.match(node('main').innerHTML,/男女隨機切換/);
 let persisted=JSON.parse(cache.get('phrasepath-v1-progress'));assert.equal(persisted.totalAttempts,13);assert.equal(persisted.totalCorrect,12);
 assert.ok(run('norm(" I’ll be ready. ")===norm("I\'ll be ready")'));
 console.log('PASS: 1200 question loading, answer matching, unmatched review, streak/XP, unlock, wrong-list review, different-day mastery, self-confirmation, settings rendering, local progress.');
});


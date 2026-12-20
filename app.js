'use strict';
const $=s=>document.querySelector(s);
const el={app:$('#app'),head:$('#header'),main:$('#main'),nav:$('#nav'),modal:$('#modal'),toast:$('#toast')};
const CATS=[
 {id:'daily',title:'日常生活',icon:'⌂',sub:'居家・作息'},
 {id:'travel',title:'旅遊交通',icon:'✈',sub:'機場・飯店'},
 {id:'restaurant',title:'餐廳點餐',icon:'♨',sub:'點餐・飲食'},
 {id:'shopping',title:'購物消費',icon:'▣',sub:'商品・付款'},
 {id:'work',title:'職場商務',icon:'▤',sub:'工作・協調'},
 {id:'social',title:'人際對話',icon:'❝',sub:'聊天・邀請'}
];
const KEY='phrasepath-v1-progress';
const isNew=id=>id.startsWith('V2-');
const PREFKEY='phrasepath-v1-settings';
const defaults={xp:0,totalAttempts:0,totalCorrect:0,bestStreak:0,items:{},stages:{},days:{},lastCat:'daily'};
const defaultPrefs={effects:true,effectVolume:.7,voice:true,voiceVolume:.8,reading:true,readingVolume:.9,voiceMode:'random',accent:'en-US',rate:.9,music:false,musicVolume:.25};
function load(key,fallback){try{return {...fallback,...JSON.parse(localStorage.getItem(key)||'{}')}}catch{return {...fallback}}}
let state=load(KEY,defaults),prefs=load(PREFKEY,defaultPrefs),data,byId=new Map(),groups={},view='home',currentCat='daily',session=null,settingsTab='audio',toastTimer;
let audioCtx,ambientTimer,ambientIndex=0,lastEffect=-1,lastPraise=-1,lastVoice='';
let installedPrompt=null;
const level=()=>Math.floor(state.xp/100)+1;
function rank(){const n=level();return n>=80?'英語達人':n>=50?'自信溝通者':n>=30?'熟練表達者':n>=15?'情境探索者':n>=5?'口語學習者':'起步學員'}
function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));localStorage.setItem(PREFKEY,JSON.stringify(prefs));}catch{notice('無法儲存本機進度，請檢查瀏覽器設定。')}}
function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function norm(s){return String(s).normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").trim().replace(/[.!?。！？]+$/,'').replace(/[,.;:!?]+/g,' ').replace(/\s+/g,' ').trim()}
function countMastered(cat=null){return Object.entries(state.items).filter(([id,v])=>isNew(id)&&v.mastered&&(!cat||byId.get(id)?.category===cat)).length}
function countLearned(cat=null){return Object.entries(state.items).filter(([id,v])=>isNew(id)&&v.attempts&&(!cat||byId.get(id)?.category===cat)).length}
function wrongIds(){return Object.keys(state.items).filter(id=>state.items[id].needsReview&&byId.has(id))}
function dueIds(){return Object.keys(state.items).filter(id=>{const v=state.items[id];return !v.mastered&&!v.needsReview&&v.correctCount>0&&v.lastDate!==today()&&byId.has(id)})}
function stageKey(cat,n){return cat+':'+n}
function unlocked(cat,n){return n===0||(state.stages[stageKey(cat,n-1)]||0)>=8}
function catOf(id){return CATS.find(c=>c.id===id)||CATS[0]}
function notice(message){el.toast.textContent=message;el.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.toast.classList.remove('show'),2400)}
function bar(value){return '<div class="bar"><div class="fill" style="width:'+Math.max(0,Math.min(100,value))+'%"></div></div>'}
function btn(text,action,cls='primary',extra=''){return '<button class="'+cls+'" type="button" data-action="'+action+'" '+extra+'>'+text+'</button>'}
function stat(n,label){return '<div class="stat surface"><strong>'+esc(n)+'</strong><span>'+esc(label)+'</span></div>'}
function renderHeader(){el.head.innerHTML='<div class="brand"><span class="brand-mark">句</span><span>句練英語 <small class="version">V2.0</small></span></div><div class="top-level"><strong>LV. '+level()+' · '+rank()+'</strong><span class="top-xp">'+state.xp.toLocaleString()+' XP</span></div>'}
function renderNav(){const hidden=['practice','summary','stages'].includes(view);el.nav.style.display=hidden?'none':'grid';if(hidden)return;el.nav.innerHTML=[['home','⌂','闖關'],['review','↻','複習'],['achievements','✦','成就'],['settings','⚙','設定']].map(([id,icon,label])=>'<button class="nav-btn" data-action="nav" data-page="'+id+'" aria-current="'+(view===id?'page':'false')+'"><span class="nav-icon" aria-hidden="true">'+icon+'</span>'+label+'</button>').join('')}
function goto(page){view=page;render()}
function render(){renderHeader();renderNav();el.main.classList.toggle('compact-feedback',view==='practice'&&!!session?.feedback);if(!data){el.main.innerHTML='<div class="loading">載入題庫中…</div>';return}
 const html=({home:renderHome,stages:renderStages,practice:renderPractice,summary:renderSummary,review:renderReview,achievements:renderAchievements,settings:renderSettings})[view]||renderHome;
 el.main.innerHTML=html();updateHeight();
}
function legacyCount(){return Object.keys(state.items).filter(id=>!isNew(id)&&state.items[id].attempts).length}
function renderHome(){const learned=countLearned(),mastered=countMastered(),daily=state.days[today()]||0;return '<div class="hero"><div class="hero-main"><div class="stack" style="gap:4px"><span class="caption">已掌握題目</span><strong>'+mastered+' <span style="font-size:13px;font-weight:600;color:var(--muted)">/ 1200</span></strong></div><div class="stack" style="align-items:flex-end"><span class="pill">✦ '+daily+' / 10 今日目標</span><span class="micro">已練習 '+learned+' 題</span></div></div>'+(legacyCount()?'<div class="micro">V1 已練習 '+legacyCount()+' 題仍保留，可在複習中繼續。</div>':'')+bar(mastered/12)+'<div class="row"><span class="micro">下一級：'+(100-state.xp%100)+' XP</span><span class="spacer"></span><span class="micro">'+state.xp%100+' / 100</span></div>'+bar(state.xp%100)+'</div><div class="home-heading"><h2>選擇情境</h2><span class="caption">每區 20 關</span></div><div class="category-grid">'+CATS.map(c=>{const n=countMastered(c.id),a=countLearned(c.id);return '<button class="category-card" data-action="category" data-cat="'+c.id+'" aria-label="'+c.title+'，已練習 '+a+' 題"><div class="row"><span class="category-icon" aria-hidden="true">'+c.icon+'</span><strong>'+c.title+'</strong></div><span class="caption">'+c.sub+'</span><div class="row"><span class="micro">'+a+' / 200</span><span class="spacer"></span><span class="micro">掌握 '+n+'</span></div>'+bar(a/2)+'</button>'}).join('')+'</div>'}
function renderStages(){const c=catOf(currentCat),n=countLearned(c.id);return '<div class="stage-head"><button class="icon-btn" data-action="home" aria-label="返回首頁">←</button><div><h1>'+c.title+'</h1><div class="caption">每關 10 題 · 答對 8 題解鎖下一關</div></div></div><div class="stage-summary surface"><span class="category-icon">'+c.icon+'</span><div class="spacer"><div class="caption">已練習 '+n+' / 200</div><div style="margin-top:6px">'+bar(n/2)+'</div></div><strong>'+Math.round(n/2)+'%</strong></div><div class="stage-keys"><span><i class="legend-dot" style="background:#b4e0c9"></i>已通關</span><span><i class="legend-dot" style="background:#168464"></i>可挑戰</span><span><i class="legend-dot" style="background:#a4afa9"></i>未解鎖</span></div><div class="stage-grid">'+Array.from({length:20},(_,i)=>{const points=state.stages[stageKey(c.id,i)]||0,open=unlocked(c.id,i),diff=groups[c.id][i][0].difficultyLabel,done=points>=8;return '<button class="stage '+(done?'done':open?'next':'locked')+'" data-action="stage" data-stage="'+i+'" '+(!open?'disabled':'')+' aria-label="第 '+(i+1)+' 關 '+diff+(open?'':'，未解鎖')+'"><span>'+String(i+1).padStart(2,'0')+' '+(done?'✓':open?'':'🔒')+'</span><small>'+(points?points+'/10':diff)+'</small></button>'}).join('')+'</div>'}
function shuffle(a){const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b}
function startSession(ids,mode,cat=null,stage=null){if(!ids.length){notice('目前沒有需要複習的題目。');return}
 session={ids:[...ids],mode,cat,stage,i:0,correct:0,streak:0,xp:0,feedback:null,hint:false,typed:'',completed:false,levelStart:level()};if(cat){state.lastCat=cat;save()}view='practice';render();unlockAudio();
}
function qNow(){return byId.get(session.ids[session.i])}
function grammarPanel(q){if(!q.grammarZh)return '<div class="feedback-alt">V1 舊題複習 · 保留原學習紀錄</div>';const source=data.sources?.[q.sourceId],lesson=q.lessonReference,ls=lesson&&data.sources?.[lesson.sourceId];return '<details class="grammar-panel"><summary>文法解析 · '+esc(q.grammarTopic)+'</summary><p>'+esc(q.grammarZh)+'</p><p class="grammar-example">本題：'+esc(q.answerEn)+'</p>'+(source?'<a href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+'（文法延伸閱讀）</a>':'')+(ls?'<a href="'+esc(ls.url)+'" target="_blank" rel="noopener noreferrer">相關課程：'+esc(lesson.theme)+(lesson.items?'（教材第 '+esc(lesson.items.join('、'))+' 項）':'（僅主題）')+'</a>':'')+'<div class="micro">原創情境練習，非影片字幕。</div></details>'}
function renderPractice(){if(!session)return renderHome();const q=qNow(),f=session.feedback,total=session.ids.length,mode=session.mode==='stage'?catOf(session.cat).title+' · 第 '+(session.stage+1)+' 關':session.mode==='wrong'?'錯題複習':'隔日複習';
 const question='<div class="question-card"><div class="label-line"><span>看中文，寫英文'+(isNew(q.id)?'':' · V1 舊題')+'</span><span>'+esc(q.difficultyLabel)+'</span></div><div class="question-text">'+esc(q.promptZh)+'</div></div>';
 const head='<div class="practice-top"><div class="practice-meta"><button class="icon-btn" style="width:30px;height:28px" data-action="exit" aria-label="離開練習">×</button><span>'+esc(mode)+'</span><span>'+String(session.i+1)+' / '+total+' 題</span><span>🔥 '+session.streak+'</span></div>'+bar((session.i+(f?.resolved?1:0))/total*100)+'</div>';
 if(!f){return head+'<div class="practice-main">'+question+'<form id="answerForm" class="input-wrap"><label class="caption" for="answer">請輸入完整英文句子</label><textarea id="answer" class="answer" rows="2" autocomplete="off" autocapitalize="sentences" spellcheck="false" placeholder="Type your answer here…">'+esc(session.typed)+'</textarea>'+(session.hint?'<div class="hint-text">提示：'+esc(q.answerEn.split(/\s+/).slice(0,Math.max(1,Math.floor(q.answerEn.split(/\s+/).length/3))).join(' '))+' …</div>':'')+'</form></div><div class="practice-actions">'+btn('提示','hint','secondary')+btn('確認答案','submit','primary','id="submitBtn"')+'</div><p class="practice-footer">不用選擇題，練習自己寫出一句完整英文。</p>'}
 const accepted=f.resolved&&f.correct,title=accepted?(f.self?'已自行確認正確':f.praise):f.resolved?'已加入錯題':'請比對參考答案';
 return head+'<div class="practice-main">'+question+'<div class="feedback-card '+(!accepted?'review':'')+'"><div class="feedback-title"><span class="status-icon">'+(accepted?'✓':f.resolved?'↻':'?')+'</span><div><strong>'+esc(title)+'</strong><div class="caption">'+(accepted?'+'+f.xp+' XP · '+(f.self?'自我核對':'答題成功'):f.resolved?'下次複習，重練這個句型。':'可能是同義表達，也可能需要修正。')+'</div></div><span class="spacer"></span><button class="icon-btn" data-action="read" aria-label="朗讀標準答案">♫</button></div><div class="feedback-answer">'+esc(q.answerEn)+'</div><div class="feedback-alt">'+(q.acceptedAnswers.find(x=>norm(x)!==norm(q.answerEn))?'另一種說法：'+esc(q.acceptedAnswers.find(x=>norm(x)!==norm(q.answerEn))):'其他自然表達可自行核對')+'</div>'+(!accepted?'<div class="feedback-original">你的答案：'+esc(f.typed)+'</div>':'')+grammarPanel(q)+'</div>'+(!f.resolved?'<div class="review-controls">'+btn('列入錯題','mark-wrong','secondary')+btn('我確認同義','mark-self','secondary')+'</div>':'')+'</div><div class="feedback-actions">'+btn('再聽一次','read','secondary')+btn(session.i===total-1?'完成練習':'下一題','next','primary',!f.resolved?'disabled':'')+'</div>'
}
const praiseList=[
 ['寫得很好！','Nice work!'],['太棒了！','Excellent!'],['這題掌握得不錯','Well done!'],['越來越熟練了',"You're doing great!"],['繼續保持','Keep it up!'],['又進步了一點','Great progress!'],['答得很自然',"That's right!"],['漂亮的一題','Fantastic!'],['好樣的','Good job!'],['很有自信的回答','You nailed it!']
];
function choosePraise(){let n=Math.floor(Math.random()*praiseList.length);if(n===lastPraise)n=(n+1)%praiseList.length;lastPraise=n;return praiseList[n]}
function submitAnswer(){if(!session||session.feedback)return;const input=$('#answer'),typed=(input?.value||session.typed).trim();if(!typed){notice('請先輸入英文答案。');input?.focus();return}
 if(typed.length>300){notice('答案請限制在 300 字元以內。');return}
 const q=qNow(),correct=q.acceptedAnswers.some(a=>norm(a)===norm(typed));
 session.typed=typed;session.feedback={typed,resolved:false,correct:false,praise:'',xp:0,self:false};
 document.activeElement?.blur();
 if(correct)finishAnswer(true,false);else{effect('review');render()}
}
function finishAnswer(correct,self=false){const f=session?.feedback;if(!f||f.resolved)return;const q=qNow(),oldLevel=level(),date=today(),rec=state.items[q.id]||{attempts:0,correctCount:0,correctDays:[],wrongCount:0,needsReview:false,mastered:false,lastDate:''};
 rec.attempts++;rec.lastDate=date;state.totalAttempts++;state.days[date]=(state.days[date]||0)+1;f.correct=correct;f.self=self;f.resolved=true;
 if(correct){session.correct++;session.streak++;rec.correctCount++;rec.correctDays=Array.from(new Set([...(rec.correctDays||[]),date]));rec.needsReview=false;rec.mastered=rec.correctDays.length>=2;
 state.totalCorrect++;state.bestStreak=Math.max(state.bestStreak,session.streak);
 const base=self?7:session.hint?8:10,bonus=session.streak===10?15:session.streak===5?5:0;f.xp=base+bonus;session.xp+=f.xp;state.xp+=f.xp;
 const p=choosePraise();f.praise=p[0];let kind='correct',message=p[1];if(level()>oldLevel){kind='level';message='Level up!';f.praise='升級了！ LV. '+level()}else if(session.streak===10){kind='streak10';message='Ten in a row! Amazing work!';f.praise='連對 10 題！'}else if(session.streak===5){kind='streak5';message='Five in a row! Keep going!';f.praise='連對 5 題！'}
 effect(kind);speak(message,'praise');
 }else{rec.wrongCount++;rec.needsReview=true;rec.mastered=false;rec.correctDays=[];session.streak=0;f.xp=0;effect('wrong')}
 state.items[q.id]=rec;save();render();
}
function nextQuestion(){if(!session?.feedback?.resolved)return;
 if(session.i+1<session.ids.length){session.i++;session.feedback=null;session.typed='';session.hint=false;render();return}
 if(session.completed)return;session.completed=true;
 if(session.mode==='stage'){const key=stageKey(session.cat,session.stage),prior=state.stages[key]||0;state.stages[key]=Math.max(prior,session.correct);session.unlockedNext=prior<8&&session.correct>=8&&session.stage<19;if(session.correct>=8)effect('unlock');save()}
 view='summary';render();
}
function renderSummary(){const s=session,cleared=s.mode!=='stage'||s.correct>=8,title=s.unlockedNext?'新關卡解鎖！':cleared?'本輪完成！':'繼續練習，就差一點！';
 return '<div class="summary"><div class="summary-medal" aria-hidden="true">'+(cleared?'✦':'↻')+'</div><h1>'+title+'</h1><p class="caption">'+(s.mode==='stage'?(s.correct>=8?'已通過本關，可挑戰下一關或複習錯題。':'答對至少 8 題即可解鎖。'): '每次重練，都是累積熟練度。')+'</p><div class="stat-grid">'+stat(s.correct+'/'+s.ids.length,'正確題數')+stat('+'+s.xp,'經驗值')+stat('LV. '+level(),'目前等級')+'</div>'+btn(s.unlockedNext?'挑戰下一關':s.mode==='stage'?'返回關卡':'返回複習','summary-next','primary','style="width:100%"')+btn('再練一次','retry','secondary','style="width:100%"')+btn('回首頁','home','ghost')+'</div>'
}
function renderReview(){const wrong=wrongIds().length,due=dueIds().length;return '<div class="review-screen"><h1>錯題與複習</h1><div class="review-card surface"><div class="row"><span class="category-icon">↻</span><div><h2>錯題重練</h2><div class="caption">修正後移出錯題清單</div></div></div><div class="big-count">'+wrong+' <span class="caption">題待複習</span></div>'+btn('開始練習（最多 10 題）','review-wrong','primary',wrong?'':'disabled')+'</div><div class="review-card surface"><div class="row"><span class="category-icon">◷</span><div><h2>隔日複習</h2><div class="caption">不同日期答對兩次即可掌握</div></div></div><div class="row"><div class="big-count">'+due+'</div><span class="caption">題待複習</span></div>'+btn('開始隔日複習','review-due','secondary',due?'':'disabled')+'</div><div class="caption">V1／V2 錯題與隔日複習皆保留；V2 題目使用獨立進度。更換裝置或清除瀏覽器資料可能遺失紀錄。</div></div>'}
function badges(){return [{s:'✦',n:'第一步',v:state.totalCorrect>=1},{s:'⚡',n:'連對 5 題',v:state.bestStreak>=5},{s:'♜',n:'十連擊',v:state.bestStreak>=10},{s:'✓',n:'掌握 50 題',v:countMastered()>=50},{s:'⬡',n:'LV.10',v:level()>=10},{s:'☼',n:'六區探索',v:CATS.every(c=>countLearned(c.id)>0)}]}
function renderAchievements(){return '<div class="achievement-screen"><h1>我的成就</h1><div class="stat-grid">'+stat(level(),'等級')+stat(state.bestStreak,'最高連對')+stat(countMastered(),'已掌握')+'</div><h2>情境進度</h2><div class="progress-list">'+CATS.map(c=>{const n=countLearned(c.id);return '<div class="progress-item surface"><strong>'+c.title+'</strong>'+bar(n/2)+'<span class="micro" style="text-align:right">'+n+'/200</span></div>'}).join('')+'</div><h2>能力徽章</h2><div class="badges">'+badges().map(b=>'<div class="badge-card surface '+(!b.v?'locked':'')+'"><span class="symbol">'+b.s+'</span><strong>'+b.n+'</strong></div>').join('')+'</div></div>'}
function toggle(key,label){return '<div class="setting-row"><label for="setting-'+key+'">'+label+'</label><input type="checkbox" class="toggle" id="setting-'+key+'" data-pref="'+key+'" '+(prefs[key]?'checked':'')+' aria-label="'+label+'"></div>'}
function volume(key){return '<div class="volume-line"><label for="setting-'+key+'">音量</label><input id="setting-'+key+'" type="range" min="0" max="1" step=".05" value="'+prefs[key]+'" data-pref="'+key+'"></div>'}
function select(key,label,opts){return '<div class="setting-row"><label for="setting-'+key+'">'+label+'</label><select data-pref="'+key+'" id="setting-'+key+'">'+opts.map(([v,t])=>'<option value="'+v+'" '+(String(prefs[key])===String(v)?'selected':'')+'>'+t+'</option>').join('')+'</select></div>'}
function renderSettings(){let content;if(settingsTab==='audio')content='<div class="setting-card surface">'+toggle('effects','答題音效')+volume('effectVolume')+toggle('voice','鼓勵語音')+volume('voiceVolume')+toggle('reading','英文朗讀')+volume('readingVolume')+toggle('music','背景音樂')+volume('musicVolume')+'</div>'+btn('試聽音效','test-sound','secondary')+'<div class="caption">答對、連對、升級、答錯使用不同短音效；背景音樂預設關閉。</div>';
 else content='<div class="setting-card surface">'+select('voiceMode','語音選擇',[['random','男女隨機切換'],['male','偏好男聲'],['female','偏好女聲']])+select('accent','發音偏好',[['en-US','美式英文'],['en-GB','英式英文']])+select('rate','朗讀速度',[[.7,'慢速'],[.9,'自然偏慢'],[1,'自然'],[1.15,'較快']])+'</div>'+btn('試聽英文','test-voice','secondary')+'<p class="caption">男女聲與口音取決於裝置已安裝的英文語音；若無指定聲音，將使用現有英語語音。可在手機系統語音設定增加語音。</p>'+btn('匯出學習進度','export','secondary');
 return '<div class="settings-screen"><h1>語音與音效設定</h1><div class="setting-tabs"><button data-action="settings-tab" data-tab="audio" class="setting-tab '+(settingsTab==='audio'?'active':'')+'">音效控制</button><button data-action="settings-tab" data-tab="language" class="setting-tab '+(settingsTab==='language'?'active':'')+'">朗讀設定</button></div>'+content+'</div>'}
function dialog(title,content,actions){el.modal.innerHTML='<div class="stack"><h2>'+esc(title)+'</h2><p class="caption">'+esc(content)+'</p><div class="stack">'+actions+'</div></div>';if(!el.modal.open)el.modal.showModal()}
function askExit(){dialog('離開本輪？','已作答的進度會保留，但本關尚未完成。',btn('繼續練習','close-modal','primary')+btn('離開本輪','confirm-exit','secondary'))}
function hideDialog(){if(el.modal.open)el.modal.close()}
function unlockAudio(){try{if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();if(prefs.music&&!ambientTimer)startMusic()}catch{}}
function tone(freq,start,dur,vol,type='sine'){if(!audioCtx||vol<=0)return;try{const o=audioCtx.createOscillator(),gain=audioCtx.createGain();o.type=type;o.frequency.value=freq;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,vol),start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+dur);o.connect(gain);gain.connect(audioCtx.destination);o.start(start);o.stop(start+dur+.02)}catch{}}
const sequences={correct:[[525,660],[494,622,740],[587,784],[440,660],[660,880],[392,523,659]],streak5:[[523,659,784,1047]],streak10:[[440,554,659,880,1047]],level:[[392,523,659,784,1047,1319]],unlock:[[523,659,784,1047]],review:[[440,392]],wrong:[[330,294]],test:[[523,659,784]]};
function effect(kind){if(!prefs.effects)return;unlockAudio();if(!audioCtx)return;const seqs=sequences[kind]||sequences.correct;let i=Math.floor(Math.random()*seqs.length);if(i===lastEffect&&seqs.length>1)i=(i+1)%seqs.length;lastEffect=i;const t=audioCtx.currentTime+.01,vol=.065*prefs.effectVolume;seqs[i].forEach((f,j)=>tone(f,t+j*.095,.17,vol,kind==='wrong'||kind==='review'?'sine':'triangle'))}
function startMusic(){if(ambientTimer||!prefs.music||!audioCtx)return;const notes=[[261.63,329.63,392],[220,261.63,329.63],[174.61,220,261.63],[196,246.94,293.66]];const loop=()=>{if(!prefs.music||document.hidden)return;const chord=notes[ambientIndex++%notes.length],t=audioCtx.currentTime+.05;chord.forEach((n,i)=>tone(n,t+i*.36,1.35,.012*prefs.musicVolume,'sine'))};loop();ambientTimer=setInterval(loop,3000)}
function stopMusic(){clearInterval(ambientTimer);ambientTimer=null}
function pickVoice(){if(!('speechSynthesis'in window))return null;const voices=speechSynthesis.getVoices();const all=voices.filter(v=>v.lang.toLowerCase().startsWith('en'));let pool=all.filter(v=>v.lang.toLowerCase().replace('_','-')===prefs.accent.toLowerCase());if(!pool.length)pool=all;if(!pool.length)return null;
 const male=/\b(male|david|mark|guy|daniel|alex|tom|james|fred|aaron|arthur|rishi|oliver|george|ryan)\b/i;
 const female=/\b(female|zira|samantha|karen|victoria|jenny|aria|susan|serena|moira|tessa|hazel|emma|amy|sonia|libby)\b/i;
 let alt=pool;if(prefs.voiceMode==='male'){const m=pool.filter(v=>male.test(v.name)&&!female.test(v.name));if(m.length)alt=m}
 if(prefs.voiceMode==='female'){const f=pool.filter(v=>female.test(v.name));if(f.length)alt=f}
 const notLast=alt.filter(v=>v.name!==lastVoice);const use=prefs.voiceMode==='random'&&notLast.length?notLast:alt;
 const v=use[Math.floor(Math.random()*use.length)]||null;if(v)lastVoice=v.name;return v;
}
function speak(text,kind='reading',force=false){if(kind==='praise'&&!prefs.voice&&!force)return;if(kind==='reading'&&!prefs.reading&&!force){notice('英文朗讀已關閉，可在設定開啟。');return}if(!('speechSynthesis'in window)){if(kind==='reading')notice('此裝置未支援語音朗讀。');return}
 try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);const v=pickVoice();u.lang=v?.lang||prefs.accent;if(v)u.voice=v;u.rate=Number(prefs.rate);u.volume=kind==='praise'?prefs.voiceVolume:prefs.readingVolume;u.onerror=e=>{if(kind==='reading'&&e.error!=='canceled'&&e.error!=='interrupted')notice('裝置暫時無法朗讀，請確認已安裝英文語音。')};speechSynthesis.speak(u)}catch{if(kind==='reading')notice('裝置暫時無法朗讀。')}}
function updateHeight(){const vv=window.visualViewport,h=Math.round(vv?vv.height:window.innerHeight);document.documentElement.style.setProperty('--app-height',h+'px');const focused=document.activeElement?.id==='answer';const keyboard=focused&&h<Math.max(window.innerHeight,screen.height*.7)-70;el.app.classList.toggle('keyboard',keyboard||focused&&h<500)}
function exportProgress(){const blob=new Blob([JSON.stringify({app:'PhrasePath',version:2,state,prefs},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='句練英語-進度備份.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('已提出下載進度紀錄。')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const a=b.dataset.action;unlockAudio();
 switch(a){
 case 'nav':goto(b.dataset.page);break;
 case 'home':hideDialog();session=null;goto('home');break;
 case 'category':currentCat=b.dataset.cat;goto('stages');break;
 case 'stage':{const n=Number(b.dataset.stage);if(unlocked(currentCat,n))startSession(groups[currentCat][n].map(q=>q.id),'stage',currentCat,n);break}
 case 'submit':submitAnswer();break;
 case 'hint':if(!session||session.feedback)break;session.typed=$('#answer')?.value||'';session.hint=!session.hint;render();break;
 case 'next':nextQuestion();break;
 case 'mark-wrong':finishAnswer(false);break;
 case 'mark-self':finishAnswer(true,true);break;
 case 'read':if(session)speak(qNow().answerEn);break;
 case 'exit':askExit();break;
 case 'close-modal':hideDialog();break;
 case 'confirm-exit':{hideDialog();const cat=session?.cat;session=null;if(cat){currentCat=cat;goto('stages')}else goto('review');break}
 case 'review-wrong':startSession(shuffle(wrongIds()).slice(0,10),'wrong');break;
 case 'review-due':startSession(shuffle(dueIds()).slice(0,10),'due');break;
 case 'summary-next':{const s=session;if(s.unlockedNext){currentCat=s.cat;startSession(groups[s.cat][s.stage+1].map(q=>q.id),'stage',s.cat,s.stage+1)}else if(s.mode==='stage'){currentCat=s.cat;session=null;goto('stages')}else{session=null;goto('review')}break}
 case 'retry':{const s=session;startSession(s.ids,s.mode,s.cat,s.stage);break}
 case 'settings-tab':settingsTab=b.dataset.tab;render();break;
 case 'test-sound':effect('test');break;
 case 'test-voice':speak('Nice work! You are making great progress.','reading',true);break;
 case 'export':exportProgress();break;
 }
});
document.addEventListener('submit',e=>{if(e.target.id==='answerForm'){e.preventDefault();submitAnswer()}});
document.addEventListener('keydown',e=>{if(e.target.id==='answer'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submitAnswer()}});
document.addEventListener('input',e=>{if(e.target.id==='answer'&&session){session.typed=e.target.value;return}const key=e.target.dataset.pref;if(!key)return;if(e.target.type==='range'){prefs[key]=Number(e.target.value);save()}});
document.addEventListener('change',e=>{const key=e.target.dataset.pref;if(!key)return;prefs[key]=e.target.type==='checkbox'?e.target.checked:e.target.type==='range'||key==='rate'?Number(e.target.value):e.target.value;save();if(key==='music'){if(prefs.music){unlockAudio();startMusic()}else stopMusic()}if(key==='voice'&&!prefs.voice||key==='reading'&&!prefs.reading){if('speechSynthesis'in window)speechSynthesis.cancel()}});
window.addEventListener('resize',updateHeight);window.visualViewport?.addEventListener('resize',updateHeight);document.addEventListener('focusin',updateHeight);document.addEventListener('focusout',()=>setTimeout(updateHeight,80));
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installedPrompt=e});
if('speechSynthesis'in window)speechSynthesis.getVoices();
async function init(){try{const response=await fetch('./questions.json?v=2.0.1');if(!response.ok)throw new Error('題庫載入失敗');data=await response.json();if(data.questions.length!==1200)throw new Error('題庫不完整');for(const q of data.questions)byId.set(q.id,q);if(data.schemaVersion==='2.0.0'){const legacyResponse=await fetch('./questions-v1.json');if(legacyResponse.ok){const legacy=await legacyResponse.json();for(const q of legacy.questions)if(!byId.has(q.id))byId.set(q.id,q);}}for(const c of CATS){const list=data.questions.filter(q=>q.category===c.id);groups[c.id]=Array.from({length:20},(_,i)=>list.slice(i*10,i*10+10))}render();if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(err){el.main.innerHTML='<div class="loading"><div class="stack"><strong>'+esc(err.message)+'</strong><span class="caption">請使用網頁伺服器開啟 APP。</span><button class="secondary" onclick="location.reload()">重新載入</button></div></div>'}}
init();


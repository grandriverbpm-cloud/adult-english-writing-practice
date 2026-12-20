import json, re, collections, random, pathlib
root=pathlib.Path(__file__).resolve().parents[1]
legacy=json.loads((root/'questions-v1.json').read_text())
# Descriptive grammar labels and short original commentary; references are learning guides, not sentence origin.
notes={
'there':('存在與可用性','there is/are 表示某處有某物；依主詞單複數選 is 或 are。'),
'past':('過去的事','用過去式敘述已發生的事；did 後接原形，had + 過去分詞可表更早的過去。'),
'imper':('指示與建議','祈使句通常以動詞原形開頭，省略主詞 you；please 可增加禮貌。'),
'progress':('進行與安排','be + V-ing 表示正在進行或近期已安排的事；注意 be 動詞與主詞一致。'),
'request':('禮貌請求','用 could、would、may 或其他委婉表達提出請求；助動詞後通常接原形。'),
'present':('現在的狀態與習慣','現在簡單式表達事實、習慣或時刻表；第三人稱單數注意動詞變化。'),
'gerund':('動名詞','V-ing 可當名詞或接在介系詞、enjoy、avoid 等動詞後，表達活動。'),
'order':('語序與子句','注意子句語序；間接問句使用主詞＋動詞，不把問句的倒裝帶入子句。強調句另有固定語序。'),
'future':('未來與臨時決定','will + 原形動詞表示未來、意願或臨時決定。'),
'perfect':('完成式','have/has + 過去分詞，連結過去與現在；have been + V-ing 強調持續進行。'),
'adjective':('狀態與形容詞','be、feel、look、sound 等可連接形容詞，描述主詞的狀態或感受。'),
'inf':('不定詞','to + 動詞原形常接在 want、need、plan、decide 等之後，也可表示目的。'),
'question':('疑問句','疑問詞與助動詞依要詢問的資訊排列；do/does/did 後面用原形動詞。'),
'modal':('情態與必要性','can、must、should 等後接動詞原形；have to 表示必要性。'),
'enough':('程度與能力','too 表示程度超過需求；enough 表示足夠，通常放在形容詞後或名詞前。'),
'time':('時間子句','before、after、once、until 等連接時間；談未來時，時間子句通常用現在式。'),
'compare':('比較與選擇','比較級配合 than；rather than 表達選擇；the + 比較級搭配另一個 the + 比較級表連動。'),
'relative':('修飾與關係子句','用 that、which、who 或省略關係詞的子句補充名詞資訊，注意先行詞。'),
'passive':('被動語態','be + 過去分詞強調接受動作的對象；情態動詞後可用 be + 過去分詞。'),
'condition':('條件與假設','if、unless、provided、as long as 等表條件；假設與事實相反時需留意時態與情態動詞。'),
'reported':('轉述與想法','said/thought 等後接子句，注意代名詞、時間與時態變化。'),
'contrast':('轉折讓步','but、even though、even if、no matter 等連接對比或讓步資訊。'),
'wish':('願望與假設','wish + 過去完成式表對過去的遺憾；would rather + 主詞 + 過去式表希望別人做某事。'),
'purpose':('目的','to、so that 或 in case 等可說明目的或預防情況，依語意搭配正確時態。')
}
def fill(s,i):
 return re.sub(r'\[([^\[\]]+)\]',lambda m:m.group(1).split('/')[i],s)
def expand(s):
 # Only unambiguous contractions; do not expand ambiguous 'd or 's indiscriminately.
 pairs={"I'm":"I am","we're":"we are","you're":"you are","they're":"they are","I've":"I have","we've":"we have","you've":"you have","they've":"they have","I'll":"I will","we'll":"we will","you'll":"you will","he'll":"he will","she'll":"she will","don't":"do not","doesn't":"does not","didn't":"did not","can't":"cannot","couldn't":"could not","won't":"will not","wouldn't":"would not","shouldn't":"should not","isn't":"is not","aren't":"are not","wasn't":"was not","weren't":"were not","haven't":"have not","hasn't":"has not","hadn't":"had not","there's":"there is","I'd like":"I would like","I'd rather":"I would rather","I'd love":"I would love","I'd prefer":"I would prefer","I'd appreciate":"I would appreciate","let's":"let us","what's":"what is","who's":"who is"}
 for a,b in pairs.items():
  s=re.sub(r'(?<!\w)'+re.escape(a)+r'(?!\w)',lambda m:b[0].upper()+b[1:] if m.group()[0].isupper() else b[0].lower()+b[1:],s,flags=re.I)
 return s
def alternatives(s,tag):
 out=[s,expand(s)]
 # Meaning-preserving local substitutions (only well-defined phrases).
 for a,b in [('Could you ','Would you '),('Could we ','Can we '),('I would like ','I’d like '),("I'd like ","I would like "),('subway station','metro station'),('airplane','plane'),('cell phone','mobile phone'),('restroom','toilet'),('fridge','refrigerator'),('elevator','lift'),('license plate','number plate'),('taxi','cab'),('takeout','takeaway'),('vacation','holiday'),('mom','mother'),('dad','father'),('coworker','colleague'),('a bit','a little'),('right away','immediately'),('in advance','ahead of time'),('at the moment','right now'),('a little more','a bit more'),('quotation','quote'),('canceled','cancelled'),('traveling','travelling'),('organizing','organising'),('color','colour')]:
  if a in s and not (a in ('Could you ','Could we ') and tag!='request'):
   # require word boundary for single words, except explicitly multiword starts
   alt=re.sub(r'(?<!\w)'+re.escape(a)+r'(?!\w)' if not a.endswith(' ') else re.escape(a),b,s)
   out.append(alt)
 # Safe register and word-order variants, without deleting meaningful content.
 for start, alternatives in [
  ("Could I ",["Can I ","May I "]),("May I ",["Can I ","Could I "]),
  ("Can I ",["Could I "]),("Could we ",["Can we "]),
  ("I'd like to ",["I would like to "]),("I want to ",["I'd like to "]),
  ("I have to ",["I need to "]),("I need to ",["I have to "]),
  
  ("I'm not sure ",["I'm unsure "]),("I'm looking for ",["I'm trying to find "]),
  ("I'd rather ",["I would rather "]),("I'd love to ",["I would love to "]),
  ("Let me know ",["Please let me know "]),("Make sure ",["Please make sure "]),
  ("Don't forget ",["Remember "]),("I'm glad ",["I'm happy "]),
  ("I hope ",["Hopefully, "]),("We've already ",["We have already "]),
 ]:
  if s.startswith(start):
   if start=="How much does " and not s.endswith(" cost?"):continue
   if start=="Don't forget " and not s.startswith("Don't forget to "):continue
   if start=="I hope ":continue # no general substitution without punctuation / subject review
   for alt in alternatives:out.append(alt+s[len(start):])
 if s.startswith("Please ") and tag in ("imper","request"):
  tail=s[7:];out.append(tail[0].upper()+tail[1:].rstrip(".")+", please.")
 elif s.endswith(", please.") and tag in ("imper","request"):
  tail=s[:-9];out.append("Please "+tail[0].lower()+tail[1:]+".")
 return list(dict.fromkeys(out))
categories=legacy['categories']
questions=[]; frames=set(); seen_zh=set(); seen_en=set()
for cat in categories:
 rows=(root/'content'/f"{cat['id']}.txt").read_text().splitlines()
 assert len(rows)==100,(cat,len(rows))
 # each difficulty cohort appears in two rotations. No pair in the same stage.
 for start,end,diff,label in [(0,40,'basic','基礎'),(40,80,'intermediate','中階'),(80,100,'advanced','進階')]:
  seq=list(range(start,end))
  random.Random(f"{cat['id']}-{diff}").shuffle(seq)
  for variant,order in [(0,seq),(1,seq[len(seq)//2:]+seq[:len(seq)//2])]:
   # greedily avoid neighboring grammar categories as far as the mix permits
   pending=order[:]; order=[]
   while pending:
    last=rows[order[-1]].split('|')[-1] if order else None
    idx=next((i for i,n in enumerate(pending) if rows[n].split('|')[-1]!=last),0)
    order.append(pending.pop(idx))
   for n in order:
    zh,en,tag=rows[n].split('|')
    assert en.count('[')==en.count(']') and zh.count('[')==zh.count(']') and all(len(x.split('/'))==2 for x in re.findall(r'\[([^\]]+)\]',zh+en)),(cat,n)
    frame=f"{cat['id']}-{n+1:03d}"
    frames.add(frame)
    a,b=fill(zh,variant),fill(en,variant)
    assert a not in seen_zh,(frame,a)
    assert b.lower() not in seen_en,(frame,b)
    seen_zh.add(a);seen_en.add(b.lower())
    title,note=notes[tag]
    ref='cambridge-requests' if tag=='request' else 'bc-grammar'
    questions.append(dict(id=f"V2-{len(questions)+1:04d}",category=cat['id'],categoryLabel=cat['label'],difficulty=diff,difficultyLabel=label,pattern=frame,grammarTopic=title,grammarCode=tag,promptZh=a,answerEn=b,acceptedAnswers=alternatives(b,tag),type='zh_to_en_free_text',grammarZh=note,sourceId=ref,contentOrigin='original'))
assert len(questions)==1200 and len(frames)==600
result={**legacy,'schemaVersion':'2.0.0','contentMethod':'600 個原創情境表達組，每組兩題，分散至不同關卡；表達組不是 600 種獨立文法規則。已查閱 Lemon English 公開課程中英對照的可見內容，並核實 Kendra 播放清單 30 部影片的主題；題目為原創，相關題目標示課程的共同表達主題，不是影片原句。','referenceVideos':legacy['referenceVideos'],'sourceAudit':{'playlist':'Kendra’s Language School：常用英语口语训练，頁面列出 30 部影片，包含基礎短句、旅遊度假、對話、慢速聽力、發音。首部影片未能播放，未核實逐句字幕。','video':'已從影片描述找到作者 Lemon English 公開中英課程 https://lemonenglish.co/course-2026-09-19/；查閱可見文稿第 1–166 項，歸納近期安排、提醒、幫忙、程度比較、日常狀態及友善回應。未全片逐秒核對。','questionOrigin':'original','checked':'2026-12-20'},'sources':{'cambridge-requests':{'title':'Cambridge English Grammar Today – Requests','url':'https://dictionary.cambridge.org/grammar/british-grammar/requests','role':'文法延伸閱讀；不是題目出處'},'bc-grammar':{'title':'British Council LearnEnglish – Grammar','url':'https://learnenglish.britishcouncil.org/free-resources/grammar/a1-a2','role':'文法延伸閱讀；不是題目出處'},'bc-intermediate':{'title':'British Council LearnEnglish – B1–B2 grammar','url':'https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2','role':'中進階文法延伸閱讀；不是題目出處'},'bc-speaking':{'title':'British Council LearnEnglish – Speaking','url':'https://learnenglish.britishcouncil.org/free-resources/speaking','role':'口說學習方向，不是題目出處'}},'gradingNotes':{**legacy['gradingNotes'],'practiceDesign':'同一關包含十個不同表達組；同組兩題分在該難度不同關卡。','quality':'題目與標準答案去重；成對內容由原創英文與中文撰寫。自動測試不等於獨立母語者逐題複核。'},'questions':questions}
related={
 'daily-003':([72,98],'請他人維持物品／門窗狀態'),
 'daily-008':([10,36,86],'暫時放置物品'),
 'daily-011':([9,73],'表示很快回來的安排'),
 'daily-016':([64,160],'提醒對方記得做事情'),
 'daily-018':([111,150],'描述尚有剩餘時間或物品'),
 'daily-019':([122],'描述物品是否乾燥'),
 'daily-028':([102],'調整音量的請求'),
 'daily-031':([116],'暫時保留物品'),
 'daily-042':([51],'說明先前安排'),
 'daily-043':([123],'先完成手邊的事再安排下一步'),
 'daily-048':([14],'表示不需要很長時間'),
 'daily-064':([41,89],'說明自己剛好在附近'),
 'shopping-021':([151],'詢問或說明物品位置'),
 'shopping-022':([61],'尋找符合需求的物品'),
 'shopping-056':([58,82],'用比較表達產品差異'),
 'social-030':([128],'描述比之前更好的狀態'),
 'social-035':([51,63],'說明原有或近期安排'),
 'social-036':([121],'未理解時請對方再表達'),
 'social-048':([104,115],'用比較表達超過原先預期'),
 'work-008':([4],'主動表示接手處理某事'),
}
result['sources']['lemon-course']={'title':'Lemon English：200句順口日常英語（作者公開教材）','url':'https://lemonenglish.co/course-2026-09-19/','role':'實際查閱的課程內容，依共同表達主題關聯；非題目逐句來源'}
result['sources']['kendra-playlist']={'title':'Kendra’s Language School：常用英语口语训练','url':legacy['referenceVideos'][0],'role':'已核實課程列表與主題；未核實個別字幕'}
result['sources']['kendra-travel']={'title':'Kendra’s Language School：旅遊度假英語短句','url':'https://www.youtube.com/watch?v=4EvYGv29PTU','role':'已核實清單第4堂課主題；未取得字幕'}
for q in questions:
 if q['pattern'] in related:
  numbers,theme=related[q['pattern']]
  q['lessonReference']={'sourceId':'lemon-course','items':numbers,'theme':theme,'relation':'共同表達主題，原創題目並非字幕'}
 elif q['category']=='travel':
  q['lessonReference']={'sourceId':'kendra-travel','theme':'旅遊度假英語','relation':'僅課程主題相關，未核實字幕'}
 if q['sourceId']=='bc-grammar' and q['difficulty']!='basic':q['sourceId']='bc-intermediate'
(root/'questions.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')))
print('Built',len(questions),'questions;',len(frames),'expression families;',collections.Counter(x['difficulty'] for x in questions))

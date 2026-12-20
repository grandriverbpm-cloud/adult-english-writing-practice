const {chromium}=require('playwright');const assert=require('node:assert/strict');
const base=process.env.TEST_URL||'http://127.0.0.1:8765';
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const [width,height] of [[360,640],[393,852],[768,1024]]) {
  const context=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:true});
  const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{if(!localStorage.getItem('phrasepath-v1-progress'))localStorage.setItem('phrasepath-v1-progress',JSON.stringify({xp:120,stages:{'daily:0':9},items:{'EN-0001':{attempts:2,needsReview:true,correctCount:0,mastered:false}}}))});
  await p.goto(base);await p.getByText('選擇情境').waitFor();
  assert.match(await p.locator('#header').innerText(),/V2.0/);
  assert.match(await p.locator('#main').innerText(),/V1 已練習 1 題/);
  await p.locator('[data-cat=daily]').click();assert.equal(await p.locator('[data-stage="1"]').isEnabled(),true);
  await p.locator('[data-stage="0"]').click();
  const check=async(selector)=>{const b=await p.locator(selector).boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,JSON.stringify({width,height,selector,b}));};
  await check('#answer');await check('#submitBtn');
  await p.locator('#answer').fill('not matching');await p.locator('#submitBtn').click();
  await p.locator('.grammar-panel summary').click();await p.locator('.grammar-panel a').waitFor();
  await check('[data-action=next]');await p.locator('[data-action=mark-wrong]').click();
  await p.locator('[data-action=next]').click();await check('#submitBtn');
  assert.deepEqual(errors,[]);
  await context.close();console.log('PASS browser viewport',width,height,'V1 history, unlock, practice, explanation, review, navigation');
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

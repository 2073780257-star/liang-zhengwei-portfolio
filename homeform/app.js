'use strict';
const $ = s => document.querySelector(s), app = $('#app');
const escapeHTML = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read = (k,fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const write = (k,v) => { try { localStorage.setItem(k,JSON.stringify(v)); return true; } catch { return false; } };
let records = read('homeform.records.v2',[]); if(!Array.isArray(records)) records=[];
records=records.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.elapsedMs));
let plan=read('homeform.plan.v2',{minutes:10,goal:'开始活动',weekly:3});
if(!plan||![5,10,15,20].includes(Number(plan.minutes)))plan={minutes:10,goal:'开始活动',weekly:3};
let voice=read('homeform.voice',true), cameraFacing=read('homeform.cameraFacing','user'), current='home', session=null, model=null, modelLoading=null, stream=null, objectUrl=null, movementRecognizer=null;
let coachRun=null;
let raf=0,timer=0,epoch=0,poseGeneration=0,inferenceGeneration=-1,lastFrame=-1,processing=false,inferenceBlocked=false,inferenceTime=0,inferencePromise=null,poseWarmed=false,lastMessage='',lossStart=0,side=null,savedId=null,pendingFile=null,toastTimer,loadingPose=null,wakeLock=null;
let modelWarmup=null,warmupScheduled=false;
const speechCooldowns=new Map();
const nativeVoice=window.homeformTts;
if(nativeVoice)nativeVoice.onmessage=event=>{
 const status=$('#speechStatus');
 if(status)status.textContent=({initializing:'正在准备安卓语音',speaking:'语音正在播报',done:'播报结束',unavailable:'安卓语音不可用，请检查系统文字转语音引擎和中文语音包。'})[event.data]||'';
};
function stopSpeech(){
 if(nativeVoice)nativeVoice.postMessage(JSON.stringify({action:'stop'}));
 if(window.speechSynthesis)window.speechSynthesis.cancel();
}
const counter=new HomefitPose.SquatCounter();
window.homeformUpdatePlan=p=>{if(p&&typeof p==='object')plan=p;};
const figure='<svg viewBox="0 0 160 180" aria-hidden="true"><circle cx="82" cy="31" r="15" fill="#76dfc6"/><g fill="none" stroke="#afbbbfa0" stroke-width="11" stroke-linecap="round"><path d="M78 55 L67 103 L39 123 L67 159 M67 103 L110 112 L124 159 M75 62 L105 78 L137 65"/></g><path d="M20 170 H146" stroke="#4c6370" stroke-width="2"/></svg>';
const heading=(title,sub)=>`<div class="eyebrow">HOME TRAINING</div><h1>${title}</h1><p class="muted">${sub}</p>`;
const nav=(to,label,primary=false)=>`<button data-nav="${to}" class="${primary?'primary':''}">${label}</button>`;
const fmt=ms=>`${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
const own=()=>records.filter(r=>!r.demo), totalMinutes=()=>Math.floor(own().reduce((s,r)=>s+r.elapsedMs,0)/60000);
const isLocalHost=()=>['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const cameraEnvironment=()=>window.isSecureContext||isLocalHost();
async function acquireScreenWakeLock(){
 if(!('wakeLock'in navigator)||document.visibilityState!=='visible'){const status=$('#keepAwakeStatus');if(status)status.textContent='此浏览器暂不能保持屏幕常亮。请保持页面在前台，并避免锁屏。';return false;}
 try{if(wakeLock&&!wakeLock.released)return true;const lock=await navigator.wakeLock.request('screen');wakeLock=lock;lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null;const status=$('#keepAwakeStatus');if(status&&document.visibilityState==='visible'&&session?.status==='running')status.textContent='系统释放了屏幕常亮；请保持页面在前台，若摄像头中断可重新尝试。';},{once:true});const status=$('#keepAwakeStatus');if(status)status.textContent='屏幕常亮已开启。训练时请留在此页面；设备或浏览器仍可能中断摄像头。';return true;}catch{wakeLock=null;const status=$('#keepAwakeStatus');if(status)status.textContent='此浏览器无法保持屏幕常亮。请保持页面在前台，并避免锁屏。';return false;}
}
function releaseScreenWakeLock(){const lock=wakeLock;wakeLock=null;if(lock&&!lock.released)lock.release().catch(()=>{});}
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',3500);}
window.homeformToast=toast;
function go(to){if(session&&['running','paused','loading','error'].includes(session.status)){askEnd();return;}if(window.homeformCloud?.configured&&!window.homeformCloud.user&&to!=='login')to='login';if(coachRun&&['home','plan','train'].includes(to))coachRun=null;current=to;history.replaceState(null,'','#'+to);render();scrollTo(0,0);}
window.homeformStartPlan=routine=>{
 if(!routine?.moves?.length)return;
 const index=routine.moves.findIndex((_,i)=>!HomeformCoach.moveCompleted(records,routine,i));
 if(index<0)return;
 coachRun={routine,index};session=null;window.homeformSetExercise?.(routine.moves[index].key,'prepare');
};
window.homeformCancelCoach=()=>{coachRun=null;};
window.homeformCoachContext=()=>coachRun;
const nextCoachIndex=()=>coachRun?coachRun.routine.moves.findIndex((_,index)=>index>coachRun.index&&!HomeformCoach.moveCompleted(records,coachRun.routine,index)):-1;
function render(){
 if(window.homeformCloud?.configured&&(!window.homeformCloud.user||window.homeformCloud.recovering))current='login';
 document.body.classList.toggle('is-login',current==='login');
 if(current==='login'){document.querySelectorAll('.bottom button').forEach(b=>b.removeAttribute('aria-current'));window.homeformCloud?.renderLogin?.(app);return;}
 if(current==='home')scheduleModelWarmup();
 if(window.renderExpanded?.({current,plan,records,own:own(),totalMinutes:totalMinutes(),nav,heading,figure,escapeHTML}))return;
 document.querySelectorAll('.bottom button').forEach(b=>{b.removeAttribute('aria-current');if(b.dataset.nav===(['detail','prepare','active'].includes(current)?'train':['history','record','result'].includes(current)?'mine':current))b.setAttribute('aria-current','page');});
 if(current==='home')app.innerHTML=heading('今天，动一动就好。','小空间也能开始。选择适合自己的时间，随时暂停。')+`<div class="grid"><div class="stack"><section class="card hero"><div><span class="badge">无器械 · 入门</span><h2>从一组深蹲开始</h2><p class="muted">先看动作，再选择手动跟练或摄像头辅助。</p>${nav('detail','查看今天的训练',true)}</div>${figure}</section><section class="card"><h2>本周计划</h2><p class="muted">${escapeHTML(plan.goal)} · 每次 ${plan.minutes} 分钟 · 每周 ${plan.weekly} 次</p><div class="actions">${nav('plan','调整我的计划')}${nav('history','查看训练记录')}</div></section></div><section class="card"><h2>自己的进步，自己看见</h2><div class="stat-row"><div class="stat"><b>${own().length}</b><span>已保存训练</span></div><div class="stat"><b>${totalMinutes()}</b><span>累计分钟</span></div><div class="stat"><b>${plan.weekly}</b><span>每周目标</span></div></div><p class="notice">首次试用可以先选择手动跟练。示例视频只用于验证识别，不计入你的训练统计。</p>${nav('train','选择练习')}</section></div>`;
 else if(current==='plan')app.innerHTML=heading('我的训练计划','由你决定目标和时长，计划可以随时调整。')+`<div class="grid"><form id="planForm" class="card"><label for="goal">这次想获得什么</label><select id="goal">${['开始活动','增强力量','建立习惯'].map(x=>`<option ${x===plan.goal?'selected':''}>${x}</option>`).join('')}</select><label for="minutes">每次预留时间</label><select id="minutes">${[5,10,15,20].map(x=>`<option value="${x}" ${x==plan.minutes?'selected':''}>${x} 分钟</option>`).join('')}</select><label for="weekly">每周训练次数</label><select id="weekly">${[2,3,4,5].map(x=>`<option ${x==plan.weekly?'selected':''}>${x}</option>`).join('')}</select><p class="muted small">预留时间只是目标，结束时按实际训练时长记录。</p><button class="primary" type="submit">保存计划</button></form><section class="card"><h2>本次练习</h2><p>深蹲入门 · 一组 8 次参考目标</p><p class="muted">先熟悉动作。组数由你决定，任何时候都可以暂停。</p>${nav('detail','查看动作与准备',true)}</section></div>`;
 else if(current==='train')app.innerHTML=heading('动作库','从四个居家基础动作中选择；均可手动跟练，摄像头提供对应动作的基础识别。')+`<section class="card list">${['徒手深蹲','跪姿俯卧撑','交替弓步','平板支撑'].map(x=>`<button data-nav="movement">${x} · 查看动作</button>`).join('')}</section>`;
 else if(current==='detail')app.innerHTML=nav('train','返回训练')+heading('先看懂，再开始。','深蹲入门 · 无器械 · 可随时暂停')+`<div class="grid"><section class="card hero"><div><h2>站稳 → 下蹲 → 站起</h2><p class="muted">按自己舒适的活动范围完成。</p></div>${figure}</section><section class="card"><div class="list"><div class="item"><b class="num">01</b><span>站稳准备<small>双脚保持舒适间距，给身体留出空间。</small></span></div><div class="item"><b class="num">02</b><span>平稳下蹲<small>自然呼吸，控制动作速度。</small></span></div><div class="item"><b class="num">03</b><span>回到站立<small>完成一次后再开始下一次。</small></span></div></div><p class="muted small" style="margin-top:16px">如有不适请暂停。原型的角度提示只用于验证，不能判断所有动作问题。</p>${nav('prepare','进入训练准备',true)}</section></div>`;
 else if(current==='prepare')app.innerHTML=nav('detail','返回动作说明')+heading('选择训练方式','摄像头默认关闭；可开启基础动作识别，也可以手动跟练。')+`<section class="card"><p class="muted">开启前请按动作提示摆放机位，并确认身体需要的关节完整入镜。摄像头画面仅在当前设备处理。</p><label for="cameraFacing">使用镜头</label><select id="cameraFacing"><option value="user">前置镜头</option><option value="environment">后置镜头</option></select><div class="actions"><button class="primary" data-start="camera">开启摄像头动作识别</button><button data-start="manual">手动跟练</button></div><label><input id="voiceOption" type="checkbox" ${voice?'checked':''}> 开启语音提示</label><button id="voiceTest">试听语音</button><details><summary>摄像头无法启动</summary><p>检查浏览器摄像头权限、HTTPS 和是否有其他程序占用设备；也可选择手动跟练。</p></details></section>`;
 else if(current==='mine')app.innerHTML=heading('我的','记录属于你，按自己的节奏继续。')+`<div class="grid"><section class="card"><h2>本地访客</h2><p class="muted">无需注册。训练记录保存在当前浏览器。</p><div class="stat-row"><div class="stat"><b>${own().length}</b><span>训练次数</span></div><div class="stat"><b>${totalMinutes()}</b><span>实际分钟</span></div><div class="stat"><b>${plan.weekly}</b><span>每周目标</span></div></div></section><section class="card list">${nav('history','我的训练记录')}${nav('plan','调整计划')}<button id="export">导出训练记录</button></section></div>`;
 else if(current==='history')app.innerHTML=nav('mine','返回我的')+heading('训练记录','查看本设备保存的居家训练记录。')+`<section class="card list">${own().length?own().slice().reverse().map(r=>`<button class="item" data-record="${escapeHTML(r.id)}"><span>${escapeHTML(r.exercise||'居家训练')} · ${r.mode==='manual'?'手动跟练':'摄像头辅助'}<small>${escapeHTML(new Date(r.createdAt).toLocaleString('zh-CN'))} · ${fmt(r.elapsedMs)}</small></span><span>${r.mode==='manual'?r.manual+' 次':r.exerciseKey==='plank'?Math.floor((r.holdMs||0)/1000)+' 秒':'查看详情'}</span></button>`).join(''):`<div class="empty"><h2>还没有记录</h2><p class="muted">完成并保存一次训练后，会出现在这里。</p>${nav('train','选择动作',true)}</div>`}</section>`;
 else if(current==='record'){const r=records.find(r=>r.id===savedId);app.innerHTML=nav('history','返回记录列表')+(r?resultMarkup(r,true):'<p>这条记录已不存在。</p>');}
 else if(current==='result')app.innerHTML=resultMarkup(session,false);
 else {current='home';render();return;}
 if(current==='result'&&session?.coach){
  const c=session.coach,more=nextCoachIndex()>=0;
  app.querySelector('.card')?.insertAdjacentHTML('afterbegin',`<section class="coach-result"><b>${escapeHTML(c.move.name)} · 已完成 ${c.setsDone} / ${c.move.sets} 组</b><small>各组实际完成：${c.setResults.length?c.setResults.map(n=>`${n} ${c.move.unit}`).join('、'):'尚无完成组'}</small><small>${more?'保存后将进入下一个动作。':'这是本套训练的最后一个动作。'}</small></section>`);
  if(more){const title=[...app.querySelectorAll('h2')].find(x=>x.textContent.includes('今天感觉如何'));if(title)title.textContent='继续完成当天训练';app.querySelector('.choice')?.remove();app.querySelector('#saveAndApply')?.remove();const save=app.querySelector('#save');if(save)save.textContent='保存并进入下一动作';}
 }
 if(current==='record'&&session?.coach&&coachRun&&nextCoachIndex()<0){
  const routine=coachRun.routine;
  const completed=routine.moves.filter((_,index)=>HomeformCoach.moveCompleted(records,routine,index));
  app.querySelector('.card')?.insertAdjacentHTML('afterbegin',`<section class="coach-result"><b>当天训练 ${completed.length} / ${routine.moves.length} 个动作完成</b><small>${completed.length===routine.moves.length?`整套训练已完成。${escapeHTML(routine.cooldown)}`:'已保存实际完成情况；未完成动作可在计划页继续查看。'}</small></section>`);
 }
 app.focus({preventScroll:true});
}
function resultMarkup(r,stored){
 if(!r)return '<p>暂无训练结果。</p>';
 const fast=r.fast??r.events?.filter(e=>e.kind==='fast').length??0;
 const key=r.exerciseKey||'squat', isPlank=key==='plank', metric= r.mode==='manual'?(isPlank?Math.floor(((r.holdMs||0)+Math.max(0,(r.elapsedMs||0)-(r.coach?.manualStartMs||0)))/1000):((r.manual||0)+(r.valid||0)+(key==='squat'?(r.shallow||0):0))):isPlank?Math.floor((r.holdMs||0)/1000):key==='squat'?(r.reps??((r.valid||0)+(r.shallow||0))):(r.valid??r.reps??0);
 const metricLabel=r.mode==='manual'?(isPlank?'手动支撑计时（秒）':'手动计次'):isPlank?'姿势稳定保持（秒）':key==='squat'?'完成动作次数':'识别完成次数';
 const verdict=e=>e.kind==='fast'?'动作过快提示':e.kind==='rep'?'完成一次':e.kind==='valid'?'达到深蹲参考幅度':'下蹲幅度不足';
 const detailHeader=key==='squat'?'膝关节角度':key==='pushup'?'肘关节角度':key==='lunge'?'膝关节角度':'身体排列角度';
 return heading(stored?'训练记录详情':'本次练习已结束',stored?'仅保存在这台设备的当前浏览器。':'本组已结束，摄像头已关闭。')+`<section class="card"><span class="badge">${r.mode==='manual'?'手动跟练':'摄像头辅助'} · ${escapeHTML(r.exercise||'徒手深蹲')}</span><div class="stat-row"><div class="stat"><b>${metric}</b><span>${metricLabel}</span></div><div class="stat"><b>${isPlank&&r.mode!=='manual'?'已计时':r.mode==='manual'?'—':fast}</b><span>${isPlank&&r.mode!=='manual'?'姿势识别状态':r.mode==='manual'?'动作提示':'过快提示'}</span></div><div class="stat"><b>${fmt(r.elapsedMs)}</b><span>本组时长</span></div></div>${fast&&!isPlank?`<p class="notice">检测到 ${fast} 次动作速度偏快，已提醒放慢。识别计次仅供原型参考。</p>`:''}${isPlank&&r.mode!=='manual'?`<p class="notice">保持时长依据画面关键点估算，画面遮挡或角度偏斜会影响计时。</p>`:''}${r.events?.length?`<details><summary>查看逐次识别记录</summary><div class="scroll"><table class="table"><tr><th>次数</th><th>时间</th><th>${detailHeader}</th><th>提示</th></tr>${r.events.map((e,i)=>`<tr><td>${i+1}</td><td>${(e.atMs/1000).toFixed(1)} 秒</td><td>${Number.isFinite(e.angle)?Math.round(e.angle)+'°':Number.isFinite(e.minAngle)?Math.round(e.minAngle)+'°':'—'}${e.side?' · '+e.side+'侧':''}</td><td>${verdict(e)}</td></tr>`).join('')}</table></div></details>`:''}${stored?`<p>本次感受：${escapeHTML(r.feeling||'未填写')}</p>${r.planFeedback?`<section class="recommendation-card"><b>计划建议：${escapeHTML(r.planFeedback.summary)}</b><small>${r.planFeedback.applied?(r.planFeedback.changed?'已按你的选择更新计划。':'已确认保持当前计划。'):'已保存反馈，原计划保持不变。'}</small></section>`:''}<div class="actions">${nav('home','返回首页',true)}${nav('prepare','再练一组')}</div>`:`<h2 style="margin-top:22px">今天感觉如何？（可选）</h2><div class="choice">${['轻松','刚刚好','有点累'].map(f=>`<button data-feeling="${f}" aria-pressed="${r.feeling===f}">${f}</button>`).join('')}</div><section id="feedbackRecommendation" class="recommendation-card" aria-live="polite" hidden></section><p id="saveError" class="error-line" role="alert"></p><div class="actions" style="margin-top:22px"><button id="save" class="primary">保存训练记录</button><button id="saveAndApply" hidden>保存并应用建议</button><button data-nav="home">暂不保存，返回首页</button></div>`}</section>`;
}
function speech(text,options=false){
 const cfg=typeof options==='boolean'?{force:options}:options||{};
 if(!voice&&!cfg.force)return;const el=$('#speechStatus');
 const now=performance.now(),key=cfg.key||'coach',cooldown=cfg.cooldown??3500;
 if(!cfg.important&&now-(speechCooldowns.get(key)||-Infinity)<cooldown)return;
 if(!cfg.important)speechCooldowns.set(key,now);
 if(nativeVoice){nativeVoice.postMessage(JSON.stringify({action:'speak',text:String(text).slice(0,240)}));return;}
 const synth=window.speechSynthesis;if(!synth||typeof SpeechSynthesisUtterance==='undefined'){if(el)el.textContent='当前浏览器不支持语音，文字提示仍可使用。';return;}
 const u=new SpeechSynthesisUtterance(text);u.lang='zh-CN';u.rate=1;const zhVoice=synth.getVoices?.().find(v=>/^zh(-|_)/i.test(v.lang));if(zhVoice)u.voice=zhVoice;u.onstart=()=>{const s=$('#speechStatus');if(s)s.textContent='语音正在播报';};u.onend=()=>{const s=$('#speechStatus');if(s)s.textContent='播报结束';};u.onerror=e=>{const s=$('#speechStatus');if(s&&!['canceled','interrupted'].includes(e.error))s.textContent='语音未播放，请使用文字提示或点击试听重试。';};synth.speak(u);
}
function feedback(text,kind='',speak=false,speechOptions={}){const f=$('#feedback');if(f){f.textContent=text;f.className='feedback '+kind;}if(speak&&text!==lastMessage)speech(text,speechOptions);lastMessage=text;}
function feedbackPlanSuggestion(feeling,currentPlan=plan){
 const next={...currentPlan,minutes:Math.max(5,Math.min(20,Number(currentPlan.minutes)||10)),weekly:Math.max(2,Math.min(5,Number(currentPlan.weekly)||3)),volumeAdjustment:Math.max(-1,Math.min(1,Number(currentPlan.volumeAdjustment)||0))};
 if(feeling==='轻松'){
  if(session?.coach&&(session.coach.setsDone<session.coach.move.sets||coachRun?.routine.moves.some((_,index)=>index!==coachRun.index&&!HomeformCoach.moveCompleted(records,coachRun.routine,index))))return{title:'先保持当前训练量',body:'当天还有动作或组数尚未完成，先按当前安排再练一次。',next,changed:false};
  if(next.minutes<=5)return{title:'保持 5 分钟安排',body:'短时训练每个动作安排一组。时间更多时，可以在计划里调整单次时长。',next,changed:false};
  if(next.volumeAdjustment<1){next.volumeAdjustment++;return{title:'下次每个动作增加 1 组',body:'你完成了建议组数并感觉轻松。建议下一次小幅增加一组；确认后才会应用。',next,changed:true};}
  return{title:'保持当前安排',body:'训练量已到当前方案的较高档，先保持节奏。',next,changed:false};
 }
 if(feeling==='有点累'){
  if(next.volumeAdjustment>-1){next.volumeAdjustment--;return{title:'下次每个动作减少 1 组',body:'本次感觉有些累，建议先降低每个动作的组数，并保留原来的每周安排。',next,changed:true};}
  return{title:'保持轻量安排',body:'当前组数已处于较低档。下次可以选择首页的“只有 5 分钟”，或安排恢复。',next,changed:false};
 }
 return{title:'保持当前安排',body:'本次感觉刚刚好，下一次继续按当前动作、组数与时间训练。',next,changed:false};
}
function updateFeelingSuggestion(){
 const box=$('#feedbackRecommendation'),apply=$('#saveAndApply'),save=$('#save');if(!box||!session)return;
 if(!session.feeling){box.hidden=true;if(save)save.textContent='保存训练记录';if(apply)apply.hidden=true;return;}
 const advice=feedbackPlanSuggestion(session.feeling);box.hidden=false;box.innerHTML=`<b>下次计划建议：${escapeHTML(advice.title)}</b><p>${escapeHTML(advice.body)}</p><small>根据你选择的训练感受生成，不是摄像头自动判断；确认后才会修改计划。</small>`;
 if(save)save.textContent='仅保存记录';if(apply){apply.hidden=false;apply.textContent=advice.changed?'保存并应用建议':'保存并保持当前计划';}
}
function loadModel(){
 if(model)return Promise.resolve(model);if(modelLoading)return modelLoading;
 modelLoading=new Promise((resolve,reject)=>{
  const bases=[new URL('pose-runtime-0.5.1675469404/',location.href).href,'https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/','https://unpkg.com/@mediapipe/pose@0.5.1675469404/'];
  const setup=async index=>{const base=bases[index];let instance;try{instance=new Pose({locateFile:f=>new URL(f,base).href});loadingPose=instance;const complexity=(navigator.hardwareConcurrency||4)<=6?0:1;instance.setOptions({modelComplexity:complexity,smoothLandmarks:true,minDetectionConfidence:.5,minTrackingConfidence:.5});instance.onResults(onPose);if(typeof instance.initialize==='function')await withTimeout(instance.initialize(),30000,'姿态模型初始化超时。');model=instance;loadingPose=null;resolve(instance);}catch(e){try{const closing=instance?.close?.();closing?.catch?.(()=>{});}catch{}if(loadingPose===instance)loadingPose=null;if(index+1<bases.length){setup(index+1);return;}reject(new Error('姿态模型初始化失败。请检查模型资源网络，或用 Safari 重新打开。 '+(e?.message||'')));}};
  if(window.Pose){setup(0);return;}
  const previous=document.querySelector('script[data-pose]');if(previous)previous.remove();
  const load=index=>{if(index>=bases.length){reject(new Error('识别模型资源无法连接。请检查网络后重试，或切换手动跟练。'));return;}const tag=document.createElement('script');tag.dataset.pose='true';tag.src=new URL('pose.js',bases[index]).href;let done=false;const timeout=setTimeout(()=>{if(done)return;done=true;tag.remove();load(index+1);},15000);tag.onload=()=>{if(done)return;done=true;clearTimeout(timeout);setup(index);};tag.onerror=()=>{if(done)return;done=true;clearTimeout(timeout);tag.remove();load(index+1);};document.head.appendChild(tag);};load(0);
 }).finally(()=>modelLoading=null);return modelLoading;
}
function scheduleModelWarmup(){
 if(warmupScheduled||modelWarmup||poseWarmed||!navigator.userAgent.includes('HOMEFORMAndroid/'))return;
 warmupScheduled=true;
 const run=()=>{
  warmupScheduled=false;
  if(document.hidden||session||current!=='home')return;
  modelWarmup=(async()=>{
   const instance=await loadModel();
   if(session)return;
   const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
   await withTimeout(instance.send({image:canvas}),60000,'模型预热超时');
   poseWarmed=true;
  })().catch(()=>{}).finally(()=>{modelWarmup=null;});
 };
 if(window.requestIdleCallback)window.requestIdleCallback(run,{timeout:5000});
 else setTimeout(run,1500);
}
function withTimeout(p,ms,message){let t;return Promise.race([p,new Promise((_,reject)=>t=setTimeout(()=>reject(new Error(message)),ms))]).finally(()=>clearTimeout(t));}
function coachMetric(){
 if(!session?.coach)return 0;
 if(session.exerciseKey==='plank')return Math.floor((session.mode==='manual'?session.holdMs+Math.max(0,session.elapsedMs-(session.coach.manualStartMs||0)):session.holdMs)/1000);
 return session.manual+session.valid+(session.exerciseKey==='squat'?session.shallow:0);
}
function manualTargetCopy(){
 if(session.exerciseKey==='plank')return '保持自然呼吸，按舒适时长支撑。';
 if(session.coach)return `本组建议目标 ${session.coach.move.display}，按自己的状态完成。`;
 return '按自己的节奏完成，随时可以暂停。';
}
function coachProgress(){
 const c=session?.coach,el=$('#coachProgress');if(!c||!el)return;
 const done=Math.max(0,coachMetric()-c.setStartMetric),target=c.move.target;
 el.textContent=`第 ${Math.min(c.setsDone+1,c.move.sets)} / ${c.move.sets} 组 · 本组 ${Math.min(done,target)} / ${target} ${c.move.unit}`;
 if(done>=target&&!c.announced){c.announced=true;feedback('已达到本组建议目标。感觉舒适时点击“完成本组”，也可以继续按自己的节奏练。','',true,{important:true});}
}
function completeCoachSet(){
 const c=session?.coach;if(!c||session.status!=='running')return;
 const completed=Math.max(0,coachMetric()-c.setStartMetric);
 if(completed<c.move.target&&!confirm(`本组完成 ${completed} / ${c.move.target} ${c.move.unit}。仍要结束这一组吗？`))return;
 c.setResults.push(completed);c.setsDone++;c.announced=false;
 if(c.setsDone>=c.move.sets){finish();return;}
 pause(false);c.setStartMetric=coachMetric();coachProgress();window.homeformShowRest?.(c.move.rest);
 speech(`第 ${c.setsDone} 组完成。休息 ${c.move.rest} 秒，下一组仍是${c.move.name}。`,{important:true});
}
function activeMarkup(){
 const key=session.exerciseKey||'squat', name=session.exercise||'徒手深蹲', plank=key==='plank';
 const metric=plank?'姿势稳定保持':'识别完成次数';
 const recognition=key==='squat'?'识别深蹲屈伸、计次并提供蹲幅参考提示。':key==='pushup'?'依据侧面手臂屈伸变化估算跪姿俯卧撑次数。':key==='lunge'?'依据左右膝部屈伸估算弓步次数，并提示左右轮换。':'依据侧面肩、髋、脚踝排列提供姿势参考并累计稳定保持时间。';
 const angleName=key==='pushup'?'肘关节角度':key==='plank'?'身体排列角度':'膝关节角度';
 const c=session.coach;
 const coachBlock=c?`<section class="card coach-active"><span class="eyebrow">正在跟练 · 动作 ${c.moveIndex+1} / ${c.totalMoves}</span><h2>${escapeHTML(c.move.name)}</h2><strong id="coachProgress">第 1 / ${c.move.sets} 组 · 本组 0 / ${c.move.target} ${c.move.unit}</strong><p id="coachCue">${escapeHTML(c.move.cue)}</p><small id="coachDose">建议 ${c.move.sets} 组 × ${escapeHTML(c.move.display)}，组间休息 ${c.move.rest} 秒。降低难度：${escapeHTML(c.move.alternative)}</small><div class="actions"><button id="coachEasier" ${c.easier?'disabled':''}>${c.easier?'已降低难度':'这个动作太难'}</button></div></section>`:'';
  return heading(name+' · 按自己的节奏来','全程可暂停或结束；动作识别结果为原型参考。')+coachBlock+`<div class="grid"><section class="card"><div class="row"><h2>${escapeHTML(name)} · ${session.mode==='manual'?'手动跟练':'动作识别'}</h2><span class="state" id="state">准备中</span></div><div class="video-stage ${session.mode==='camera'?'camera':''} ${session.mode==='camera'&&session.facing==='user'?'mirror':''}" id="videoStage"><video id="video" playsinline muted></video><canvas id="canvas"></canvas><div class="placeholder" id="placeholder"><img class="active-pose-guide" src="assets/character-${key}.png?v=3" alt=""><span>${session.mode==='camera'?'请保持全身和相关关节入镜':'练习示意'}</span></div></div><p class="muted small" id="sourceLabel">${session.mode==='manual'?'按自己的节奏完成；每次完成后手动记录。':'画面只在本机处理，不录制、不上传。'}</p>${session.mode==='camera'?'<p id="keepAwakeStatus" class="muted small" aria-live="polite">正在尝试保持屏幕常亮…</p>':''}</section><section class="card"><div class="row"><span id="metricLabel">${session.mode==='manual'?(plank?'手动保持计时':'手动记次'):metric}</span><span id="elapsed">00:00</span></div><div class="big" id="reps">${plank?'00:00':'0'}</div><p class="muted" id="shallow">${plank?(session.mode==='manual'?'保持自然呼吸，按舒适时长支撑。':'保持姿势稳定，计时会在关键点偏离时暂停。'):'过快提示：0 次'}</p><div id="feedback" class="feedback" role="status" aria-live="polite">正在准备本次练习…</div><p id="speechStatus" class="small muted" aria-live="polite"></p><div class="actions training-controls"><button id="manualPlus" class="primary" ${session.mode==='manual'&&!plank?'':'hidden'}>完成一次 +1</button>${c?'<button id="coachSet" class="primary">完成本组</button>':''}<button id="pause" disabled>暂停</button><button id="rest">组间休息</button><button id="end">结束本组</button></div><div class="actions" style="margin-top:12px"><button id="voiceToggle">语音提示：${voice?'开':'关'}</button><button id="voiceTest">试听语音</button></div><div id="recovery" class="list" hidden style="margin-top:16px"><button id="retry" class="primary">重新尝试</button><button id="switchManual">切换手动，保留已识别结果</button></div><details><summary>识别信息与适用范围</summary><p>${recognition}</p><p>${angleName}：<span id="angle">—</span> · 身体排列参考：<span id="torsoAngle">—</span> · 关键点：<span id="points">等待中</span></p><p>请按当前动作的机位提示入镜。光线、遮挡、衣物和设备性能会影响关键点识别；若提示不稳定，可切换手动跟练。系统不会判断全部动作错误，也不替代专业指导。</p></details></section></div>`;
}
async function start(mode,file){
 if(session&&['running','loading','paused'].includes(session.status))return;
 cleanup();counter.reset();side=null;lastMessage='';lossStart=0;speechCooldowns.clear();
 const exerciseKey=window.getHomeformExerciseKey?.()||'squat';
 const demo=!['manual','camera'].includes(mode);
 const routine=coachRun?.routine;
 const move=routine?.moves[coachRun.index];
 const coach=!demo&&move?.key===exerciseKey?{
  dayDate:routine.date,routineId:routine.id,routineTitle:routine.title,moveIndex:coachRun.index,
  totalMoves:routine.moves.length,move,setsDone:0,setResults:[],setStartMetric:0,announced:false
 }:null;
 session={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),createdAt:new Date().toISOString(),mode,facing:cameraFacing,demo,exercise:window.getHomeformExercise?.().name||'徒手深蹲',exerciseKey,coach,elapsedMs:0,holdMs:0,valid:0,shallow:0,fast:0,manual:0,reps:0,events:[],status:'loading',feeling:'',lastTick:0,readyAnnounced:false,nextHoldAnnouncement:15};
 movementRecognizer=exerciseKey==='squat'?null:new HomefitPose.MoveRecognizer(exerciseKey);
 pendingFile=file||null;current='active';history.replaceState(null,'','#active');app.innerHTML=activeMarkup();window.enhanceActiveUI?.(mode);scrollTo(0,0);
 speech(`准备开始${session.exercise}训练。请调整好姿势，按自己的节奏开始。`,{important:true});
 if(mode==='camera')await acquireScreenWakeLock();
 await beginSource();
}
async function switchToManual(){cleanup();if(session.coach)session.coach.manualStartMs=session.elapsedMs;session.mode='manual';session.mixed=true;movementRecognizer=null;app.innerHTML=activeMarkup();window.enhanceActiveUI?.('manual');await beginSource();}
async function beginSource(){
 const token=++epoch;inferenceBlocked=false;session.status='loading';$('#state').textContent='正在准备';$('#pause').disabled=true;$('#recovery').hidden=true;
 try{
  if(session.mode!=='manual'){
   const v=$('#video');
   v.muted=true;v.playsInline=true;v.autoplay=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');
   v.onerror=()=>fail(new Error('摄像头画面无法读取。请重新尝试，或切换手动跟练。'));
   if(session.mode==='camera'){
    if(!cameraEnvironment())throw new Error('摄像头需要 HTTPS 网页，或在本机使用 localhost 打开。请部署到安全网页后再试。');
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('此浏览器没有提供摄像头接口。请更新浏览器，或改用手动跟练。');
    feedback('请在浏览器弹窗中允许摄像头。');
    const cameraPromise=navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:session.facing},width:{ideal:640},height:{ideal:480}},audio:false}).then(async s=>{if(token!==epoch){s.getTracks().forEach(t=>t.stop());return s;}stream=s;v.srcObject=s;v.addEventListener('loadeddata',()=>{const stage=$('#videoStage');if(stage&&v.videoWidth&&v.videoHeight)stage.style.aspectRatio=`${v.videoWidth} / ${v.videoHeight}`;$('#placeholder').hidden=true;},{once:true});await withTimeout(v.play(),12000,'手机浏览器未能播放摄像头画面。请保持页面在前台后重试。');return s;});
    const cameraStream=await withTimeout(cameraPromise,30000,'等待摄像头授权超时。请检查浏览器权限后重试。');
    if(modelWarmup)await modelWarmup;
    if(token!==epoch){cameraStream.getTracks().forEach(t=>t.stop());return;}
    cameraStream.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{if(token===epoch&&['loading','running','paused'].includes(session?.status))fail(new DOMException('摄像头连接已中断。请重新尝试，或切换手动跟练。','AbortError'));},{once:true}));
    feedback(poseWarmed?'摄像头已连接，正在准备画面。':'正在准备识别模型，请保持页面在前台。');
    try{model=await withTimeout(loadModel(),95000,'姿态模型初始化超时。');}catch(modelError){if(token!==epoch)return;const pending=loadingPose;loadingPose=null;modelLoading=null;model=null;try{const closing=pending?.close?.();closing?.catch?.(()=>{});}catch{}inferenceBlocked=true;session.status='running';session.lastTick=performance.now();$('#state').textContent='模型未就绪';$('#pause').disabled=false;$('#pause').textContent='暂停';$('#recovery').hidden=false;feedback('摄像头已开启，但姿态模型没有完成初始化。画面会保持开启，目前无法识别动作；可重试或切换手动跟练。','error');speech('摄像头已开启，但动作识别暂时没有准备好，目前不能计次。请稍后重试，或切换手动跟练。',{important:true});timer=setInterval(updateClock,250);return;}
    if(token!==epoch){cameraStream.getTracks().forEach(t=>t.stop());return;}
   }else{feedback('正在加载识别模型…');await withTimeout(loadModel(),25000,'识别模型加载超时。请检查网络后重试，或切换手动跟练。');if(token!==epoch)return;}
   if(session.mode!=='camera')await withTimeout(v.play(),12000,'无法播放画面，请检查摄像头或视频文件。');
   await withTimeout(new Promise((resolve,reject)=>{if(v.videoWidth&&v.readyState>=2)return resolve();v.addEventListener('loadeddata',resolve,{once:true});v.addEventListener('error',()=>reject(new Error('已连接摄像头，但未收到可显示的画面。请重试或切换手动跟练。')),{once:true});}),10000,'已允许摄像头，但浏览器没有收到画面。请关闭其他占用摄像头的程序后重试。');if(token!==epoch)return;
   const stage=$('#videoStage');if(stage&&v.videoWidth&&v.videoHeight)stage.style.aspectRatio=`${v.videoWidth} / ${v.videoHeight}`;
   $('#placeholder').hidden=true;
   if(session.demo){v.pause();feedback('正在准备模型，准备完成后从视频开头播放…');await withTimeout(model.send({image:v}),30000,'模型初始化超时，请检查网络后重试。');if(token!==epoch)return;v.currentTime=0;await v.play();}
   v.onended=async()=>{if(inferencePromise)await inferencePromise.catch(()=>{});if(token===epoch&&session?.status==='running')finish();};
  }else{$('#shallow').textContent=manualTargetCopy();$('#placeholder').hidden=false;}
  session.status='running';session.lastTick=performance.now();$('#state').textContent='训练中';$('#pause').disabled=false;$('#pause').textContent='暂停';feedback(session.mode==='manual'?(session.exerciseKey==='plank'?'计时已开始，请保持自然呼吸。':'完成一次后点击“完成一次 +1”。'):poseWarmed?`请调整机位，确保${session.exercise}所需关节完整入镜。`:'摄像头已连接，正在准备识别画面，请保持页面在前台。');counter.rearm();movementRecognizer?.rearm();lastFrame=-1;
  timer=setInterval(updateClock,250);if(session.mode!=='manual')loop(token);
 }catch(e){if(token===epoch)fail(e);}
}
function updateClock(){if(session?.status==='running'){const now=performance.now();session.elapsedMs+=now-session.lastTick;session.lastTick=now;const el=$('#elapsed');if(el)el.textContent=fmt(session.elapsedMs);if(session.exerciseKey==='plank'&&session.mode==='manual'){const value=session.holdMs+Math.max(0,session.elapsedMs-(session.coach?.manualStartMs||0));const reps=$('#reps');if(reps)reps.textContent=fmt(value);coachProgress();}}}
function cleanup(){epoch++;poseGeneration++;cancelAnimationFrame(raf);clearInterval(timer);releaseScreenWakeLock();if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;const v=$('#video');if(v){v.onended=null;v.onerror=null;v.pause();v.srcObject=null;v.removeAttribute('src');v.load();}if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;stopSpeech();}
function fail(e){
 updateClock();cleanup();if(!session)return;session.status='error';const text=String(e?.message||'');let msg;
 if(e?.name==='NotAllowedError')msg='摄像头权限未开启。请在浏览器的网站设置中允许摄像头，再点“重新尝试”；也可以切换手动跟练。';
 else if(e?.name==='NotFoundError')msg='没有检测到可用摄像头。请检查设备或改用手动跟练。';
 else if(e?.name==='NotReadableError')msg='摄像头正在被其他程序占用。关闭相机或会议软件后重试。';
 else if(e?.name==='SecurityError'||/cross-origin|cross origin/i.test(text))msg='浏览器拦截了摄像头画面。请从 HTTPS 网页打开并检查网站的摄像头权限，或切换手动跟练。';
 else if(e?.name==='OverconstrainedError')msg='所选镜头暂不可用。换一个镜头方向后重试。';
 else if(e?.name==='AbortError')msg='手机浏览器中断了摄像头画面。请保持页面在前台后重新尝试；如果在 QQ / 微信内打开，请改用 Safari 或 Chrome。';
 else msg=text||'识别暂时不可用，请重试或切换手动跟练。';
 feedback(msg,'error');speech(msg,{important:true});$('#state').textContent='暂时不可用';$('#recovery').hidden=false;$('#pause').disabled=true;
}
async function loop(token){
 if(token!==epoch||session?.status!=='running'||inferenceBlocked)return;const v=$('#video');if(!v)return;
 if(!v.paused&&v.readyState>=2&&!processing&&v.currentTime!==lastFrame){lastFrame=v.currentTime;inferenceTime=session.mode==='camera'?performance.now():v.currentTime*1000;inferenceGeneration=poseGeneration;processing=true;const firstPose=!poseWarmed;try{inferencePromise=withTimeout(model.send({image:v}),firstPose?60000:18000,firstPose?'首次识别准备超时':'识别响应超时');await inferencePromise;poseWarmed=true;}catch(e){if(token===epoch){inferenceBlocked=true;poseGeneration++;inferenceGeneration=-1;const stalledModel=model;model=null;modelLoading=null;poseWarmed=false;try{const closing=stalledModel?.close?.();closing?.catch?.(()=>{});}catch{}$('#state').textContent='识别已暂停';$('#recovery').hidden=false;const first=String(e?.message||'').includes('首次识别准备超时'),message=`${first?'首次模型初始化超时':'识别响应超时'}。摄像头画面会继续显示，但识别暂停、不会计次。可重新尝试或切换手动跟练。`;feedback(message,'error');speech(message,{important:true});}}finally{processing=false;inferencePromise=null;}}
 if(token===epoch&&session?.status==='running'&&!inferenceBlocked)raf=requestAnimationFrame(()=>loop(token));
}
function updateOtherMoveUI(out){
 if(!session||!movementRecognizer)return;
 const key=session.exerciseKey,isPlank=key==='plank';
 session.valid=movementRecognizer.reps;session.reps=movementRecognizer.reps;session.fast=movementRecognizer.fast;session.holdMs=movementRecognizer.holdMs;session.events=movementRecognizer.events.slice();
 coachProgress();
 const reps=$('#reps'),label=$('#metricLabel'),shallow=$('#shallow'),angle=$('#angle'),torso=$('#torsoAngle'),points=$('#points');
 if(label)label.textContent=isPlank?'姿势稳定保持':'识别完成次数';
 if(reps)reps.textContent=isPlank?fmt(session.holdMs):String(session.valid);
 if(angle)angle.textContent=Number.isFinite(out.angle)?Math.round(out.angle)+'°':'—';
 if(torso)torso.textContent=Number.isFinite(out.tilt)?Math.round(out.tilt)+'°':Number.isFinite(out.bodyAngle)?Math.round(out.bodyAngle)+'°':'—';
 if(points)points.textContent='人体关键点已跟踪';
 if(shallow)shallow.textContent=isPlank?`身体排列 ${Number.isFinite(out.angle)?Math.round(out.angle)+'°':'—'} · 身体水平偏角 ${Number.isFinite(out.tilt)?Math.round(out.tilt)+'°':'—'}`:`动作过快提示：${session.fast} 次 · 当前角度：${Number.isFinite(out.angle)?Math.round(out.angle)+'°':'—'}`;
 let warning=['tooFast','shallow','adjusted','adjust','lost'].includes(out.state);
 let message=out.message||'',speak=false,speechOptions={};
 if(out.state==='completed'&&!isPlank){
  speak=true;speechOptions={important:true};
  if(key==='lunge')message=`完成第 ${out.reps} 次交替弓步。${String(out.message||'').includes('下一次可以换另一侧')?'下一次换另一侧。':'左右交替，保持平衡。'}`;
  else message=`完成第 ${out.reps} 次跪姿俯卧撑。${Number.isFinite(out.bodyAngle)&&out.bodyAngle<140?'注意保持身体稳定。':'保持自然呼吸。'}`;
 }else if(['tooFast','shallow','adjusted','adjust','lost','holdStart'].includes(out.state)){
  speak=true;speechOptions={key:`${key}-${out.state}`,cooldown:4500};
 }else if(key==='pushup'&&out.state==='descending'&&Number.isFinite(out.bodyAngle)&&out.bodyAngle<140){
  message='身体排列有些弯曲，试着保持肩、髋和膝自然稳定，再慢慢下放。';warning=true;speak=true;speechOptions={key:'pushup-body-alignment',cooldown:5000};
 }else if(key==='pushup'&&out.state==='descending'&&Number.isFinite(out.angle)&&out.angle<105&&(!Number.isFinite(out.bodyAngle)||out.bodyAngle>=140)){
  message='可以平稳推起。';speak=true;speechOptions={key:'pushup-push-up',cooldown:6000};
 }
 if(out.message||message)feedback(message,warning?'warning':'',speak,speechOptions);
 if(isPlank&&out.state==='holding'){
  const seconds=Math.floor(session.holdMs/1000);
  if(seconds>=session.nextHoldAnnouncement){speech(`已累计稳定保持 ${seconds} 秒，继续自然呼吸。`,{important:true});session.nextHoldAnnouncement=(Math.floor(seconds/15)+1)*15;}
 }
}
function onPose(result){
 if(session?.status!=='running'||current!=='active'||inferenceGeneration!==poseGeneration)return;
 const v=$('#video'),c=$('#canvas');if(!v||!c)return;const w=v.videoWidth,h=v.videoHeight;if(!w||!h)return;
 const stage=$('#videoStage');if(stage&&stage.style.aspectRatio!==`${w} / ${h}`)stage.style.aspectRatio=`${w} / ${h}`;
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;}const ctx=c.getContext('2d');ctx.clearRect(0,0,w,h);const p=result.poseLandmarks;
 const time=inferenceTime;
 if(!p){counter.update(NaN,time,false);movementRecognizer?.lost();side=null;$('#points').textContent='未检测到';$('#angle').textContent='—';$('#torsoAngle').textContent='—';lossStart||=performance.now();if(performance.now()-lossStart>800)feedback('没有检测到人体。请退后一点，让当前动作需要的关节完整入镜。','warning',true);return;}
 lossStart=0;if(!session.readyAnnounced){session.readyAnnounced=true;speech(`动作识别已准备好，可以开始${session.exercise}。`,{important:true});}$('#points').textContent=p.length+' 个';ctx.strokeStyle='#76dfc6';ctx.fillStyle='#f3f8ff';ctx.lineWidth=Math.max(2,w*.003);
 for(const [a,b] of [[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[24,26],[26,28]]){if(p[a].visibility>.5&&p[b].visibility>.5){ctx.beginPath();ctx.moveTo(p[a].x*w,p[a].y*h);ctx.lineTo(p[b].x*w,p[b].y*h);ctx.stroke();}}
 for(const point of p)if(point.visibility>.5){ctx.beginPath();ctx.arc(point.x*w,point.y*h,Math.max(2,w*.004),0,Math.PI*2);ctx.fill();}
 if(session.exerciseKey!=='squat'&&movementRecognizer){const resultMove=movementRecognizer.update(p,w,h,time);updateOtherMoveUI(resultMove);return;}
 const scores=[[11,23,25,27],[12,24,26,28]].map(indices=>Math.min(...indices.map(i=>p[i].visibility??0)));
 if(side===null)side=scores[0]>=scores[1]?0:1;
 const indices=side===0?[23,25,27]:[24,26,28];const visible=scores[side]>=.5&&indices.every(i=>p[i].x>=0&&p[i].x<=1&&p[i].y>=0&&p[i].y<=1);
 const world=result.poseWorldLandmarks;const worldPoints=world&&indices.every(i=>['x','y','z'].every(k=>Number.isFinite(world[i]?.[k])));const a=worldPoints?HomefitPose.kneeAngle3D(...indices.map(i=>world[i])):HomefitPose.kneeAngle(...indices.map(i=>p[i]),w,h);$('#angle').textContent=visible&&Number.isFinite(a)?Math.round(a)+'°':'—';
 const shoulder={x:(p[11].x+p[12].x)/2,y:(p[11].y+p[12].y)/2},hip={x:(p[23].x+p[24].x)/2,y:(p[23].y+p[24].y)/2};const torsoVisible=[11,12,23,24].every(i=>(p[i].visibility??0)>=.5);const torsoLean=torsoVisible?Math.atan2(Math.abs((shoulder.x-hip.x)*w),Math.abs((hip.y-shoulder.y)*h))*180/Math.PI:NaN;$('#torsoAngle').textContent=Number.isFinite(torsoLean)?Math.round(torsoLean)+'°':'—';
 const event=counter.update(a,time,visible),completedReps=counter.valid+counter.shallow;
 if(event.state==='lost'){side=null;feedback('关节不完整，请后退一点，让髋、膝和脚踝完整入镜。','warning',true,{key:'squat-points',cooldown:5000});}
 else if(event.state==='calibrating')feedback('请先稳定站直，确认全身入镜后再开始。');
 else if(event.state==='completed'){if(event.event.kind==='valid')feedback(`完成第 ${completedReps} 次深蹲，幅度达到参考范围。`,'',true,{important:true});else feedback(`完成第 ${completedReps} 次深蹲，但幅度偏小；在舒适范围内继续。`,'warning',true,{important:true});session.holdUntil=performance.now()+2200;}
 else if(event.state==='tooFast'){feedback('动作速度较快，请放慢下蹲和站起；这次未计入次数。','warning',true,{key:'squat-speed',cooldown:2500});session.holdUntil=performance.now()+2200;}
 else if(counter.phase==='down'&&Number.isFinite(torsoLean)&&torsoLean>55){feedback('躯干前倾较明显，试着放慢并在舒适范围内调整。','warning',true,{key:'squat-trunk',cooldown:5000});}
 else if(performance.now()>(session.holdUntil||0)){if(event.state==='depthReached')feedback('已达到本次幅度阈值，请平稳站起。','',true,{key:'squat-depth',cooldown:7000});else if(event.state==='descending')feedback('正在下蹲，请平稳完成动作。');else feedback('站立姿势已识别，可以开始下一次。');}
 session.valid=counter.valid;session.shallow=counter.shallow;session.reps=completedReps;session.fast=counter.fast;session.events=counter.events.slice();$('#reps').textContent=completedReps;$('#shallow').textContent='幅度不足：'+session.shallow+' 次 · 动作过快：'+session.fast+' 次';coachProgress();
}
function pause(announce=true){if(session?.status!=='running')return;updateClock();poseGeneration++;session.status='paused';cancelAnimationFrame(raf);clearInterval(timer);$('#video')?.pause();stopSpeech();$('#state').textContent='已暂停';$('#pause').textContent='继续';feedback('训练已暂停，次数与时长已保留。', '', announce,{important:true});}
async function resume(){if(session?.status!=='paused')return;try{if(session.mode==='camera'){const track=stream?.getVideoTracks?.()[0];if(!track||track.readyState!=='live')throw new DOMException('摄像头连接已中断。请点“重新尝试”恢复画面，或切换手动跟练。','AbortError');await acquireScreenWakeLock();}if(session.mode!=='manual')await $('#video').play();session.status='running';session.lastTick=performance.now();counter.rearm();movementRecognizer?.rearm();lastFrame=-1;$('#state').textContent='训练中';$('#pause').textContent='暂停';feedback('训练继续，请调整好姿势后开始。','',true,{important:true});timer=setInterval(updateClock,250);if(session.mode!=='manual')loop(epoch);}catch(e){fail(e);}}
function askEnd(){if(!session)return;if(['loading','error'].includes(session.status)){cleanup();session.status='ended';current='result';history.replaceState(null,'','#result');render();return;}pause();$('#confirm').showModal();}
function finish(){if(!session)return;updateClock();const key=session.exerciseKey,name=session.exercise||'本次训练',elapsed=fmt(session.elapsedMs).replace(':','分')+'秒';let summary;if(key==='plank')summary=session.mode==='manual'?`本组训练结束，完成平板支撑练习，训练时长 ${elapsed}。`:`本组训练结束，平板支撑累计稳定保持 ${Math.floor(session.holdMs/1000)} 秒，训练时长 ${elapsed}。`;else{const reps=key==='squat'?session.valid+session.shallow+session.manual:session.valid+session.manual;summary=key==='squat'?`本组训练结束，完成 ${reps} 次深蹲，其中 ${session.valid} 次达到幅度参考，${session.shallow} 次幅度偏小。训练时长 ${elapsed}。`:`本组训练结束，完成 ${reps} 次${name}。训练时长 ${elapsed}。`;}cleanup();session.status='ended';current='result';history.replaceState(null,'','#result');render();scrollTo(0,0);speech(summary,{important:true});}
 window.homeformContinueRest=async()=>{document.querySelector('#restOverlay')?.remove();if(session?.status==='paused')await resume();};
 window.homeformFinishRest=()=>{document.querySelector('#restOverlay')?.remove();if(session?.status==='paused')finish();};
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,[data-nav]');if(!b)return;
 if(b.dataset.nav){go(b.dataset.nav);return;}
 if(b.dataset.start){await start(b.dataset.start);return;}
 if(b.dataset.record){savedId=b.dataset.record;go('record');return;}
  if(b.dataset.feeling){session.feeling=b.dataset.feeling;document.querySelectorAll('[data-feeling]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));updateFeelingSuggestion();return;}
 if(b.id==='manualPlus'&&session?.status==='running'){session.manual++;window.currentExerciseReps=(window.currentExerciseReps||0)+1;$('#reps').textContent=window.currentExerciseReps;const total=session.manual+(session.exerciseKey==='squat'?session.valid+session.shallow:session.valid);feedback(`完成第 ${total} 次${session.exercise}。`, '',true,{important:true});window.homeformManualRep?.();coachProgress();}
 if(b.id==='coachSet')completeCoachSet();
 if(b.id==='coachEasier'&&session?.coach){
  const c=session.coach;if(c.easier)return;c.easier=true;
  const reduced=Math.floor(c.move.target*.75);
  const target=c.move.key==='lunge'?Math.max(2,Math.floor(reduced/2))*2:Math.max(c.move.unit==='秒'?10:4,reduced);
  c.move={...c.move,target,sets:Math.max(c.setsDone+1,c.move.sets-1),cue:c.move.alternative};
  c.move.display=c.move.key==='lunge'?`左右各 ${target/2} 次`:`${target} ${c.move.unit}`;
  if(session.mode!=='manual')await switchToManual();else{const cue=$('#coachCue'),dose=$('#coachDose');if(cue)cue.textContent=c.move.cue;if(dose)dose.textContent=`调整为 ${c.move.sets} 组 × ${c.move.display}。按舒适节奏完成。`;b.textContent='已降低难度';b.disabled=true;}
  if($('#shallow'))$('#shallow').textContent=manualTargetCopy();
  coachProgress();feedback(`已降低难度：${c.move.cue} 本组目标 ${c.move.display}。`,'',true,{important:true});
 }
  if(b.id==='pause'){if(session.status==='running')pause();else await resume();}
  if(b.id==='rest'){if(session?.status==='running')pause(false);if(session?.status==='paused'){window.homeformShowRest?.(session.coach?.move.rest);speech('开始组间休息。请放松呼吸，准备好后再继续。',{important:true});}}
 if(b.id==='end')askEnd();
 if(b.id==='keep'){$('#confirm').close();await resume();}
 if(b.id==='finish'){$('#confirm').close();finish();}
 if(b.id==='retry'){cleanup();counter.reset();movementRecognizer?.reset();await beginSource();}
 if(b.id==='switchManual')await switchToManual();
 if(b.id==='voiceToggle'){voice=!voice;write('homeform.voice',voice);b.textContent='语音提示：'+(voice?'开':'关');if(!voice)stopSpeech();}
 if(b.id==='voiceTest')speech('语音提示测试。训练时请按自己的节奏完成动作。',{force:true,important:true});
  if((b.id==='save'||b.id==='saveAndApply')&&session?.status==='ended'){
   const apply=b.id==='saveAndApply',advice=session.feeling?feedbackPlanSuggestion(session.feeling,plan):null,previousPlan={...plan},nextPlan=apply&&advice?advice.next:previousPlan,profile=read('homeform.profile.v1',null),nextProfile=profile?{...profile,minutes:nextPlan.minutes,weekly:nextPlan.weekly}:null;
   const clean={...session};delete clean.lastTick;delete clean.holdUntil;clean.status='saved';
   if(session.feeling&&advice)clean.planFeedback={feeling:session.feeling,summary:advice.title,applied:apply,changed:!!(apply&&advice.changed),before:{minutes:previousPlan.minutes,weekly:previousPlan.weekly,volumeAdjustment:previousPlan.volumeAdjustment||0},after:{minutes:nextPlan.minutes,weekly:nextPlan.weekly,volumeAdjustment:nextPlan.volumeAdjustment||0}};
   if(apply&&advice?.changed){if(!write('homeform.plan.v2',nextPlan)){const err=$('#saveError');if(err)err.textContent='计划无法保存，请检查浏览器存储空间；训练记录尚未保存。';return;}if(nextProfile&&!write('homeform.profile.v1',nextProfile)){write('homeform.plan.v2',previousPlan);const err=$('#saveError');if(err)err.textContent='偏好无法同步保存，未应用计划建议。请改用“仅保存记录”。';return;}}
   const next=records.some(r=>r.id===clean.id)?records:[...records,clean];
   if(!write('homeform.records.v2',next)){if(apply&&advice?.changed){write('homeform.plan.v2',previousPlan);if(profile)write('homeform.profile.v1',profile);}const err=$('#saveError');if(err)err.textContent='浏览器无法保存，请允许本地存储后重试。当前结果仍然保留。';return;}
   records=next;if(apply&&advice?.changed){plan=nextPlan;window.homeformSyncPlanProfile?.(nextProfile||nextPlan);}savedId=session.id;session.status='saved';toast(apply&&advice?.changed?'记录已保存，下一次计划已更新':'记录已保存');const nextMove=session.coach?nextCoachIndex():-1;if(nextMove>=0){coachRun.index=nextMove;session=null;window.homeformSetExercise?.(coachRun.routine.moves[coachRun.index].key,'prepare');}else go('record');
 }
 if(b.id==='export'){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),records},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='HOMEFORM-本地训练记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
});
document.addEventListener('submit',e=>{if(e.target.id!=='planForm')return;e.preventDefault();const p={goal:$('#goal').value,minutes:Number($('#minutes').value),weekly:Number($('#weekly').value),equipment:$('#equipment')?.value||plan.equipment||'无需器械',volumeAdjustment:0},profile=read('homeform.profile.v1',null),nextProfile=profile?{...profile,goal:p.goal,minutes:p.minutes,weekly:p.weekly,equipment:p.equipment}:null;if(write('homeform.plan.v2',p)){if(nextProfile&&!write('homeform.profile.v1',nextProfile)){write('homeform.plan.v2',plan);toast('偏好无法保存，计划未更新。');return;}plan=p;if(nextProfile)window.homeformSyncPlanProfile?.(nextProfile);toast('计划已保存');go('plan');}else toast('无法保存计划，请检查浏览器本地存储权限。');});
document.addEventListener('change',e=>{if(e.target.id==='voiceOption'){voice=e.target.checked;write('homeform.voice',voice);}if(e.target.id==='cameraFacing'){cameraFacing=e.target.value==='environment'?'environment':'user';write('homeform.cameraFacing',cameraFacing);}});
$('#confirm').addEventListener('cancel',()=>{resume();});
window.addEventListener('hashchange',()=>{const route=location.hash.slice(1);if(session&&['running','paused','loading','error'].includes(session.status)){history.replaceState(null,'','#active');askEnd();}else go(['home','plan','setup','train','mine','history','settings','movement','prepare','detail','welcome','onboarding','progress','favorites','reminders','privacy','login'].includes(route)?route:'home');});
window.addEventListener('beforeunload',e=>{if(session&&['running','paused'].includes(session.status)){e.preventDefault();e.returnValue='';}});
window.addEventListener('pagehide',()=>{if(session?.status==='running')updateClock();cleanup();});
window.addEventListener('pageshow',()=>{if(session&&current==='active'&&session.mode==='camera'&&session.status==='running'&&!stream){session.status='error';app.innerHTML=activeMarkup();$('#state').textContent='摄像头已关闭';$('#pause').disabled=true;$('#recovery').hidden=false;feedback('离开此页面后，浏览器关闭了摄像头。请重新尝试，或切换手动跟练。','error');}});
window.addEventListener('visibilitychange',()=>{if(document.hidden&&session?.status==='running')pause(false);});
window.addEventListener('homeform:signed-in',e=>{records=read('homeform.records.v2',[]);if(!Array.isArray(records))records=[];plan=read('homeform.plan.v2',plan);voice=read('homeform.voice',true);current='home';history.replaceState(null,'','#home');render();if(e.detail?.offline)toast('账号已登录，云端同步暂不可用');});
window.addEventListener('homeform:password-recovery',()=>{current='login';render();});
window.addEventListener('homeform:signed-out',()=>{records=[];plan={minutes:10,goal:'开始活动',weekly:3};voice=true;current='login';history.replaceState(null,'','#login');render();});
window.addEventListener('homeform:cloud-updated',()=>{records=read('homeform.records.v2',[]);if(!Array.isArray(records))records=[];plan=read('homeform.plan.v2',plan);voice=read('homeform.voice',true);if(!session)render();});
window.addEventListener('homeform:cloud-status',e=>{const detail=e.detail||{},label=$('#accountAccessLabel');if(label)label.textContent=detail.user?'账号':'登录';});
window.addEventListener('homeform:sync-result',e=>toast(e.detail?.message||'同步状态已更新'));
const initialRoute=['home','plan','setup','train','mine','history','settings','movement','prepare','detail','welcome','onboarding','progress','favorites','reminders','privacy','login'].includes(location.hash.slice(1))?location.hash.slice(1):'home';
if(window.homeformCloud?.configured)window.homeformCloud.readyPromise.then(()=>{current=window.homeformCloud.user&&!window.homeformCloud.recovering?initialRoute:'login';if(current==='login'&&!window.homeformCloud.recovering)history.replaceState(null,'','#login');render();});
else{current=initialRoute;render();}

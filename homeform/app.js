'use strict';
const $ = s => document.querySelector(s), app = $('#app');
const escapeHTML = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read = (k,fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const write = (k,v) => { try { localStorage.setItem(k,JSON.stringify(v)); return true; } catch { return false; } };
let records = read('homeform.records.v2',[]); if(!Array.isArray(records)) records=[];
records=records.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.elapsedMs));
let plan=read('homeform.plan.v2',{minutes:10,goal:'开始活动',weekly:3});
if(!plan||![5,10,15,20].includes(Number(plan.minutes)))plan={minutes:10,goal:'开始活动',weekly:3};
let voice=read('homeform.voice',true), cameraFacing=read('homeform.cameraFacing','user'), current='home', session=null, model=null, modelLoading=null, stream=null, objectUrl=null;
let raf=0,timer=0,epoch=0,poseGeneration=0,inferenceGeneration=-1,lastFrame=-1,processing=false,inferenceTime=0,inferencePromise=null,lastSpeech=0,lastMessage='',lossStart=0,side=null,savedId=null,pendingFile=null,toastTimer;
const counter=new HomefitPose.SquatCounter();
const figure='<svg viewBox="0 0 160 180" aria-hidden="true"><circle cx="82" cy="31" r="15" fill="#76dfc6"/><g fill="none" stroke="#afbbbfa0" stroke-width="11" stroke-linecap="round"><path d="M78 55 L67 103 L39 123 L67 159 M67 103 L110 112 L124 159 M75 62 L105 78 L137 65"/></g><path d="M20 170 H146" stroke="#4c6370" stroke-width="2"/></svg>';
const heading=(title,sub)=>`<div class="eyebrow">HOME TRAINING</div><h1>${title}</h1><p class="muted">${sub}</p>`;
const nav=(to,label,primary=false)=>`<button data-nav="${to}" class="${primary?'primary':''}">${label}</button>`;
const fmt=ms=>`${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
const own=()=>records.filter(r=>!r.demo), totalMinutes=()=>Math.floor(own().reduce((s,r)=>s+r.elapsedMs,0)/60000);
const isLocalHost=()=>['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const cameraEnvironment=()=>window.isSecureContext||isLocalHost();
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',3500);}
function go(to){if(session&&['running','paused','loading','error'].includes(session.status)){askEnd();return;}current=to;history.replaceState(null,'','#'+to);render();scrollTo(0,0);}
function render(){
 if(window.renderExpanded?.({current,plan,records,own:own(),totalMinutes:totalMinutes(),nav,heading,figure,escapeHTML}))return;
 document.querySelectorAll('.bottom button').forEach(b=>{b.removeAttribute('aria-current');if(b.dataset.nav===(['detail','prepare','active'].includes(current)?'train':['history','record','result'].includes(current)?'mine':current))b.setAttribute('aria-current','page');});
 if(current==='home')app.innerHTML=heading('今天，动一动就好。','小空间也能开始。选择适合自己的时间，随时暂停。')+`<div class="grid"><div class="stack"><section class="card hero"><div><span class="badge">无器械 · 入门</span><h2>从一组深蹲开始</h2><p class="muted">先看动作，再选择手动跟练或摄像头辅助。</p>${nav('detail','查看今天的训练',true)}</div>${figure}</section><section class="card"><h2>本周计划</h2><p class="muted">${escapeHTML(plan.goal)} · 每次 ${plan.minutes} 分钟 · 每周 ${plan.weekly} 次</p><div class="actions">${nav('plan','调整我的计划')}${nav('history','查看训练记录')}</div></section></div><section class="card"><h2>自己的进步，自己看见</h2><div class="stat-row"><div class="stat"><b>${own().length}</b><span>已保存训练</span></div><div class="stat"><b>${totalMinutes()}</b><span>累计分钟</span></div><div class="stat"><b>${plan.weekly}</b><span>每周目标</span></div></div><p class="notice">首次试用可以先选择手动跟练。示例视频只用于验证识别，不计入你的训练统计。</p>${nav('train','选择练习')}</section></div>`;
 else if(current==='plan')app.innerHTML=heading('我的训练计划','由你决定目标和时长，计划可以随时调整。')+`<div class="grid"><form id="planForm" class="card"><label for="goal">这次想获得什么</label><select id="goal">${['开始活动','增强力量','建立习惯'].map(x=>`<option ${x===plan.goal?'selected':''}>${x}</option>`).join('')}</select><label for="minutes">每次预留时间</label><select id="minutes">${[5,10,15,20].map(x=>`<option value="${x}" ${x==plan.minutes?'selected':''}>${x} 分钟</option>`).join('')}</select><label for="weekly">每周训练次数</label><select id="weekly">${[2,3,4,5].map(x=>`<option ${x==plan.weekly?'selected':''}>${x}</option>`).join('')}</select><p class="muted small">预留时间只是目标，结束时按实际训练时长记录。</p><button class="primary" type="submit">保存计划</button></form><section class="card"><h2>本次练习</h2><p>深蹲入门 · 一组 8 次参考目标</p><p class="muted">先熟悉动作。组数由你决定，任何时候都可以暂停。</p>${nav('detail','查看动作与准备',true)}</section></div>`;
 else if(current==='train')app.innerHTML=heading('选择今天的练习','本轮试用开放深蹲训练，先完成一个可用的训练闭环。')+`<section class="card hero"><div><span class="badge">当前可试用</span><h2>深蹲入门</h2><p class="muted">动作说明 · 手动计次 · 摄像头辅助 · 结果记录</p>${nav('detail','查看动作',true)}</div>${figure}</section><p class="notice" style="margin-top:20px">跪姿俯卧撑、交替弓步和平板支撑的页面流程保留在 Figma 原型中；本地识别暂时只支持深蹲。</p>`;
 else if(current==='detail')app.innerHTML=nav('train','返回训练')+heading('先看懂，再开始。','深蹲入门 · 无器械 · 可随时暂停')+`<div class="grid"><section class="card hero"><div><h2>站稳 → 下蹲 → 站起</h2><p class="muted">按自己舒适的活动范围完成。</p></div>${figure}</section><section class="card"><div class="list"><div class="item"><b class="num">01</b><span>站稳准备<small>双脚保持舒适间距，给身体留出空间。</small></span></div><div class="item"><b class="num">02</b><span>平稳下蹲<small>自然呼吸，控制动作速度。</small></span></div><div class="item"><b class="num">03</b><span>回到站立<small>完成一次后再开始下一次。</small></span></div></div><p class="muted small" style="margin-top:16px">如有不适请暂停。原型的角度提示只用于验证，不能判断所有动作问题。</p>${nav('prepare','进入训练准备',true)}</section></div>`;
 else if(current==='prepare')app.innerHTML=nav('detail','返回动作说明')+heading('选择你的训练方式','先调整机位，再选择手动跟练或摄像头识别。')+`<div class="grid"><section class="card"><h2>摄像头准备</h2><p class="muted">建议设备横向放稳，你侧身站立，头顶、髋、膝和脚踝都在画面内。保持约 2–3 米距离，光线从正面或侧前方照来。</p><label for="cameraFacing">使用哪个镜头</label><select id="cameraFacing"><option value="user" ${cameraFacing==='user'?'selected':''}>前置镜头（方便看屏幕）</option><option value="environment" ${cameraFacing==='environment'?'selected':''}>后置镜头（画面通常更清晰）</option></select><p id="cameraEnvironment" class="notice" role="status" style="margin-top:14px">${cameraEnvironment()?'当前页面具备摄像头调用条件。首次开启时，请在浏览器弹窗中允许摄像头。':'摄像头识别需要 HTTPS 网页；普通局域网 HTTP 地址无法调用摄像头。'}</p><div class="actions" style="margin-top:16px"><button class="primary" data-start="camera">开启摄像头识别</button><button data-start="manual">不开摄像头，手动跟练</button></div><div class="notice" style="margin-top:20px">画面只在当前设备本地处理，不录制、不上传。训练记录保存在当前浏览器；换设备后不会自动同步。</div><label><input id="voiceOption" type="checkbox" ${voice?'checked':''}> 开启语音提示</label><button id="voiceTest">试听语音</button><p id="speechStatus" class="small muted" aria-live="polite"></p><details><summary>摄像头未启动？查看排查步骤</summary><ol><li>确认浏览器已允许此网页访问摄像头。</li><li>关闭正在占用摄像头的会议或相机软件，然后重试。</li><li>把浏览器切到前台，检查系统摄像头隐私权限。</li><li>若模型资源无法加载，请检查网络；也可以选择手动跟练。</li></ol></details></section><section class="card"><h2>验证识别效果</h2><p class="muted">样例视频用于查看关键点、计次与提示，不计入本人训练统计。</p><div class="list"><button data-start="sample1">视频 1 · 深蹲样例</button><button data-start="sample2">视频 2 · 连续动作样例</button><label class="button" for="fileInput">选择设备上的视频</label><input type="file" id="fileInput" accept="video/*" hidden></div><p class="small muted" style="margin-top:16px">当前只支持深蹲。角度阈值和姿态提示是原型参考，不代表专业动作评估。</p><p class="small muted">示例素材：<a href="https://www.pexels.com/video/woman-working-out-at-home-4487994/" target="_blank" rel="noopener">Olia Danilevich</a>、<a href="https://www.pexels.com/video/woman-working-out-at-home-7117541/" target="_blank" rel="noopener">Katrin Bolovtsova</a> / Pexels。</p></section></div>`;
 else if(current==='mine')app.innerHTML=heading('我的','记录属于你，按自己的节奏继续。')+`<div class="grid"><section class="card"><h2>本地访客</h2><p class="muted">课堂试用无需注册。换浏览器或清理浏览器数据后，记录不会自动同步。</p><div class="stat-row"><div class="stat"><b>${own().length}</b><span>本人训练</span></div><div class="stat"><b>${totalMinutes()}</b><span>实际分钟</span></div><div class="stat"><b>${records.filter(r=>r.demo).length}</b><span>视频验证</span></div></div></section><section class="card list">${nav('history','我的训练记录')}${nav('plan','调整计划')}<a class="button" href="trial-kit.html">查看试用任务与记录表</a><button id="export">导出本地记录</button></section></div>`;
 else if(current==='history')app.innerHTML=nav('mine','返回我的')+heading('训练记录','本人训练与视频验证分别标注，保存后可随时回看。')+`<section class="card list">${records.length?records.slice().reverse().map(r=>`<button class="item" data-record="${escapeHTML(r.id)}"><span>${r.demo?'视频验证':'本人训练'} · 深蹲<small>${escapeHTML(new Date(r.createdAt).toLocaleString('zh-CN'))} · ${fmt(r.elapsedMs)} · ${escapeHTML(r.feeling||'未填写感受')}</small></span><span>${r.mode==='manual'?r.manual+' 次手动':r.valid+' 次达标'}</span></button>`).join(''):`<div class="empty"><h2>还没有记录</h2><p class="muted">完成并保存一次训练后，会出现在这里。</p>${nav('train','开始第一次训练',true)}</div>`}</section>`;
 else if(current==='record'){const r=records.find(r=>r.id===savedId);app.innerHTML=nav('history','返回记录列表')+(r?resultMarkup(r,true):'<p>这条记录已不存在。</p>');}
 else if(current==='result')app.innerHTML=resultMarkup(session,false);
 else {current='home';render();return;}
 app.focus({preventScroll:true});
}
function resultMarkup(r,stored){
 if(!r)return '<p>暂无训练结果。</p>';
 const fast=r.fast??r.events?.filter(e=>e.kind==='fast').length??0;
 const verdict=e=>e.kind==='valid'?'幅度达到原型阈值':e.kind==='fast'?'动作过快，未计次':'幅度未达到原型阈值';
 return heading(stored?'训练记录详情':'本次练习已结束',r.demo?'视频验证结果，不计入本人训练统计。':stored?'仅保存在这台设备的当前浏览器。':'本组已结束，摄像头已关闭。')+`<section class="card"><span class="badge">${r.demo?'视频验证':r.mode==='manual'?'手动跟练':'摄像头辅助'}</span><div class="stat-row"><div class="stat"><b>${r.mode==='manual'?r.manual:r.valid}</b><span>${r.mode==='manual'?'手动记次':'幅度达到阈值'}</span></div><div class="stat"><b>${r.mode==='manual'&&!r.mixed?'—':r.shallow}</b><span>幅度不足</span></div><div class="stat"><b>${fmt(r.elapsedMs)}</b><span>实际时长</span></div></div>${fast?`<p class="notice">检测到 ${fast} 次动作过快，已提示放慢；这些次数不计入达标次数。</p>`:''}${r.mixed?`<p class="notice">本组切换过训练方式。识别次数与手动记次分开保存。</p>`:''}${r.events?.length?`<details><summary>查看逐次识别记录</summary><div class="scroll"><table class="table"><tr><th>次数</th><th>时间</th><th>最小膝角</th><th>原型提示</th></tr>${r.events.map((e,i)=>`<tr><td>${i+1}</td><td>${(e.atMs/1000).toFixed(1)} 秒</td><td>${Number.isFinite(e.minAngle)?e.minAngle+'°':'—'}</td><td>${verdict(e)}</td></tr>`).join('')}</table></div></details>`:''}${stored?`<p>本次感受：${escapeHTML(r.feeling||'未填写')}</p><div class="actions">${nav('home','返回首页',true)}${nav('prepare','再练一组')}</div>`:`<h2 style="margin-top:22px">今天感觉如何？（可选）</h2><div class="choice">${['轻松','刚刚好','有点累'].map(f=>`<button data-feeling="${f}" aria-pressed="${r.feeling===f}">${f}</button>`).join('')}</div><p id="saveError" class="error-line" role="alert"></p><div class="actions" style="margin-top:22px"><button id="save" class="primary">保存${r.demo?'验证':'训练'}记录</button><button data-nav="home">暂不保存，返回首页</button></div>`}</section>`;
}
function speech(text,force=false){
 if(!voice&&!force)return;const el=$('#speechStatus');
 if(!('speechSynthesis'in window)){if(el)el.textContent='当前浏览器不支持语音，文字提示仍可使用。';return;}
 if(!force&&performance.now()-lastSpeech<3000)return;lastSpeech=performance.now();speechSynthesis.cancel();
 const u=new SpeechSynthesisUtterance(text);u.lang='zh-CN';u.rate=1;u.onstart=()=>{const s=$('#speechStatus');if(s)s.textContent='语音正在播报';};u.onend=()=>{const s=$('#speechStatus');if(s)s.textContent='播报结束';};u.onerror=e=>{const s=$('#speechStatus');if(s&&!['canceled','interrupted'].includes(e.error))s.textContent='语音未播放，请使用文字提示或点击试听重试。';};speechSynthesis.speak(u);
}
function feedback(text,kind='',speak=false){const f=$('#feedback');if(f){f.textContent=text;f.className='feedback '+kind;}if(speak&&text!==lastMessage)speech(text);lastMessage=text;}
function loadModel(){
 if(model)return Promise.resolve(model);if(modelLoading)return modelLoading;
 modelLoading=new Promise((resolve,reject)=>{
  const bases=['https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/','https://unpkg.com/@mediapipe/pose@0.5.1675469404/'];
  const setup=base=>{try{model=new Pose({locateFile:f=>new URL(f,base).href});const complexity=(navigator.hardwareConcurrency||4)<=6?0:1;model.setOptions({modelComplexity:complexity,smoothLandmarks:true,minDetectionConfidence:.5,minTrackingConfidence:.5});model.onResults(onPose);resolve(model);}catch(e){reject(e);}};
  if(window.Pose){setup(bases[0]);return;}
  const previous=document.querySelector('script[data-pose]');if(previous)previous.remove();
  const load=index=>{if(index>=bases.length){reject(new Error('识别模型资源无法连接。请检查网络后重试，或切换手动跟练。'));return;}const tag=document.createElement('script');tag.dataset.pose='true';tag.src=new URL('pose.js',bases[index]).href;tag.onload=()=>setup(bases[index]);tag.onerror=()=>{tag.remove();load(index+1);};document.head.appendChild(tag);};load(0);
 }).finally(()=>modelLoading=null);return modelLoading;
}
function withTimeout(p,ms,message){let t;return Promise.race([p,new Promise((_,reject)=>t=setTimeout(()=>reject(new Error(message)),ms))]).finally(()=>clearTimeout(t));}
function activeMarkup(){return heading('这组练习，慢慢来。',session.demo?'正在使用样例视频验证 · 不计入本人训练':'按自己的节奏完成，随时暂停。')+`<div class="grid"><section class="card"><div class="row"><h2>深蹲 · ${session.mode==='manual'?'手动跟练':'动作识别'}</h2><span class="state" id="state">准备中</span></div><div class="video-stage ${session.mode==='camera'?'camera':''} ${session.mode==='camera'&&session.facing==='user'?'mirror':''}" id="videoStage"><video id="video" playsinline muted></video><canvas id="canvas"></canvas><div class="placeholder" id="placeholder">${figure}<span>${session.mode==='camera'?'请保持全身入镜':'视频加载中…'}</span></div></div><p class="muted small" id="sourceLabel">${session.demo?'样例视频 · 显示关键点与逐次识别':session.mode==='manual'?'完成一次后手动记次。':'画面仅在本机处理，不录制、不上传。'}</p></section><section class="card"><div class="row"><span>${session.mode==='manual'?'手动记次':'幅度达到阈值'}</span><span id="elapsed">00:00</span></div><div class="big" id="reps">0</div><p class="muted" id="shallow">幅度不足：0 次 · 动作过快：0 次</p><div id="feedback" class="feedback" role="status" aria-live="polite">正在准备本次练习…</div><p id="speechStatus" class="small muted" aria-live="polite"></p><div class="actions"><button id="manualPlus" class="primary" ${session.mode==='manual'?'':'hidden'}>完成一次 +1</button><button id="pause" disabled>暂停</button><button id="end">结束本组</button></div><div class="actions" style="margin-top:12px"><button id="voiceToggle">语音提示：${voice?'开':'关'}</button><button id="voiceTest">试听语音</button></div><div id="recovery" class="list" hidden style="margin-top:16px"><button id="retry" class="primary">重新尝试</button><button id="switchManual">切换手动，保留已识别结果</button></div><details><summary>识别信息与适用范围</summary><p>本原型只识别深蹲计次、幅度是否达到参考阈值，以及动作过快提醒；不判断所有姿势错误，也不是专业指导。</p><p>膝角：<span id="angle">—</span> · 躯干前倾估算：<span id="torsoAngle">—</span> · 关键点：<span id="points">等待中</span></p><p>建议侧面完整入镜。姿态模型优先使用 3D 关键点计算膝角，缺少时才使用按画面宽高校正的 2D 角度。≤115° 为原型提示阈值，>160° 作为站立参考；需继续用真人动作验证。</p></details></section></div>`;}
async function start(mode,file){
 if(session&&['running','loading','paused'].includes(session.status))return;
 cleanup();counter.reset();side=null;lastMessage='';lossStart=0;
 session={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),createdAt:new Date().toISOString(),mode,facing:cameraFacing,demo:!['manual','camera'].includes(mode),exercise:window.getHomeformExercise?.().name||'徒手深蹲',exerciseKey:window.getHomeformExerciseKey?.()||'squat',elapsedMs:0,valid:0,shallow:0,fast:0,manual:0,events:[],status:'loading',feeling:'',lastTick:0};pendingFile=file||null;current='active';history.replaceState(null,'','#active');app.innerHTML=activeMarkup();window.enhanceActiveUI?.(mode);scrollTo(0,0);await beginSource();
}
async function beginSource(){
 const token=++epoch;session.status='loading';$('#state').textContent='正在准备';$('#pause').disabled=true;$('#recovery').hidden=true;
 try{
  if(session.mode!=='manual'){
   const v=$('#video');let modelPromise;
   if(session.mode==='camera'){
    if(!cameraEnvironment())throw new Error('摄像头需要 HTTPS 网页，或在本机使用 localhost 打开。请部署到安全网页后再试。');
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('此浏览器没有提供摄像头接口。请更新浏览器，或改用手动跟练。');
    feedback('请在浏览器弹窗中允许摄像头。正在并行准备识别模型…');
    const cameraPromise=navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:session.facing},width:{ideal:640},height:{ideal:480}},audio:false});
    cameraPromise.then(s=>{if(token!==epoch){s.getTracks().forEach(t=>t.stop());return;}stream=s;v.srcObject=s;v.addEventListener('loadeddata',()=>{const stage=$('#videoStage');if(stage&&v.videoWidth&&v.videoHeight)stage.style.aspectRatio=`${v.videoWidth} / ${v.videoHeight}`;$('#placeholder').hidden=true;},{once:true});v.play().catch(e=>{if(token===epoch)fail(e);});}).catch(()=>{});
    modelPromise=withTimeout(loadModel(),25000,'识别模型加载超时。请检查网络后重试，或切换手动跟练。');
    const [loadedModel, cameraStream]=await Promise.all([modelPromise,withTimeout(cameraPromise,30000,'等待摄像头授权超时。请检查浏览器权限后重试。')]);
    model=loadedModel;if(token!==epoch){cameraStream.getTracks().forEach(t=>t.stop());return;}stream=cameraStream;v.srcObject=stream;
   }else{feedback('正在加载识别模型…');await withTimeout(loadModel(),25000,'识别模型加载超时。请检查网络后重试，或切换手动跟练。');if(token!==epoch)return;}
   if(session.mode!=='camera'){
    if(session.mode==='sample1')v.src='squat-test.mp4';else if(session.mode==='sample2')v.src='squat-home-pexels-7117541.mp4';else v.src=(objectUrl=URL.createObjectURL(pendingFile));
   }
   v.onerror=()=>fail(new Error('视频无法读取，请换一个浏览器支持的本地视频。'));
   await withTimeout(v.play(),12000,'无法播放画面，请检查摄像头或视频文件。');
   await withTimeout(new Promise((resolve,reject)=>{if(v.videoWidth&&v.readyState>=2)return resolve();v.addEventListener('loadeddata',resolve,{once:true});v.addEventListener('error',()=>reject(new Error('已连接摄像头，但未收到可显示的画面。请重试或切换手动跟练。')),{once:true});}),10000,'已允许摄像头，但浏览器没有收到画面。请关闭其他占用摄像头的程序后重试。');if(token!==epoch)return;
   const stage=$('#videoStage');if(stage&&v.videoWidth&&v.videoHeight)stage.style.aspectRatio=`${v.videoWidth} / ${v.videoHeight}`;
   $('#placeholder').hidden=true;
   if(session.demo){v.pause();feedback('正在准备模型，准备完成后从视频开头播放…');await withTimeout(model.send({image:v}),30000,'模型初始化超时，请检查网络后重试。');if(token!==epoch)return;v.currentTime=0;await v.play();}
   v.onended=async()=>{if(inferencePromise)await inferencePromise.catch(()=>{});if(token===epoch&&session?.status==='running')finish();};
  }else{$('#shallow').textContent='本组参考目标 8 次，按自己的状态完成。';$('#placeholder').hidden=false;}
  session.status='running';session.lastTick=performance.now();$('#state').textContent='训练中';$('#pause').disabled=false;$('#pause').textContent='暂停';feedback(session.mode==='manual'?'完成一次后点击“完成一次 +1”。':'请先站稳，让肩、髋、膝与脚踝完整入镜。');counter.rearm();lastFrame=-1;
  timer=setInterval(updateClock,250);if(session.mode!=='manual')loop(token);
 }catch(e){if(token===epoch)fail(e);}
}
function updateClock(){if(session?.status==='running'){const now=performance.now();session.elapsedMs+=now-session.lastTick;session.lastTick=now;const el=$('#elapsed');if(el)el.textContent=fmt(session.elapsedMs);}}
function cleanup(){epoch++;poseGeneration++;cancelAnimationFrame(raf);clearInterval(timer);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;const v=$('#video');if(v){v.onended=null;v.onerror=null;v.pause();v.srcObject=null;v.removeAttribute('src');v.load();}if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;if(window.speechSynthesis)speechSynthesis.cancel();}
function fail(e){
 updateClock();cleanup();if(!session)return;session.status='error';const text=String(e?.message||'');let msg;
 if(e?.name==='NotAllowedError')msg='摄像头权限未开启。请在浏览器的网站设置中允许摄像头，再点“重新尝试”；也可以切换手动跟练。';
 else if(e?.name==='NotFoundError')msg='没有检测到可用摄像头。请检查设备或改用手动跟练。';
 else if(e?.name==='NotReadableError')msg='摄像头正在被其他程序占用。关闭相机或会议软件后重试。';
 else if(e?.name==='SecurityError'||/cross-origin|cross origin/i.test(text))msg='浏览器拦截了跨站视频画面。请使用网页内置样例或设备中的本地视频；摄像头识别请从 HTTPS 网页打开。';
 else if(e?.name==='OverconstrainedError')msg='所选镜头暂不可用。换一个镜头方向后重试。';
 else if(e?.name==='AbortError')msg='摄像头启动被中断。请保持页面在前台，再重新尝试。';
 else msg=text||'识别暂时不可用，请重试或切换手动跟练。';
 feedback(msg,'error');$('#state').textContent='暂时不可用';$('#recovery').hidden=false;$('#pause').disabled=true;
}
async function loop(token){
 if(token!==epoch||session?.status!=='running')return;const v=$('#video');if(!v)return;
 if(!v.paused&&v.readyState>=2&&!processing&&v.currentTime!==lastFrame){lastFrame=v.currentTime;inferenceTime=session.mode==='camera'?performance.now():v.currentTime*1000;inferenceGeneration=poseGeneration;processing=true;try{inferencePromise=withTimeout(model.send({image:v}),18000,'识别响应超时，请重试或切换手动跟练。');await inferencePromise;}catch(e){if(token===epoch)fail(e);}finally{processing=false;inferencePromise=null;}}
 if(token===epoch&&session?.status==='running')raf=requestAnimationFrame(()=>loop(token));
}
function onPose(result){
 if(session?.status!=='running'||current!=='active'||inferenceGeneration!==poseGeneration)return;
 const v=$('#video'),c=$('#canvas');if(!v||!c)return;const w=v.videoWidth,h=v.videoHeight;if(!w||!h)return;
 const stage=$('#videoStage');if(stage&&stage.style.aspectRatio!==`${w} / ${h}`)stage.style.aspectRatio=`${w} / ${h}`;
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;}const ctx=c.getContext('2d');ctx.clearRect(0,0,w,h);const p=result.poseLandmarks;
 const time=inferenceTime;
 if(!p){counter.update(NaN,time,false);side=null;$('#points').textContent='未检测到';$('#angle').textContent='—';$('#torsoAngle').textContent='—';lossStart||=performance.now();if(performance.now()-lossStart>800)feedback('没有检测到人体。请退后一点，让头顶到脚踝完整入镜。','warning',true);return;}
 lossStart=0;$('#points').textContent=p.length+' 个';ctx.strokeStyle='#76dfc6';ctx.fillStyle='#f3f8ff';ctx.lineWidth=Math.max(2,w*.003);
 for(const [a,b] of [[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[24,26],[26,28]]){if(p[a].visibility>.5&&p[b].visibility>.5){ctx.beginPath();ctx.moveTo(p[a].x*w,p[a].y*h);ctx.lineTo(p[b].x*w,p[b].y*h);ctx.stroke();}}
 for(const point of p)if(point.visibility>.5){ctx.beginPath();ctx.arc(point.x*w,point.y*h,Math.max(2,w*.004),0,Math.PI*2);ctx.fill();}
 const scores=[[11,23,25,27],[12,24,26,28]].map(indices=>Math.min(...indices.map(i=>p[i].visibility??0)));
 if(side===null)side=scores[0]>=scores[1]?0:1;
 const indices=side===0?[23,25,27]:[24,26,28];const visible=scores[side]>=.5&&indices.every(i=>p[i].x>=0&&p[i].x<=1&&p[i].y>=0&&p[i].y<=1);
 const world=result.poseWorldLandmarks;const worldPoints=world&&indices.every(i=>['x','y','z'].every(k=>Number.isFinite(world[i]?.[k])));const a=worldPoints?HomefitPose.kneeAngle3D(...indices.map(i=>world[i])):HomefitPose.kneeAngle(...indices.map(i=>p[i]),w,h);$('#angle').textContent=visible&&Number.isFinite(a)?Math.round(a)+'°':'—';
 const shoulder={x:(p[11].x+p[12].x)/2,y:(p[11].y+p[12].y)/2},hip={x:(p[23].x+p[24].x)/2,y:(p[23].y+p[24].y)/2};const torsoVisible=[11,12,23,24].every(i=>(p[i].visibility??0)>=.5);const torsoLean=torsoVisible?Math.atan2(Math.abs((shoulder.x-hip.x)*w),Math.abs((hip.y-shoulder.y)*h))*180/Math.PI:NaN;$('#torsoAngle').textContent=Number.isFinite(torsoLean)?Math.round(torsoLean)+'°':'—';
 const event=counter.update(a,time,visible);
 if(event.state==='lost'){side=null;feedback('关节不完整，请后退一点，让髋、膝和脚踝完整入镜。','warning',true);}
 else if(event.state==='calibrating')feedback('请先稳定站直，确认全身入镜后再开始。');
 else if(event.state==='completed'){if(event.event.kind==='valid')feedback('完成一次幅度达到参考阈值的深蹲。','',true);else feedback('这次下蹲幅度偏小，已单独记录。请在舒适范围内继续。','warning',true);session.holdUntil=performance.now()+2200;}
 else if(event.state==='tooFast'){feedback('动作速度较快，请放慢下蹲和站起。','warning',true);session.holdUntil=performance.now()+2200;}
 else if(counter.phase==='down'&&Number.isFinite(torsoLean)&&torsoLean>55){feedback('躯干前倾较明显，试着放慢并在舒适范围内调整。','warning',true);}
 else if(performance.now()>(session.holdUntil||0)){if(event.state==='depthReached')feedback('已达到本次幅度阈值，请平稳站起。');else if(event.state==='descending')feedback('正在下蹲，请平稳完成动作。');else feedback('站立姿势已识别，可以开始下一次。');}
 session.valid=counter.valid;session.shallow=counter.shallow;session.fast=counter.fast;session.events=counter.events.slice();$('#reps').textContent=session.valid;$('#shallow').textContent='幅度不足：'+session.shallow+' 次 · 动作过快：'+session.fast+' 次';
}
function pause(){if(session?.status!=='running')return;updateClock();poseGeneration++;session.status='paused';cancelAnimationFrame(raf);clearInterval(timer);$('#video')?.pause();if(window.speechSynthesis)speechSynthesis.cancel();$('#state').textContent='已暂停';$('#pause').textContent='继续';feedback('已暂停，次数与时长保留。准备好后继续。');}
async function resume(){if(session?.status!=='paused')return;try{if(session.mode!=='manual')await $('#video').play();session.status='running';session.lastTick=performance.now();counter.rearm();lastFrame=-1;$('#state').textContent='训练中';$('#pause').textContent='暂停';feedback(session.mode==='manual'?'继续手动记次。':'请先站稳，再继续本组练习。');timer=setInterval(updateClock,250);if(session.mode!=='manual')loop(epoch);}catch(e){fail(e);}}
function askEnd(){if(!session)return;if(['loading','error'].includes(session.status)){cleanup();session.status='ended';current='result';history.replaceState(null,'','#result');render();return;}pause();$('#confirm').showModal();}
function finish(){if(!session)return;updateClock();cleanup();session.status='ended';current='result';history.replaceState(null,'','#result');render();scrollTo(0,0);}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,[data-nav]');if(!b)return;
 if(b.dataset.nav){go(b.dataset.nav);return;}
 if(b.dataset.start){await start(b.dataset.start);return;}
 if(b.dataset.record){savedId=b.dataset.record;go('record');return;}
 if(b.dataset.feeling){session.feeling=b.dataset.feeling;document.querySelectorAll('[data-feeling]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));return;}
 if(b.id==='manualPlus'&&session?.status==='running'){session.manual++;window.currentExerciseReps=(window.currentExerciseReps||0)+1;$('#reps').textContent=window.currentExerciseReps;feedback('已记录第 '+window.currentExerciseReps+' 次。');window.homeformManualRep?.();}
 if(b.id==='pause'){if(session.status==='running')pause();else await resume();}
 if(b.id==='end')askEnd();
 if(b.id==='keep'){$('#confirm').close();await resume();}
 if(b.id==='finish'){$('#confirm').close();finish();}
 if(b.id==='retry'){cleanup();await beginSource();}
 if(b.id==='switchManual'){cleanup();session.mode='manual';session.mixed=true;session.manual=0;app.innerHTML=activeMarkup();await beginSource();}
 if(b.id==='voiceToggle'){voice=!voice;write('homeform.voice',voice);b.textContent='语音提示：'+(voice?'开':'关');if(!voice&&window.speechSynthesis)speechSynthesis.cancel();}
 if(b.id==='voiceTest')speech('语音提示测试。训练时请按自己的节奏完成动作。',true);
 if(b.id==='save'&&session?.status==='ended'){
  const clean={...session};delete clean.lastTick;delete clean.holdUntil;clean.status='saved';const next=records.some(r=>r.id===clean.id)?records:[...records,clean];
  if(!write('homeform.records.v2',next)){$('#saveError').textContent='浏览器无法保存，请允许本地存储后重试。当前结果仍然保留。';return;}
  records=next;savedId=session.id;session.status='saved';toast('记录已保存');go('record');
 }
 if(b.id==='export'){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),records},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='HOMEFORM-本地训练记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
});
document.addEventListener('submit',e=>{if(e.target.id!=='planForm')return;e.preventDefault();const p={goal:$('#goal').value,minutes:Number($('#minutes').value),weekly:Number($('#weekly').value),equipment:$('#equipment')?.value||plan.equipment||'无需器械'};if(write('homeform.plan.v2',p)){plan=p;toast('计划已保存');go('plan');}else toast('无法保存计划，请检查浏览器本地存储权限。');});
document.addEventListener('change',e=>{if(e.target.id==='voiceOption'){voice=e.target.checked;write('homeform.voice',voice);}if(e.target.id==='cameraFacing'){cameraFacing=e.target.value==='environment'?'environment':'user';write('homeform.cameraFacing',cameraFacing);}if(e.target.id==='fileInput'&&e.target.files[0])start('local',e.target.files[0]);});
$('#confirm').addEventListener('cancel',()=>{resume();});
window.addEventListener('hashchange',()=>{const route=location.hash.slice(1);if(session&&['running','paused','loading','error'].includes(session.status)){history.replaceState(null,'','#active');askEnd();}else go(['home','plan','setup','train','mine','history','settings','movement','prepare','detail'].includes(route)?route:'home');});
window.addEventListener('beforeunload',e=>{if(session&&['running','paused'].includes(session.status)){e.preventDefault();e.returnValue='';}});
window.addEventListener('pagehide',cleanup);
window.addEventListener('visibilitychange',()=>{if(document.hidden&&session?.status==='running')pause();});
current=['home','plan','setup','train','mine','history','settings','movement','prepare','detail'].includes(location.hash.slice(1))?location.hash.slice(1):'home';render();

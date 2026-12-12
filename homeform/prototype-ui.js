/* HOMEFORM product surfaces. Research materials and feedback stay outside this app. */
(() => {
  const exercises = {
    squat: { name: '徒手深蹲', tag: '下肢 · 入门', time: '约 8 分钟', icon: '蹲', intro: '从站稳开始，按自己的活动范围完成屈膝与站起。', focus: ['双脚保持舒适间距', '膝盖朝脚尖方向', '站起时自然呼吸'], errors: ['为了追求幅度而感到疼痛', '动作过快、失去控制'], equipment: '无需器械', camera: true },
    pushup: { name: '跪姿俯卧撑', tag: '上肢 · 入门', time: '约 6 分钟', icon: '推', intro: '从跪姿开始，练习稳定支撑与推起。', focus: ['双手放在肩部下方', '头、背和髋保持舒适稳定', '下放与推起都保持控制'], errors: ['手腕不适仍继续', '身体塌腰或憋气'], equipment: '瑜伽垫（可选）', camera: true },
    lunge: { name: '交替弓步', tag: '下肢 · 入门', time: '约 8 分钟', icon: '步', intro: '左右交替迈步，先用小幅度熟悉平衡与重心。', focus: ['双脚前后分开站稳', '重心平稳向下', '左右交替、扶稳也可以'], errors: ['步幅过大导致不稳', '膝部不适时勉强下蹲'], equipment: '无需器械', camera: true },
    plank: { name: '平板支撑', tag: '核心 · 入门', time: '约 5 分钟', icon: '撑', intro: '用舒适的短时支撑建立核心训练习惯，随时可以放下休息。', focus: ['手肘或手掌稳定支撑', '身体保持自然排列', '保持呼吸，不憋气'], errors: ['腰部明显下沉', '屏息或坚持到疼痛'], equipment: '瑜伽垫（可选）', camera: true }
  };
  const cats = ['全部', '下肢', '上肢', '核心'];
  let category = '全部';
  let selected = localStorage.getItem('homeform.selectedExercise') || 'squat';
  let selectedDay = Number(localStorage.getItem('homeform.selectedDay') || 2);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const badge = text => `<span class="badge">${text}</span>`;
  const link = (route, text, primary=false) => `<button data-nav="${route}" class="${primary?'primary':''}">${text}</button>`;
  const cardHead = (kicker, title, desc) => `<div class="page-head"><span class="eyebrow">${kicker}</span><h1>${title}</h1><p class="muted">${desc}</p></div>`;
  const exerciseCard = (key, e, action='movement') => `<button class="exercise-card" data-exercise="${key}"><span class="exercise-art art-${key}"><i>${e.icon}</i><b>${e.tag}</b></span><span class="exercise-meta"><strong>${e.name}</strong><small>${e.intro}</small><em>${e.equipment} · ${e.time}</em></span><span class="arrow">›</span></button>`;
  const savedPlan = () => { try { return JSON.parse(localStorage.getItem('homeform.plan.v2')) || {goal:'开始活动',minutes:10,weekly:3}; } catch { return {goal:'开始活动',minutes:10,weekly:3}; } };
  const records = () => { try { const r=JSON.parse(localStorage.getItem('homeform.records.v2'))||[]; return Array.isArray(r)?r.filter(x=>!x.demo):[]; } catch { return []; } };
  const weekLabel = ['一','二','三','四','五','六','日'];
  const markTab = route => document.querySelectorAll('.bottom button').forEach(b=>{if(b.dataset.nav===route)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const render = ({current, plan, records: allRecords, own, totalMinutes, nav, heading, figure, escapeHTML}) => {
    const r = records();
    const dayButtons = weekLabel.map((d,i)=>`<button class="week-day ${selectedDay===i+1?'selected':''}" data-day="${i+1}"><small>周${d}</small><b>${i+9}</b><i>${[1,3,5].includes(i+1)?'训练':'休息'}</i></button>`).join('');
    const recent = r.slice().reverse().slice(0,3);
    const daily = selectedDay===1 || selectedDay===3 || selectedDay===5;
    if (current === 'home') {
      const count = r.length, mins = Math.floor(r.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000);
      markTab('home');
      document.querySelector('#app').innerHTML = `<section class="welcome"><div>${badge('今天也可以从一点点开始')}<h1>今天，动一动就好。</h1><p>不用器械，也不用和别人比较。按自己的节奏完成一小段居家训练。</p><div class="welcome-actions">${link('plan','查看本周计划',true)}${link('train','选一个动作')}</div></div><div class="home-illustration"><div class="sun"></div><div class="person">${figure}</div><span>轻一点，也算开始</span></div></section>
        <div class="section-title"><div><span class="eyebrow">TODAY</span><h2>今日状态</h2></div><button class="text-button" data-nav="setup">调整目标　›</button></div>
        <section class="card status-card"><div class="status-top"><div><b>本周已完成 ${count} 次</b><small>目标每周 ${plan.weekly} 次 · ${plan.goal}</small></div><div class="ring" style="--progress:${Math.min(100,Math.round(count/Math.max(1,plan.weekly)*100))}%"><span>${Math.min(count,plan.weekly)}<small>/${plan.weekly}</small></span></div></div><div class="progress"><span style="width:${Math.min(100,Math.round(count/Math.max(1,plan.weekly)*100))}%"></span></div><div class="stats-inline"><span><b>${mins}</b>本周分钟</span><span><b>${count}</b>训练次数</span><span><b>${plan.minutes}</b>单次目标分钟</span></div></section>
        <div class="section-title"><div><span class="eyebrow">QUICK START</span><h2>快速开始</h2></div><button class="text-button" data-nav="train">全部动作　›</button></div><div class="quick-grid">${Object.entries(exercises).map(([k,e])=>exerciseCard(k,e)).join('')}</div>
        <div class="section-title"><div><span class="eyebrow">YOUR PLAN</span><h2>我的训练计划</h2></div><button class="text-button" data-nav="plan">查看全部　›</button></div><section class="card plan-preview"><div class="plan-preview-head"><div>${badge('本周安排')}<h3>${plan.goal} · 每次 ${plan.minutes} 分钟</h3><p class="muted">每周 ${plan.weekly} 次，休息日也可以灵活调整。</p></div><div class="plan-icon">周</div></div><div class="mini-week">${weekButtons(dayButtons)}</div><button class="primary wide" data-nav="plan">进入本周计划</button></section>
        <div class="section-title"><div><span class="eyebrow">RECENT</span><h2>最近训练</h2></div><button class="text-button" data-nav="history">全部记录　›</button></div><section class="card list">${recent.length?recent.map(x=>`<button class="item" data-record="${esc(x.id)}"><span>居家训练 · ${esc(exercises[x.exerciseKey]?.name||x.exercise||'徒手深蹲')}<small>${new Date(x.createdAt).toLocaleDateString('zh-CN')} · ${Math.floor((x.elapsedMs||0)/60000)} 分钟</small></span><b>${x.mode==='manual'?(x.manual||0)+' 次':'查看详情'}</b></button>`).join(''):`<div class="empty"><span class="empty-icon">＋</span><b>你的第一条训练记录会在这里</b><small>完成一组训练后保存，就能回看自己的节奏。</small>${link('train','开始第一次训练',true)}</div>`}</section>`;
      return true;
    }
    if (current === 'plan') {
      markTab('plan');
      document.querySelector('#app').innerHTML = `${cardHead('WEEKLY PLAN','我的训练计划','根据你的时间安排训练，也可以随时跳过、调整或休息。')}<section class="card calendar-card"><div class="row"><div><h2>本周安排</h2><p class="muted small">选择一天查看当天计划</p></div>${badge('第 2 周')}</div><div class="week-strip">${dayButtons}</div><div class="day-summary"><div><span class="eyebrow">周${weekLabel[selectedDay-1]} · ${daily?'训练日':'休息日'}</span><h3>${daily?'全身轻量练习':'给身体留一点恢复时间'}</h3><p class="muted">${daily?'今天目标：'+plan.minutes+' 分钟 · '+plan.goal:'休息也属于训练计划的一部分。你可以把这天调整为训练日。'}</p></div>${badge(daily?'约 '+plan.minutes+' 分钟':'自由安排')}</div></section>
      <div class="section-title"><div><span class="eyebrow">SESSION</span><h2>今日动作安排</h2></div>${link('setup','编辑计划')}</div><section class="card list">${Object.entries(exercises).map(([k,e],i)=>`<button class="session-row" data-exercise="${k}"><span class="step-num">0${i+1}</span><span class="session-copy"><b>${e.name}</b><small>${e.tag} · ${e.time} · ${e.equipment}</small></span><span class="session-arrow">查看　›</span></button>`).join('')}<p class="notice">建议动作顺序可按当天状态调整；疼痛或明显不适时，请停止训练。</p><button class="primary wide" data-exercise="squat">开始今日训练</button></section><section class="card settings-callout"><div><h3>每周目标与单次时长</h3><p class="muted">目前：每周 ${plan.weekly} 次 · 每次 ${plan.minutes} 分钟</p></div>${link('setup','调整目标')}</section>`;
      return true;
    }
    if (current === 'setup') {
      markTab('plan');
      const p=savedPlan();
      document.querySelector('#app').innerHTML = `${cardHead('PLAN SETTINGS','设置训练偏好','设置你的目标与可投入时间，系统会用它安排每次训练。')}<form id="planForm" class="card preference-form"><label for="goal">训练目标</label><select id="goal">${['开始活动','增强力量','建立习惯','改善体能','放松舒展'].map(x=>`<option ${x===p.goal?'selected':''}>${x}</option>`).join('')}</select><label for="minutes">每次可投入时间</label><div class="segmented">${[5,10,15,20].map(n=>`<label><input type="radio" name="minutesPick" value="${n}" ${Number(p.minutes)===n?'checked':''}><span>${n} 分钟</span></label>`).join('')}</div><select id="minutes" hidden>${[5,10,15,20].map(n=>`<option ${Number(p.minutes)===n?'selected':''}>${n}</option>`).join('')}</select><label for="weekly">每周训练次数</label><div class="segmented">${[2,3,4,5].map(n=>`<label><input type="radio" name="weeklyPick" value="${n}" ${Number(p.weekly)===n?'checked':''}><span>${n} 次</span></label>`).join('')}</div><select id="weekly" hidden>${[2,3,4,5].map(n=>`<option ${Number(p.weekly)===n?'selected':''}>${n}</option>`).join('')}</select><label for="equipment">器材条件</label><select id="equipment">${['无需器械','瑜伽垫','少量器材'].map(x=>`<option ${x===(p.equipment||'无需器械')?'selected':''}>${x}</option>`).join('')}</select><p class="notice">无需注册。偏好与计划只保存在当前设备的浏览器。</p><div class="actions">${link('plan','取消') }<button class="primary" type="submit">保存我的计划</button></div></form>`;
      return true;
    }
    if (current === 'train') {
      markTab('train');
      document.querySelector('#app').innerHTML = `${cardHead('WORKOUT LIBRARY','选择一个动作','四个动作均可使用摄像头进行基础识别，也可切换手动跟练。识别方式因动作而异。')}<div class="filter-row">${cats.map(c=>`<button class="filter-chip ${category===c?'on':''}" data-category="${c}">${c}</button>`).join('')}<label class="search-box"><span>⌕</span><input id="exerciseSearch" type="search" placeholder="搜索动作"></label></div><section class="exercise-grid">${Object.entries(exercises).filter(([k,e])=>category==='全部'||e.tag.includes(category)).map(([k,e])=>exerciseCard(k,e)).join('')}</section><section class="card safety-card"><b>识别能力说明</b><p class="muted">深蹲、跪姿俯卧撑和交替弓步做基础计次；平板支撑做姿势参考与保持计时。提示仅供原型体验，不是专业动作评估。</p></section>`;
      return true;
    }
    if (current === 'movement') {
      markTab('train');
      const e=exercises[selected]||exercises.squat;
      document.querySelector('#app').innerHTML = `${link('train','‹ 返回动作列表')}<section class="movement-hero"><div class="movement-art art-${selected}"><i>${e.icon}</i><b>${e.tag}</b></div><div>${badge(e.time)}<h1>${e.name}</h1><p>${e.intro}</p><div class="chip-row">${badge(e.equipment)}${badge('可手动跟练')}</div></div></section><div class="movement-columns"><section class="card"><div class="section-title compact"><div><span class="eyebrow">HOW TO</span><h2>动作步骤</h2></div></div>${e.focus.map((x,i)=>`<div class="instruction-row"><span>0${i+1}</span><b>${x}</b></div>`).join('')}</section><section class="card"><span class="eyebrow">MOVE SAFELY</span><h2>练习提醒</h2><ul class="plain-list">${e.errors.map(x=>`<li>${x}</li>`).join('')}</ul><p class="notice">如感到疼痛、头晕或不适，请立刻停止。动作提示仅用于帮助理解，不替代专业指导。</p></section></div><section class="sticky-cta"><div><b>${e.name}</b><small>${e.camera?'手动跟练或摄像头辅助':'手动跟练'} · 可随时暂停</small></div>${link('prepare','开始练习',true)}</section>`;
      return true;
    }
    if (current === 'prepare') {
      markTab('train');
      const e=exercises[selected]||exercises.squat;
      document.querySelector('#app').innerHTML = `${link('movement','‹ 返回动作说明')}<section class="page-head"><span class="eyebrow">READY</span><h1>准备开始 ${e.name}</h1><p class="muted">选择适合自己的跟练方式，过程中可以暂停或提前结束。</p></section><div class="prepare-grid"><section class="card prepare-card"><div class="prepare-icon">${e.icon}</div><span class="eyebrow">本次训练</span><h2>${e.name}</h2><div class="stats-inline"><span><b>${e.time.replace(/[^0-9]/g,'')||'8'}</b>分钟参考</span><span><b>${e.equipment==='无需器械'?'0':'1'}</b>器材要求</span><span><b>${e.focus.length}</b>动作要点</span></div><ul class="plain-list">${e.focus.map(x=>`<li>${x}</li>`).join('')}</ul></section><section class="card camera-option"><span class="eyebrow">TRAINING MODE</span><h2>跟练方式</h2><button class="mode-option" data-start="manual"><span class="mode-icon">手</span><span><b>手动跟练</b><small>不需要摄像头，自己完成后点按计次</small></span><i>›</i></button><label for="cameraFacing">摄像头镜头</label><select id="cameraFacing"><option value="user" ${localStorage.getItem('homeform.cameraFacing')!=='environment'?'selected':''}>前置镜头</option><option value="environment" ${localStorage.getItem('homeform.cameraFacing')==='environment'?'selected':''}>后置镜头</option></select><button class="mode-option" data-start="camera"><span class="mode-icon camera-icon">◎</span><span><b>摄像头动作识别</b><small>${selected==='plank'?'识别支撑姿势并计时':selected==='pushup'?'识别手臂屈伸并计次':selected==='lunge'?'识别屈膝站起并提醒换侧':'识别深蹲计次与幅度参考'}</small></span><i>›</i></button><div class="privacy-note">${selected==='pushup'?'请侧身入镜，确保肩、肘、手腕和髋部可见。':selected==='lunge'?'请让左右髋、膝和脚踝尽量可见。':selected==='plank'?'请侧身入镜，让肩、髋和脚踝同时可见。':'建议侧身全身入镜，确保髋、膝和脚踝可见。'} 摄像头默认关闭；画面只在当前设备处理，不录制、不上传。识别结果为原型参考。</div><label><input id="voiceOption" type="checkbox" ${localStorage.getItem('homeform.voice')!=='false'?'checked':''}> 开启语音提示</label><button class="text-button" id="voiceTest">试听语音　›</button><div id="speechStatus" aria-live="polite"></div></section></div><section class="card camera-tips"><span class="eyebrow">BEFORE YOU START</span><h2>先给自己留出安全空间</h2><div class="tip-grid"><p>① 确认地面平整、防滑</p><p>② 穿着便于活动的衣物</p><p>③ 选择舒适的活动范围</p><p>④ 感到不适时立即暂停</p></div></section>`;
      return true;
    }
    if (current === 'mine') {
      markTab('mine');
      const count=r.length, mins=Math.floor(r.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000);
      document.querySelector('#app').innerHTML = `${cardHead('MY SPACE','我的','查看自己的训练记录与偏好设置。数据仅保存在当前设备。')}<section class="profile-card"><div class="avatar">我</div><div><b>本地访客</b><small>不用注册 · 记录保存在本浏览器</small></div><span class="profile-tag">HOMEFORM</span></section><section class="card"><span class="eyebrow">MY PROGRESS</span><h2>我的训练概览</h2><div class="stats-inline large-stats"><span><b>${count}</b>完成训练</span><span><b>${mins}</b>累计分钟</span><span><b>${plan.weekly}</b>每周目标</span></div>${link('history','查看训练记录　›')}</section><section class="card list my-menu"><button class="menu-row" data-nav="history"><span class="menu-icon">▤</span><span><b>训练记录</b><small>回看每次练习与个人感受</small></span><i>›</i></button><button class="menu-row" data-nav="plan"><span class="menu-icon">▦</span><span><b>我的训练计划</b><small>每周安排与今日动作</small></span><i>›</i></button><button class="menu-row" data-nav="settings"><span class="menu-icon">⚙</span><span><b>偏好与隐私</b><small>提醒、语音与本地数据说明</small></span><i>›</i></button><button class="menu-row" id="export"><span class="menu-icon">⇩</span><span><b>导出我的训练数据</b><small>以 JSON 文件保存到本设备</small></span><i>›</i></button></section>`;
      return true;
    }
    if (current === 'history') {
      markTab('mine');
      document.querySelector('#app').innerHTML = `${link('mine','‹ 返回我的')} ${cardHead('WORKOUT HISTORY','训练记录','只显示你保存的本人训练。训练感受与数据不会上传。')}<section class="history-summary">${badge('本地记录')}<b>${r.length} 次</b><small>累计 ${Math.floor(r.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000)} 分钟</small></section><section class="card list">${r.length?r.slice().reverse().map(x=>`<button class="history-row" data-record="${esc(x.id)}"><span class="history-date"><b>${new Date(x.createdAt).getDate()}</b><small>${new Date(x.createdAt).toLocaleDateString('zh-CN',{month:'short'})}</small></span><span class="session-copy"><b>${esc(exercises[x.exerciseKey]?.name||x.exercise||'徒手深蹲')} · ${x.mode==='manual'?'手动跟练':'摄像头辅助'}</b><small>${new Date(x.createdAt).toLocaleString('zh-CN')} · ${Math.floor((x.elapsedMs||0)/60000)} 分钟</small></span><strong>${x.mode==='manual'?(x.manual||0)+' 次':x.exerciseKey==='plank'?Math.floor((x.holdMs||0)/1000)+' 秒':'查看'}</strong></button>`).join(''):`<div class="empty"><span class="empty-icon">▤</span><b>还没有训练记录</b><small>完成一次练习并保存后，记录会出现在这里。</small>${link('train','去选一个动作',true)}</div>`}</section>`;
      return true;
    }
    if (current === 'settings') {
      markTab('mine');
      const pref=localStorage.getItem('homeform.reminder')==='true';
      document.querySelector('#app').innerHTML = `${link('mine','‹ 返回我的')} ${cardHead('PREFERENCES','偏好与隐私','管理本设备上的原型偏好。这里不会创建账号或上传训练数据。')}<section class="card list preference-list"><label class="setting-row"><span><b>训练语音提示</b><small>动作识别时播报状态与基本提示</small></span><input id="voiceSetting" type="checkbox" ${localStorage.getItem('homeform.voice')!=='false'?'checked':''}></label><label class="setting-row"><span><b>训练提醒（原型设置）</b><small>仅记录偏好，不会发送通知</small></span><input id="reminderSetting" type="checkbox" ${pref?'checked':''}></label><div class="setting-row"><span><b>摄像头权限</b><small>只有你主动选择识别时，浏览器才申请授权</small></span>${badge('默认关闭')}</div><div class="setting-row"><span><b>数据与隐私</b><small>计划、记录保存在当前浏览器，可在本页清除</small></span><button id="clearData" class="quiet">清除本地数据</button></div></section><p class="notice">这是课程原型，不提供医疗建议；摄像头识别只提供各动作的基础计次或保持参考。</p>`;
      return true;
    }
    return false;
  };
  function weekButtons(html){return html;}
  window.renderExpanded=render;
  window.homeformExercises=exercises;
  window.getHomeformExercise=()=>exercises[selected]||exercises.squat;
  window.getHomeformExerciseKey=()=>selected;
  window.enhanceActiveUI=(mode)=>{
    if(mode==='manual'){
      const e=exercises[selected]||exercises.squat;
      const stage=document.querySelector('#videoStage');
      window.currentExerciseReps=0;
      if(stage){stage.innerHTML=`<div id="placeholder" class="manual-demo art-${selected}"><span>${e.icon}</span><b>${e.name}</b><small>跟随动作要点，以舒适节奏完成</small></div>`;stage.classList.remove('camera');}
      const title=document.querySelector('.grid .card h2');if(title)title.textContent=e.name+' · 手动跟练';
      const source=document.querySelector('#sourceLabel');if(source)source.textContent=e.intro;
      const details=document.querySelector('.grid details');if(details)details.remove();
      const summary=document.createElement('section');summary.className='card session-summary';summary.innerHTML=`<div class="row"><div><span class="eyebrow">YOUR SESSION</span><h2>${e.name}</h2><p class="muted">${e.tag} · ${e.equipment}</p></div><span class="state">手动模式</span></div><div class="session-progress"><span>动作要点</span><div>${e.focus.map((_,i)=>`<i>${i+1}</i>`).join('')}</div></div><p class="muted">${e.focus.join('　·　')}</p>`;
      document.querySelector('#app .grid')?.before(summary);
      const info=document.querySelector('#feedback');if(info)info.textContent='跟随自己的节奏完成动作。感到不适时随时暂停。';
    }
  };
  window.homeformManualRep=()=>{
    const e=exercises[selected]||exercises.squat;
    const feed=document.querySelector('#feedback');if(feed)feed.textContent=`已记录第 ${window.currentExerciseReps||1} 次${e.name}，保持舒适节奏。`;
  };
  window.homeformSetExercise=(key)=>{if(!exercises[key])return;selected=key;localStorage.setItem('homeform.selectedExercise',key);location.hash='#movement';};
  document.addEventListener('click',e=>{
    const x=e.target.closest('[data-exercise]');if(x){e.preventDefault();e.stopImmediatePropagation();window.homeformSetExercise(x.dataset.exercise);return;}
    const d=e.target.closest('[data-day]');if(d){e.preventDefault();e.stopImmediatePropagation();selectedDay=Number(d.dataset.day);localStorage.setItem('homeform.selectedDay',selectedDay);location.hash='#plan';window.dispatchEvent(new HashChangeEvent('hashchange'));return;}
    const c=e.target.closest('[data-category]');if(c){e.preventDefault();e.stopImmediatePropagation();category=c.dataset.category;location.hash='#train';window.dispatchEvent(new HashChangeEvent('hashchange'));return;}
    if(e.target.closest('#clearData')){e.preventDefault();e.stopImmediatePropagation();if(confirm('清除本设备保存的 HOMEFORM 计划、偏好和训练记录？')){['homeform.records.v2','homeform.plan.v2','homeform.voice','homeform.reminder','homeform.selectedExercise'].forEach(k=>localStorage.removeItem(k));location.hash='#home';window.dispatchEvent(new HashChangeEvent('hashchange'));}return;}
  },true);
  document.addEventListener('change',e=>{
    if(e.target.name==='minutesPick'){const el=document.querySelector('#minutes');if(el)el.value=e.target.value;}
    if(e.target.name==='weeklyPick'){const el=document.querySelector('#weekly');if(el)el.value=e.target.value;}
    if(e.target.id==='voiceSetting'){localStorage.setItem('homeform.voice',String(e.target.checked));}
    if(e.target.id==='reminderSetting'){localStorage.setItem('homeform.reminder',String(e.target.checked));}
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='exerciseSearch'){const q=e.target.value.trim().toLowerCase();document.querySelectorAll('.exercise-card').forEach(card=>card.hidden=!card.innerText.toLowerCase().includes(q));}
  });
})();

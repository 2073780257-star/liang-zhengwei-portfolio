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
  const exerciseCard = (key, e, action='movement') => `<div class="exercise-card-shell"><button class="exercise-card" data-exercise="${key}"><span class="exercise-art art-${key}"><img src="assets/character-${key}.png?v=3" alt="" aria-hidden="true"><i>${e.icon}</i><b>${e.tag}</b></span><span class="exercise-meta"><strong>${e.name}</strong><small>${e.intro}</small><em>${e.time}</em></span><span class="arrow">›</span></button><button class="favorite-toggle" data-favorite="${key}" aria-label="${favorites.includes(key)?'取消收藏':'收藏'}${e.name}" aria-pressed="${favorites.includes(key)}">${favorites.includes(key)?'♥':'♡'}</button></div>`;
  const savedPlan = () => { try { return JSON.parse(localStorage.getItem('homeform.plan.v2')) || {goal:'开始活动',minutes:10,weekly:3}; } catch { return {goal:'开始活动',minutes:10,weekly:3}; } };
  const records = () => { try { const r=JSON.parse(localStorage.getItem('homeform.records.v2'))||[]; return Array.isArray(r)?r.filter(x=>!x.demo):[]; } catch { return []; } };
  const weekLabel = ['一','二','三','四','五','六','日'];
  const weekStart = (value = new Date()) => { const d=new Date(value); d.setHours(0,0,0,0); d.setDate(d.getDate()-((d.getDay()+6)%7)); return d; };
  const readLocal = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  let onboardingStep = 0;
  let onboardingDraft = {...{goal:'建立运动习惯',experience:'刚开始',minutes:10,weekly:3,equipment:'无需器械',needs:['不想去健身房','偏好独自训练'],days:[1,3,5]},...readLocal('homeform.profile.v1',{})};
  if (!['建立运动习惯','改善体能','增强力量','放松减压'].includes(onboardingDraft.goal)) onboardingDraft.goal='建立运动习惯';
  if (!['刚开始','偶尔运动','有规律训练'].includes(onboardingDraft.experience)) onboardingDraft.experience='刚开始';
  if (![5,10,15,20].includes(Number(onboardingDraft.minutes))) onboardingDraft.minutes=10;
  if (![2,3,4,5].includes(Number(onboardingDraft.weekly))) onboardingDraft.weekly=3;
  if (!['无需器械','瑜伽垫','少量器材'].includes(onboardingDraft.equipment)) onboardingDraft.equipment='无需器械';
  if (!Array.isArray(onboardingDraft.needs)) onboardingDraft.needs=[];
  onboardingDraft.needs=onboardingDraft.needs.filter(n=>['不想去健身房','偏好独自训练','时间零碎','居住空间较小','不想买器械','希望低强度开始'].includes(n));
  let favorites = readLocal('homeform.favorites.v1', []);
  if (!Array.isArray(favorites)) favorites = [];
  window.addEventListener('homeform:cloud-updated',()=>{
    favorites=readLocal('homeform.favorites.v1',[]);if(!Array.isArray(favorites))favorites=[];
    onboardingDraft={...onboardingDraft,...readLocal('homeform.profile.v1',{})};
    selected=localStorage.getItem('homeform.selectedExercise')||'squat';
  });
  let restTimer = null;
  let restRemaining = 30;
  const markTab = route => document.querySelectorAll('.bottom button').forEach(b=>{if(b.dataset.nav===route)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const render = ({current, plan, records: allRecords, own, totalMinutes, nav, heading, figure, escapeHTML}) => {
    const r = records();
    const profileIsSaved = !!localStorage.getItem('homeform.profile.v1');
    const weekDates=weekLabel.map((_,i)=>{const d=weekStart();d.setDate(d.getDate()+i);return d;});
    const defaultDays={2:[2,5],3:[1,3,5],4:[1,3,5,7],5:[1,2,4,6,7]};
    const configuredDays=Array.isArray(onboardingDraft.days)?onboardingDraft.days.filter(d=>Number.isInteger(d)&&d>=1&&d<=7):[];
    const targetDays=Number(plan.weekly)||3;
    const trainingDays=configuredDays.length===targetDays?configuredDays:defaultDays[targetDays]||defaultDays[3];
    const dayButtons = weekLabel.map((d,i)=>`<button class="week-day ${selectedDay===i+1?'selected':''}" data-day="${i+1}"><small>周${d}</small><b>${weekDates[i].getDate()}</b><i>${trainingDays.includes(i+1)?'训练':'休息'}</i></button>`).join('');
    const recent = r.slice().reverse().slice(0,3);
    const daily = trainingDays.includes(selectedDay);
    if (current === 'welcome') {
      markTab(null);
      document.querySelector('#app').innerHTML = `<section class="welcome welcome-start"><div>${badge('HOMEFORM · 居家训练')}<h1>按自己的节奏，开始动起来。</h1><p>为不想去健身房、时间零碎、偏好独处或刚开始运动的人，提供轻量且可调整的居家训练路径。</p><div class="welcome-actions"><button class="primary" data-nav="onboarding">设置我的训练偏好</button><button data-nav="home">直接以访客体验</button></div><small class="muted">无需注册；计划与记录保存在当前设备。摄像头只在你主动开启时申请权限。</small></div><div class="home-illustration"><div class="sun"></div><div class="person">${figure}</div><span>空间小、时间少，也能开始</span></div></section><section class="card start-choices"><h2>从适合自己的方式开始</h2><div class="start-choice-grid"><article><b>短时开始</b><p>选择 5–20 分钟，按今天的空闲时间安排。</p></article><article><b>不去健身房</b><p>无需社交、无需器械，也能独立完成练习。</p></article><article><b>识别可选</b><p>可用摄像头辅助或手动跟练；不开摄像头也能完成。</p></article></div></section>`;
      return true;
    }
    if (current === 'onboarding') {
      markTab(null);
      const p = onboardingDraft;
      const progress = `<div class="setup-progress"><span>第 ${onboardingStep+1} / 3 步</span><div><i style="width:${(onboardingStep+1)*33.34}%"></i></div></div>`;
      const goalOptions = ['建立运动习惯','改善体能','增强力量','放松减压'];
      const needOptions = ['不想去健身房','偏好独自训练','时间零碎','居住空间较小','不想买器械','希望低强度开始'];
      const check = (name, value, checked) => `<label class="choice-tile"><input type="checkbox" name="${name}" value="${value}" ${checked?'checked':''}><span>${value}</span></label>`;
      let stepContent = '';
      if (onboardingStep === 0) stepContent = `<section class="card"><span class="eyebrow">01 · 训练目标</span><h2>你希望从训练中获得什么？</h2><p class="muted">选择最重要的一项，之后可以修改。</p><div class="goal-grid">${goalOptions.map(g=>`<label class="goal-option"><input type="radio" name="profileGoal" value="${g}" ${p.goal===g?'checked':''}><span><b>${g}</b><small>${g==='建立运动习惯'?'从容易坚持的小目标开始':g==='改善体能'?'循序渐进提升日常活动能力':g==='增强力量'?'通过基础动作建立力量': '选择轻松、舒缓的活动节奏'}</small></span></label>`).join('')}</div><label for="profileExperience">目前的运动经验</label><select id="profileExperience"><option ${p.experience==='刚开始'?'selected':''}>刚开始</option><option ${p.experience==='偶尔运动'?'selected':''}>偶尔运动</option><option ${p.experience==='有规律训练'?'selected':''}>有规律训练</option></select></section>`;
      if (onboardingStep === 1) stepContent = `<section class="card"><span class="eyebrow">02 · 现实条件</span><h2>哪些情况更符合你？</h2><p class="muted">可多选。这些选择用于调整推荐，不是限制。</p><div class="needs-grid">${needOptions.map(n=>check('profileNeeds',n,p.needs.includes(n))).join('')}</div><div class="setup-fields"><label>每次可投入时间<select id="profileMinutes">${[5,10,15,20].map(n=>`<option value="${n}" ${Number(p.minutes)===n?'selected':''}>${n} 分钟</option>`).join('')}</select></label><label>每周训练频率<select id="profileWeekly">${[2,3,4,5].map(n=>`<option value="${n}" ${Number(p.weekly)===n?'selected':''}>${n} 次</option>`).join('')}</select></label><label>器材条件<select id="profileEquipment">${['无需器械','瑜伽垫','少量器材'].map(v=>`<option ${p.equipment===v?'selected':''}>${v}</option>`).join('')}</select></label></div></section>`;
      if (onboardingStep === 2) {
        const recommended = p.needs.includes('希望低强度开始') || p.experience==='刚开始' ? ['徒手深蹲','平板支撑','跪姿俯卧撑'] : ['徒手深蹲','交替弓步','跪姿俯卧撑'];
        stepContent = `<section class="card plan-preview-card"><span class="eyebrow">03 · 你的起步方案</span><h2>${p.goal} · 每次 ${p.minutes} 分钟</h2><p class="muted">根据你选择的时间、经验和环境生成，可随时调整。</p><div class="preview-stats"><div><b>${p.weekly} 次</b><small>每周安排</small></div><div><b>${p.equipment}</b><small>器材条件</small></div><div><b>${p.experience}</b><small>运动经验</small></div></div><h3>建议从这些动作开始</h3><div class="preview-moves">${recommended.map((n,i)=>`<div><i>0${i+1}</i><span>${n}<small>${i===0?'下肢基础':i===1?'核心稳定':'上肢入门'}</small></span></div>`).join('')}</div><p class="notice">${p.needs.includes('偏好独自训练')?'方案支持独立完成，不含社交或排行要求。':'可以在自己的空间独立完成。'}摄像头识别为可选项，手动跟练始终可用。</p></section>`;
      }
      document.querySelector('#app').innerHTML = `${cardHead('GET STARTED','先了解你的训练偏好','不需要填写姓名、手机号或健康隐私信息。')} ${progress}${stepContent}<div class="onboarding-actions">${onboardingStep>0?'<button data-onboard-prev>上一步</button>':''}${onboardingStep<2?'<button class="primary" data-onboard-next>继续</button>':'<button class="primary" data-onboard-save>保存方案并开始</button>'}</div><button class="text-button" data-nav="home">跳过设置，直接访客体验</button>`;
      return true;
    }
    if (current === 'home') {
      const startOfThisWeek=weekStart(),startOfNextWeek=new Date(startOfThisWeek);startOfNextWeek.setDate(startOfNextWeek.getDate()+7);
      const thisWeekRecords=r.filter(x=>{const d=new Date(x.createdAt);return d>=startOfThisWeek&&d<startOfNextWeek;});
      const count=HomeformCoach.completedSessions(thisWeekRecords),mins=Math.floor(thisWeekRecords.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000);
      markTab('home');
      document.querySelector('#app').innerHTML = `<section class="welcome"><div>${badge('HOMEFORM · DAILY')}<h1>今天练什么</h1><p>按你的时间和状态，安排一套可调整的居家训练。</p></div><div class="home-illustration"><div class="sun"></div><div class="person">${figure}</div><span>轻一点，也算开始</span></div></section>
         <section class="card personal-plan-callout"><div><span class="eyebrow">YOUR PACE</span><h2>${profileIsSaved?`按你的节奏 · ${esc(onboardingDraft.goal)}`:'第一次使用？先设置适合你的训练'}</h2><p class="muted">${profileIsSaved?`${esc(onboardingDraft.experience)} · 每次 ${Number(onboardingDraft.minutes)||10} 分钟 · ${onboardingDraft.needs.slice(0,2).map(esc).join(' / ')}`:'告诉我你的时间、运动经验和居家条件，生成可调整的起步安排。'}</p></div>${link(profileIsSaved?'onboarding':'welcome',profileIsSaved?'调整偏好':'开始设置',true)}</section>
        <div class="section-title home-section-title"><div><span class="eyebrow">QUICK START</span><h2>快速开始</h2></div><button class="text-button" data-nav="train">全部动作　›</button></div><div class="quick-grid">${Object.entries(exercises).map(([k,e])=>exerciseCard(k,e)).join('')}</div>
        <div class="section-title"><div><span class="eyebrow">YOUR WEEK</span><h2>本周进度</h2></div><button class="text-button" data-nav="progress">查看数据　›</button></div><section class="card status-card"><div class="status-top"><div><b>已完成 ${count} 次</b><small>每周目标 ${plan.weekly} 次 · ${plan.goal}</small></div><div class="ring" style="--progress:${Math.min(100,Math.round(count/Math.max(1,plan.weekly)*100))}%"><span>${Math.min(count,plan.weekly)}<small>/${plan.weekly}</small></span></div></div><div class="progress"><span style="width:${Math.min(100,Math.round(count/Math.max(1,plan.weekly)*100))}%"></span></div><div class="stats-inline"><span><b>${mins}</b>本周分钟</span><span><b>${count}</b>训练次数</span><span><b>${plan.minutes}</b>单次目标分钟</span></div></section>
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
      document.querySelector('#app').innerHTML = `${cardHead('PLAN SETTINGS','设置训练偏好','设置你的目标与可投入时间，系统会用它安排每次训练。')}<form id="planForm" class="card preference-form"><label for="goal">训练目标</label><select id="goal">${['建立运动习惯','改善体能','增强力量','放松减压','开始活动','建立习惯','放松舒展'].map(x=>`<option ${x===p.goal?'selected':''}>${x}</option>`).join('')}</select><label for="minutes">每次可投入时间</label><div class="segmented">${[5,10,15,20].map(n=>`<label><input type="radio" name="minutesPick" value="${n}" ${Number(p.minutes)===n?'checked':''}><span>${n} 分钟</span></label>`).join('')}</div><select id="minutes" hidden>${[5,10,15,20].map(n=>`<option ${Number(p.minutes)===n?'selected':''}>${n}</option>`).join('')}</select><label for="weekly">每周训练次数</label><div class="segmented">${[2,3,4,5].map(n=>`<label><input type="radio" name="weeklyPick" value="${n}" ${Number(p.weekly)===n?'checked':''}><span>${n} 次</span></label>`).join('')}</div><select id="weekly" hidden>${[2,3,4,5].map(n=>`<option ${Number(p.weekly)===n?'selected':''}>${n}</option>`).join('')}</select><label for="equipment">器材条件</label><select id="equipment">${['无需器械','瑜伽垫','少量器材'].map(x=>`<option ${x===(p.equipment||'无需器械')?'selected':''}>${x}</option>`).join('')}</select><p class="notice">${window.homeformCloud?.user?'偏好与计划会同步到你的账号。':'登录后可跨设备同步偏好与计划。'}</p><div class="actions">${link('plan','取消') }<button class="primary" type="submit">保存我的计划</button></div></form>`;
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
      document.querySelector('#app').innerHTML = `${link('train','‹ 返回动作列表')}<section class="movement-hero"><div class="movement-art art-${selected}"><img src="assets/character-${selected}.png?v=3" alt="" aria-hidden="true"><i>${e.icon}</i><b>${e.tag}</b></div><div>${badge(e.time)}<h1>${e.name}</h1><p>${e.intro}</p><div class="chip-row">${badge(e.equipment)}${badge('可手动跟练')}<button class="favorite-action" data-favorite="${selected}" aria-pressed="${favorites.includes(selected)}">${favorites.includes(selected)?'♥ 已收藏':'♡ 收藏动作'}</button></div></div></section><div class="movement-columns"><section class="card"><div class="section-title compact"><div><span class="eyebrow">HOW TO</span><h2>动作步骤</h2></div></div>${e.focus.map((x,i)=>`<div class="instruction-row"><span>0${i+1}</span><b>${x}</b></div>`).join('')}</section><section class="card"><span class="eyebrow">MOVE SAFELY</span><h2>练习提醒</h2><ul class="plain-list">${e.errors.map(x=>`<li>${x}</li>`).join('')}</ul><p class="notice">如感到疼痛、头晕或不适，请立刻停止。动作提示仅用于帮助理解，不替代专业指导。</p></section></div><section class="sticky-cta"><div><b>${e.name}</b><small>${e.camera?'手动跟练或摄像头辅助':'手动跟练'} · 可随时暂停</small></div>${link('prepare','开始练习',true)}</section>`;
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
      const cloudUser=window.homeformCloud?.user;
      const count=HomeformCoach.completedSessions(r), mins=Math.floor(r.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000);
      const start=weekDates[0],end=new Date(start);end.setDate(end.getDate()+7);
      const weekRecords=r.filter(x=>{const d=new Date(x.createdAt);return Number.isFinite(d.getTime())&&d>=start&&d<end;});
      const weekCount=weekRecords.length,weekTarget=Math.max(1,Number(plan.weekly)||3),weekRate=Math.min(100,Math.round(weekCount/weekTarget*100));
      const weekByDay=weekDates.map(d=>weekRecords.filter(x=>new Date(x.createdAt).toDateString()===d.toDateString()).length);
      const maxDay=Math.max(1,...weekByDay),todayIndex=(new Date().getDay()+6)%7;
      const weekBars=weekLabel.map((d,i)=>`<span class="mine-day ${weekByDay[i]?'done':''} ${i===todayIndex?'today':''}"><i class="mine-bar"><b style="height:${weekByDay[i]?Math.max(18,Math.round(weekByDay[i]/maxDay*100)):7}%"></b></i><small>${d}</small></span>`).join('');
      const icons={
        history:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
        favorite:'<path d="M20.4 8.8c0 4.1-8.4 10-8.4 10s-8.4-5.9-8.4-10a4.5 4.5 0 0 1 8.4-2.2 4.5 4.5 0 0 1 8.4 2.2Z"/>',
        plan:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 9h16M8 13h3M8 16h7"/>',
        goal:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
        reminder:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
        settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/>',
        export:'<path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3"/>'
      };
      const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
      const tile=(route,name,label)=>`<button class="mine-tile" data-nav="${route}"><span class="mine-tile-icon">${icon(name)}</span><b>${label}</b><i aria-hidden="true">↗</i></button>`;
      const utility=(route,name,label)=>`<button class="mine-utility" data-nav="${route}"><span class="mine-utility-icon">${icon(name)}</span><b>${label}</b><i aria-hidden="true">›</i></button>`;
      document.querySelector('#app').innerHTML = `<div class="mine-page">${cardHead('YOUR SPACE','我的','训练、计划与偏好，都按你的节奏来。')}<section class="profile-card mine-profile"><button type="button" class="mine-avatar" id="editAvatar" aria-label="更换头像"><img src="${window.homeformAvatar?.source()||'assets/coach-male.png?v=3'}" alt=""><i aria-hidden="true">✎</i></button><span class="mine-profile-copy"><small class="mine-profile-kicker">HOMEFORM · 居家训练者</small><b>${cloudUser?esc(cloudUser.email||'已登录账号'):profileIsSaved?'训练方案已就绪':'本机体验'}</b><small>${cloudUser?'训练资料已与云端账号同步':profileIsSaved?`${esc(onboardingDraft.goal)} · ${esc(onboardingDraft.experience)}`:'登录后可在不同设备间同步'}</small></span><button type="button" class="mine-avatar-edit" data-edit-avatar>更换头像</button></section><section class="mine-progress-card"><div class="mine-progress-head"><div><span class="mine-kicker">MY WEEK</span><h2>本周训练</h2></div><button class="mine-open-progress" data-nav="progress" aria-label="查看训练进度">↗</button></div><div class="mine-progress-main"><div class="mine-progress-copy"><small>已完成</small><div><b>${weekCount}</b><span> / ${weekTarget} 次</span></div><p>${weekCount>=weekTarget?'本周目标已达成，继续保持节奏。':weekCount?`再完成 ${weekTarget-weekCount} 次，达成本周目标`:'从 5 分钟开始，也算一次训练'}</p></div><div class="mine-ring" style="--mine-progress:${weekRate}%"><span><b>${weekRate}</b><small>%</small></span></div></div><div class="mine-week-bars" aria-label="周一到周日的训练记录">${weekBars}</div></section><section class="mine-stat-row" aria-label="累计训练数据"><div><small>累计训练</small><b>${count}</b><i>次</i></div><div><small>累计时长</small><b>${mins}</b><i>分钟</i></div><div><small>每周目标</small><b>${plan.weekly}</b><i>次</i></div></section><div class="mine-shortcuts"><button data-nav="progress">训练趋势 <span>↗</span></button><button data-nav="history">全部记录 <span>↗</span></button></div><section class="mine-section"><div class="mine-section-title"><h2>训练工具</h2><span>YOUR ROUTINE</span></div><div class="mine-feature-grid">${tile('history','history','训练记录')}${tile('favorites','favorite','收藏动作')}${tile('plan','plan','我的计划')}${tile('onboarding','goal','目标偏好')}</div></section><section class="mine-section mine-utility-section"><div class="mine-section-title"><h2>偏好与数据</h2><span>${cloudUser?'CLOUD SYNC':'ON DEVICE'}</span></div><div class="mine-utility-list">${utility('reminders','reminder','训练提醒')}${utility('settings','settings','设置与隐私')}${window.homeformUpdates?.row()||''}<button class="mine-utility" id="export"><span class="mine-utility-icon">${icon('export')}</span><b>导出训练数据</b><i aria-hidden="true">↓</i></button>${cloudUser?'<button class="mine-utility" id="cloudSwitchAccount"><span class="mine-utility-icon">⇄</span><b>切换账号</b><i aria-hidden="true">›</i></button><button class="mine-utility" id="cloudDeleteAccount"><span class="mine-utility-icon">×</span><b>删除账号</b><i aria-hidden="true">›</i></button><button class="mine-utility" id="cloudSignout"><span class="mine-utility-icon">↪</span><b>退出账号</b><i aria-hidden="true">›</i></button>':''}</div></section></div>`;
      queueMicrotask(()=>window.homeformUpdates?.onMine());
      return true;
    }
    if (current === 'history') {
      markTab('mine');
      document.querySelector('#app').innerHTML = `${link('mine','‹ 返回我的')} ${cardHead('WORKOUT HISTORY','训练记录',window.homeformCloud?.user?'已保存并同步到账号，可在其他设备继续查看。':'完成后保存；登录账号后可跨设备同步。')}<section class="history-summary">${badge(window.homeformCloud?.user?'云端同步':'本机记录')}<b>${r.length} 次</b><small>累计 ${Math.floor(r.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000)} 分钟</small></section><section class="card list">${r.length?r.slice().reverse().map(x=>`<button class="history-row" data-record="${esc(x.id)}"><span class="history-date"><b>${new Date(x.createdAt).getDate()}</b><small>${new Date(x.createdAt).toLocaleDateString('zh-CN',{month:'short'})}</small></span><span class="session-copy"><b>${esc(exercises[x.exerciseKey]?.name||x.exercise||'徒手深蹲')} · ${x.mode==='manual'?'手动跟练':'摄像头辅助'}</b><small>${new Date(x.createdAt).toLocaleString('zh-CN')} · ${Math.floor((x.elapsedMs||0)/60000)} 分钟</small></span><strong>${x.mode==='manual'?(x.manual||0)+' 次':x.exerciseKey==='plank'?Math.floor((x.holdMs||0)/1000)+' 秒':'查看'}</strong></button>`).join(''):`<div class="empty"><span class="empty-icon">▤</span><b>还没有训练记录</b><small>完成一次练习并保存后，记录会出现在这里。</small>${link('train','去选一个动作',true)}</div>`}</section>`;
      return true;
    }
    if (current === 'settings') {
      markTab('mine');
      const pref=localStorage.getItem('homeform.reminder')==='true';
      const signedIn=!!window.homeformCloud?.user;
      document.querySelector('#app').innerHTML = `${link('mine','‹ 返回我的')} ${cardHead('PREFERENCES','设置与隐私','管理训练语音、计划提醒、摄像头权限与资料同步。')}<section class="card list preference-list"><label class="setting-row"><span><b>训练语音提示</b><small>动作识别时播报开始、计次、纠正与结束状态</small></span><input id="voiceSetting" type="checkbox" ${localStorage.getItem('homeform.voice')!=='false'?'checked':''}></label><button class="menu-row" data-nav="reminders"><span class="menu-icon">◷</span><span><b>训练提醒</b><small>${pref?'已保存提醒偏好':'还未设置提醒'}</small></span><i>设置 ›</i></button><button class="menu-row" data-nav="privacy"><span class="menu-icon">◉</span><span><b>摄像头与隐私</b><small>授权时机、本地处理和数据保存位置</small></span><i>查看 ›</i></button><div class="setting-row"><span><b>${signedIn?'账号训练资料':'本机训练资料'}</b><small>${signedIn?'计划、收藏与记录跟随账号同步':'登录后可在设备间同步计划与记录'}</small></span><div class="inline-actions"><button id="export" class="quiet">导出</button><button id="clearData" class="quiet">清除</button></div></div>${signedIn?`<div class="setting-row"><span><b>云端同步</b><small>${window.homeformCloud.status==='online'?'已连接 · 实时更新':window.homeformCloud.status==='error'?'连接异常 · 本机数据已保留':'正在连接云端'}</small></span><button id="cloudSyncNow" class="quiet">立即同步</button></div>`:''}</section><p class="notice">原型中的动作识别提供基础计次与提示，不代表专业动作评估，也不提供医疗建议。</p>`;
      return true;
    }
    if (current === 'favorites') {
      markTab('mine');
      const items = favorites.filter(k=>exercises[k]);
      document.querySelector('#app').innerHTML = `${link('mine','‹ 返回我的')} ${cardHead('SAVED MOVES','收藏动作','收藏适合自己的动作，之后可以直接开始练习。')}<section class="exercise-grid">${items.length?items.map(k=>exerciseCard(k,exercises[k])).join(''):`<div class="empty"><b>还没有收藏动作</b><small>在动作详情或动作卡片上点收藏，即可放到这里。</small>${link('train','去动作库看看',true)}</div>`}</section>`;
      return true;
    }
    if (current === 'progress') {
      markTab('mine');
      const now = new Date(); now.setHours(12,0,0,0);
      const monday = d => { const x=new Date(d);x.setDate(x.getDate()-((x.getDay()+6)%7));x.setHours(0,0,0,0);return x; };
      const start=monday(now), weeks=[];
      for(let i=3;i>=0;i--){const a=new Date(start);a.setDate(a.getDate()-i*7);const b=new Date(a);b.setDate(b.getDate()+7);const rows=r.filter(x=>{const d=new Date(x.createdAt);return d>=a&&d<b;});weeks.push({label:`${a.getMonth()+1}/${a.getDate()}`,count:HomeformCoach.completedSessions(rows),mins:Math.floor(rows.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000)});}
      const max=Math.max(1,...weeks.map(x=>x.mins));
      document.querySelector('#app').innerHTML = `${link('mine','‹ 返回我的')} ${cardHead('YOUR PROGRESS','训练进度','只用你保存的记录展示趋势；没有记录时不会补造数据。')}<section class="card progress-overview"><div><span class="eyebrow">累计记录</span><b>${r.length} 次</b><small>${Math.floor(r.reduce((n,x)=>n+(x.elapsedMs||0),0)/60000)} 分钟</small></div><div><span class="eyebrow">当前周目标</span><b>${plan.weekly} 次</b><small>每次约 ${plan.minutes} 分钟</small></div></section><section class="card"><div class="row"><div><span class="eyebrow">LAST 4 WEEKS</span><h2>每周训练分钟</h2></div>${link('history','查看明细')}</div><div class="weekly-chart">${weeks.map(w=>`<div class="chart-column"><b>${w.mins}</b><div class="chart-track"><i style="height:${w.mins?Math.max(8,Math.round(w.mins/max*100)):0}%"></i></div><small>${w.label}</small><em>${w.count} 次</em></div>`).join('')}</div><p class="muted small">${window.homeformCloud?.user?'趋势按账号内已保存的训练记录计算，并同步到其他设备。':'登录后可将训练趋势同步到其他设备。'}</p></section><section class="card"><h2>继续保持自己的节奏</h2><p class="muted">休息日也属于计划的一部分。可以按今天状态减少动作或缩短时长。</p>${link('plan','查看本周计划',true)}</section>`;
      return true;
    }
    if (current === 'reminders') {
      markTab('mine');
      const reminder=readLocal('homeform.reminder.v2',{enabled:false,time:'19:00',days:[1,3,5]});
      if(!Array.isArray(reminder.days))reminder.days=[1,3,5];
      document.querySelector('#app').innerHTML = `${link('mine','‹ 返回我的')} ${cardHead('TRAINING REMINDER','训练提醒',`选择自己更容易开始的时间；${window.homeformCloud?.user?'提醒偏好会同步到账号。':'登录后可跨设备同步提醒偏好。'}`)}<section class="card reminder-form"><label class="setting-row"><span><b>启用提醒偏好</b><small>此原型不会在后台推送通知</small></span><input id="reminderSetting" type="checkbox" ${reminder.enabled?'checked':''}></label><label for="reminderTime">提醒时间</label><input id="reminderTime" type="time" value="${reminder.time||'19:00'}"><label>提醒日期</label><div class="reminder-days">${weekLabel.map((d,i)=>`<label class="choice-tile"><input type="checkbox" name="reminderDay" value="${i+1}" ${reminder.days.includes(i+1)?'checked':''}><span>周${d}</span></label>`).join('')}</div><button class="primary wide" id="saveReminder">保存提醒偏好</button><p class="notice">这里只保存你选择的时间和日期，当前网页没有后台推送服务，因此不会在关闭网页后主动提醒。</p></section>`;
      return true;
    }
    if (current === 'privacy') {
      markTab('mine');
      const signedIn=!!window.homeformCloud?.user;
      document.querySelector('#app').innerHTML = `${link('settings','‹ 返回设置')} ${cardHead('PRIVACY & CAMERA','摄像头与隐私','摄像头权限由你决定，拒绝授权也能手动完成训练。')}<section class="card privacy-sections"><article><span class="privacy-icon">◎</span><div><h2>摄像头只在训练时申请</h2><p>只有你点选“摄像头动作识别”后，浏览器才会弹出权限请求；页面进入后台时训练会暂停。</p></div></article><article><span class="privacy-icon">▣</span><div><h2>画面仅在当前设备处理</h2><p>训练画面不会被本应用录制或上传。识别模型通过网络加载，网络不可用时可以切换手动跟练。</p></div></article><article><span class="privacy-icon">▤</span><div><h2>${signedIn?'训练资料随账号同步':'计划与记录保存在本设备'}</h2><p>${signedIn?'计划、偏好、收藏与已保存记录会同步到你的账号，并在其他已登录设备更新。':'登录账号后，计划、偏好、收藏与已保存记录可在设备间同步。'}</p></div></article></section><p><a href="./privacy.html">查看公开隐私说明</a></p><div class="privacy-buttons"><button id="export" class="primary">导出训练数据</button><button id="clearData">清除本地数据</button></div><p class="notice">识别提示仅用于原型体验，不替代专业教练或医疗建议。</p>`;
      return true;
    }
    if (current === 'rest') {
      markTab('train');
      document.querySelector('#app').innerHTML = `${cardHead('RECOVERY','组间休息','暂停识别，休息时间可以按身体感受调整。')}<section class="card rest-card"><div class="rest-ring"><b id="restCountdown">00:30</b><small>建议休息</small></div><p class="muted">喝口水，放松肩颈。下一步继续 ${esc(window.getHomeformExercise?.().name||'本次动作')}。</p><div class="rest-choices"><button data-rest-seconds="15">再加 15 秒</button><button data-rest-seconds="30">再加 30 秒</button></div><div class="actions"><button id="restContinue" class="primary">继续训练</button><button id="restFinish">结束并查看总结</button></div></section>`;
      return true;
    }
    return false;
  };
  function weekButtons(html){return html;}
  window.renderExpanded=render;
  window.homeformExercises=exercises;
  window.getHomeformExercise=()=>exercises[selected]||exercises.squat;
  window.getHomeformExerciseKey=()=>selected;
  window.homeformSyncPlanProfile=p=>{if(p&&typeof p==='object')onboardingDraft={...onboardingDraft,...p};};
  window.homeformShowRest=(seconds=30)=>{
    const app=document.querySelector('#app');if(!app)return;
    clearInterval(restTimer);restRemaining=seconds;
    app.insertAdjacentHTML('beforeend',`<div class="rest-overlay" id="restOverlay" role="dialog" aria-modal="true" aria-labelledby="restTitle"><section class="rest-modal"><span class="eyebrow">RECOVERY</span><h2 id="restTitle">休息一下，恢复呼吸</h2><p class="muted">训练已暂停；次数与时长已保留。你可以延长休息，准备好后再继续。</p><div class="rest-ring"><b id="restCountdown">00:30</b><small>建议休息</small></div><div class="rest-choices"><button data-rest-seconds="15">再加 15 秒</button><button data-rest-seconds="30">再加 30 秒</button></div><div class="actions"><button id="restContinue" class="primary">继续训练</button><button id="restFinish">结束并查看总结</button></div></section></div>`);
    const display=()=>{const el=document.querySelector('#restCountdown');if(el)el.textContent=`${String(Math.floor(restRemaining/60)).padStart(2,'0')}:${String(restRemaining%60).padStart(2,'0')}`;};
    display();restTimer=setInterval(()=>{if(restRemaining>0)restRemaining--;display();if(restRemaining===0){clearInterval(restTimer);restTimer=null;const title=document.querySelector('#restTitle');if(title)title.textContent='休息结束，准备好后继续';}},1000);
  };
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
  window.homeformSetExercise=(key,route='movement')=>{if(!exercises[key])return;selected=key;localStorage.setItem('homeform.selectedExercise',key);location.hash='#'+route;};
  document.addEventListener('click',e=>{
    const fav=e.target.closest('[data-favorite]');if(fav){e.preventDefault();e.stopImmediatePropagation();const key=fav.dataset.favorite;favorites=favorites.includes(key)?favorites.filter(x=>x!==key):[...favorites,key];localStorage.setItem('homeform.favorites.v1',JSON.stringify(favorites));window.dispatchEvent(new HashChangeEvent('hashchange'));return;}
    if(e.target.closest('[data-onboard-next]')||e.target.closest('[data-onboard-prev]')||e.target.closest('[data-onboard-save]')){
      e.preventDefault();e.stopImmediatePropagation();
      const selectedGoal=document.querySelector('[name="profileGoal"]:checked');if(selectedGoal)onboardingDraft.goal=selectedGoal.value;
      const exp=document.querySelector('#profileExperience');if(exp)onboardingDraft.experience=exp.value;
      const needs=[...document.querySelectorAll('[name="profileNeeds"]:checked')].map(x=>x.value);if(document.querySelector('[name="profileNeeds"]'))onboardingDraft.needs=needs;
      if(document.querySelector('#profileMinutes'))onboardingDraft.minutes=Number(document.querySelector('#profileMinutes').value);
      if(document.querySelector('#profileWeekly'))onboardingDraft.weekly=Number(document.querySelector('#profileWeekly').value);
      if(document.querySelector('#profileEquipment'))onboardingDraft.equipment=document.querySelector('#profileEquipment').value;
      if(e.target.closest('[data-onboard-prev]'))onboardingStep=Math.max(0,onboardingStep-1);
      else if(e.target.closest('[data-onboard-next]'))onboardingStep=Math.min(2,onboardingStep+1);
      else {localStorage.setItem('homeform.profile.v1',JSON.stringify(onboardingDraft));const newPlan={goal:onboardingDraft.goal,minutes:onboardingDraft.minutes,weekly:onboardingDraft.weekly,equipment:onboardingDraft.equipment,volumeAdjustment:0};localStorage.setItem('homeform.plan.v2',JSON.stringify(newPlan));window.homeformUpdatePlan?.(newPlan);onboardingStep=0;location.hash='#home';}
      window.dispatchEvent(new HashChangeEvent('hashchange'));return;
    }
    if(e.target.closest('#saveReminder')){e.preventDefault();e.stopImmediatePropagation();const days=[...document.querySelectorAll('[name="reminderDay"]:checked')].map(x=>Number(x.value));localStorage.setItem('homeform.reminder.v2',JSON.stringify({enabled:!!document.querySelector('#reminderSetting')?.checked,time:document.querySelector('#reminderTime')?.value||'19:00',days}));localStorage.setItem('homeform.reminder',String(!!document.querySelector('#reminderSetting')?.checked));window.dispatchEvent(new HashChangeEvent('hashchange'));return;}
    if(e.target.closest('[data-rest-seconds]')){e.preventDefault();e.stopImmediatePropagation();restRemaining+=Number(e.target.closest('[data-rest-seconds]').dataset.restSeconds);const el=document.querySelector('#restCountdown');if(el)el.textContent=`${String(Math.floor(restRemaining/60)).padStart(2,'0')}:${String(restRemaining%60).padStart(2,'0')}`;return;}
    if(e.target.closest('#restContinue')){e.preventDefault();e.stopImmediatePropagation();clearInterval(restTimer);restTimer=null;window.homeformContinueRest?.();return;}
    if(e.target.closest('#restFinish')){e.preventDefault();e.stopImmediatePropagation();clearInterval(restTimer);restTimer=null;window.homeformFinishRest?.();return;}
    const x=e.target.closest('[data-exercise]');if(x){e.preventDefault();e.stopImmediatePropagation();window.homeformCancelCoach?.();window.homeformSetExercise(x.dataset.exercise);return;}
    const d=e.target.closest('[data-day]');if(d){e.preventDefault();e.stopImmediatePropagation();selectedDay=Number(d.dataset.day);localStorage.setItem('homeform.selectedDay',selectedDay);location.hash='#plan';window.dispatchEvent(new HashChangeEvent('hashchange'));return;}
    const c=e.target.closest('[data-category]');if(c){e.preventDefault();e.stopImmediatePropagation();category=c.dataset.category;location.hash='#train';window.dispatchEvent(new HashChangeEvent('hashchange'));return;}
    if(e.target.closest('#clearData')){e.preventDefault();e.stopImmediatePropagation();const message=window.homeformCloud?.user?'确定从你的账号和所有已登录设备删除计划、偏好、收藏与训练记录吗？':'确定清除本设备保存的 HOMEFORM 计划、偏好、收藏与训练记录吗？';if(confirm(message)){['homeform.records.v2','homeform.plan.v2','homeform.profile.v1','homeform.favorites.v1','homeform.voice','homeform.reminder','homeform.reminder.v2','homeform.selectedExercise','homeform.avatar.v1'].forEach(k=>localStorage.removeItem(k));location.hash='#home';window.dispatchEvent(new HashChangeEvent('hashchange'));}return;}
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

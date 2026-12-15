/* The coach owns the daily recommendation; the movement library remains optional. */
(() => {
  const baseRender=window.renderExpanded;
  const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
  const getProfile=()=>read('homeform.profile.v1',{experience:'刚开始',needs:[]});
  const weekDate=day=>{const date=new Date();date.setHours(0,0,0,0);date.setDate(date.getDate()-((date.getDay()+6)%7)+day-1);return date;};
  const modeForToday=()=>{const value=read('homeform.todayMode.v1',null);return value?.date===HomeformCoach.localDate(new Date())?value.mode:'normal';};
  const adjusted=(plan,mode)=>mode==='short'?{...plan,minutes:5}:mode==='easy'?{...plan,minutes:Math.min(Number(plan.minutes)||10,10),volumeAdjustment:-1}:plan;
  const dayPlan=(date,plan)=>HomeformCoach.build(date,adjusted(plan,HomeformCoach.localDate(date)===HomeformCoach.localDate(new Date())?modeForToday():'normal'),getProfile());
  const description=move=>`${move.sets} 组 × ${move.display} · 组间休息 ${move.rest} 秒`;
  const finishedCount=(records,routine)=>routine.moves.filter((_,index)=>HomeformCoach.moveCompleted(records,routine,index)).length;
  const startButton=(source,routine,finished)=>{
    if(finished===routine.moves.length)return '<button class="primary" data-nav="history">查看训练记录</button>';
    const text=finished?'继续跟练':!routine.training?'开始轻量练习':source==='today'?'开始今日训练':'开始这套训练';
    return `<button class="primary" data-coach-start="${source}">${text}</button>`;
  };
  const moveCard=move=>`<article class="coach-move"><span class="coach-move-art"><img src="assets/character-${esc(move.key)}.png" alt="" aria-hidden="true"></span><div class="coach-move-copy"><span class="coach-move-index">${String(move.order).padStart(2,'0')} / 动作</span><b>${esc(move.name)}</b><strong>${esc(description(move))}</strong><small>${esc(move.cue)}</small><small class="coach-alternative">降低难度：${esc(move.alternative)}</small></div><span class="coach-move-arrow" aria-hidden="true">›</span></article>`;
  window.renderExpanded=args=>{
    const done=baseRender(args);
    if(!done)return done;
    const app=document.querySelector('#app');
    if(args.current==='home'){
      const day=dayPlan(new Date(),args.plan);
      const mode=modeForToday();
      const finished=finishedCount(args.records,day);
      const card=`<section class="today-coach"><div class="today-coach-visual"><div class="today-coach-copy"><span class="today-coach-kicker"><i></i>${day.training?'为你排好今日训练':'给身体留一点恢复时间'}</span><h2>${day.training?esc(day.title):'今天是恢复日'}</h2><div class="today-coach-dose"><span><b>${day.minutes}</b><small>分钟</small></span><i></i><span><b>${day.moves.length}</b><small>个动作</small></span></div></div><img class="today-coach-athlete" src="assets/character-${esc(day.moves[0]?.key||'squat')}.png" alt="${esc(day.moves[0]?.name||'居家训练')}动作示意"></div>
        ${day.training?`<div class="coach-options" aria-label="调整今日训练"><button data-coach-mode="normal" aria-pressed="${mode==='normal'}"><i class="choice-dot"></i>正常</button><button data-coach-mode="short" aria-pressed="${mode==='short'}"><i class="choice-dot"></i>5 分钟</button><button data-coach-mode="easy" aria-pressed="${mode==='easy'}"><i class="choice-dot"></i>轻松一点</button></div>`:''}
        <div class="today-coach-actions">${startButton('today',day,finished)}<button class="coach-plan-link" data-nav="plan" aria-label="查看完整训练计划"><span>计划</span><b>›</b></button></div><details class="recommendation-reason"><summary>推荐依据</summary><p>${esc(day.reason)}</p></details></section>
        <section class="home-routine"><div class="section-title"><div><span class="eyebrow">TODAY · ${finished}/${day.moves.length} 已完成</span><h2>动作顺序</h2></div><span class="home-routine-count">${day.moves.length} 项</span></div><div class="home-routine-list">${day.moves.map(move=>`<button class="home-routine-row" data-exercise="${esc(move.key)}"><span class="home-routine-thumb"><img src="assets/character-${esc(move.key)}.png" alt="" aria-hidden="true"></span><span class="home-routine-copy"><b>${esc(move.name)}</b><small>${move.sets} 组 × ${esc(move.display)}</small></span><span class="home-routine-arrow" aria-hidden="true">›</span></button>`).join('')}</div><button class="home-plan-button" data-nav="plan"><span>查看本周计划</span><b>›</b></button></section>`;
      app.querySelector('.welcome')?.insertAdjacentHTML('afterend',card);
    }
    if(args.current==='prepare'){
      const run=window.homeformCoachContext?.(),move=run?.routine.moves[run.index];
      if(move){
        app.querySelector('.page-head')?.insertAdjacentHTML('afterend',`<section class="card coach-prep"><span class="eyebrow">当天训练 · 动作 ${run.index+1} / ${run.routine.moves.length}</span><h2>${esc(move.name)}</h2><strong>${esc(description(move))}</strong><p>${esc(move.cue)}</p><p>降低难度：${esc(move.alternative)}</p><small>${run.index===0?esc(run.routine.warmup):'上一动作已保存，准备好后继续。'} 摄像头可选，手动跟练也能完成本组。</small></section>`);
        const dose=app.querySelector('.prepare-card .stats-inline span');
        if(dose)dose.innerHTML=`<b>${move.sets}</b>组建议`;
      }
    }
    if(args.current==='plan'){
      const chosen=Number(localStorage.getItem('homeform.selectedDay'))||HomeformCoach.weekday(new Date());
      const date=weekDate(chosen),day=dayPlan(date,args.plan),days=HomeformCoach.daysFor(args.plan,getProfile());
      const finished=finishedCount(args.records,day);
      const labels=['一','二','三','四','五','六','日'];
      const strip=labels.map((label,index)=>{const d=weekDate(index+1);return `<button class="week-day ${chosen===index+1?'selected':''}" data-day="${index+1}"><small>周${label}</small><b>${d.getDate()}</b><i>${days.includes(index+1)?'训练':'恢复'}</i></button>`;}).join('');
      app.innerHTML=`<div class="page-head"><span class="eyebrow">HOMEFORM · WEEKLY PLAN</span><h1>本周计划</h1><p class="muted">${args.plan.weekly} 次训练 · ${esc(args.plan.goal)}</p></div><section class="card calendar-card"><div class="row"><h2>一周安排</h2><button data-nav="setup">调整目标 <span aria-hidden="true">↗</span></button></div><div class="week-strip">${strip}</div><div class="day-summary"><div><span class="eyebrow">周${labels[chosen-1]} · ${day.training?'训练日':'恢复日'}</span><h3>${day.training?esc(day.title):'留一点恢复时间'}</h3><p>${day.training?`${day.minutes} 分钟 · ${day.moves.length} 个动作`:'休息也属于计划，可以开始轻量练习。'}</p></div><span class="day-summary-mark" aria-hidden="true">${day.training?'✦':'◌'}</span></div></section><section class="card coach-routine"><div class="routine-heading"><div><span class="eyebrow">${finished} / ${day.moves.length} 已完成</span><h2>${day.training?'今日训练':'轻量活动'}</h2></div><span class="routine-time">${day.minutes}<small>MIN</small></span></div><div class="coach-prep-note"><span aria-hidden="true">↗</span><span>${esc(day.warmup)}</span></div><div class="coach-moves">${day.moves.map(moveCard).join('')}</div><div class="coach-cooldown"><span aria-hidden="true">⌁</span>${esc(day.cooldown)}</div><p class="notice">身体疼痛或明显不适时请停止训练；动作识别仅供参考。</p>${startButton('selected',day,finished)}</section>`;
    }
    return done;
  };
  document.addEventListener('click',event=>{
    const mode=event.target.closest('[data-coach-mode]');
    if(mode){event.preventDefault();event.stopImmediatePropagation();localStorage.setItem('homeform.todayMode.v1',JSON.stringify({date:HomeformCoach.localDate(new Date()),mode:mode.dataset.coachMode}));window.dispatchEvent(new HashChangeEvent('hashchange'));return;}
    const button=event.target.closest('[data-coach-start]');
    if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();
    const chosen=button.dataset.coachStart==='today'?HomeformCoach.weekday(new Date()):Number(localStorage.getItem('homeform.selectedDay'))||HomeformCoach.weekday(new Date());
    const plan=read('homeform.plan.v2',{goal:'开始活动',minutes:10,weekly:3});
    window.homeformStartPlan?.(dayPlan(weekDate(chosen),plan));
  },true);
})();

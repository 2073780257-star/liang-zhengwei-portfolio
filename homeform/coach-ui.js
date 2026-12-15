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
  const moveCard=move=>`<article class="coach-move"><span class="step-num">${String(move.order).padStart(2,'0')}</span><div><b>${esc(move.name)}</b><strong>${esc(description(move))}</strong><small>${esc(move.cue)}</small><small>做起来太难：${esc(move.alternative)}</small></div></article>`;
  window.renderExpanded=args=>{
    const done=baseRender(args);
    if(!done)return done;
    const app=document.querySelector('#app');
    if(args.current==='home'){
      const day=dayPlan(new Date(),args.plan);
      const mode=modeForToday();
      const finished=finishedCount(args.records,day);
      const card=`<section class="card today-coach"><div class="row"><div><span class="eyebrow">今日教练建议</span><h2>${day.training?esc(day.title):'今天是恢复日'}</h2></div><span class="badge">${day.minutes} 分钟 · ${day.moves.length} 个动作</span></div>
        <p>${day.training?esc(day.reason):'今天以恢复为主。想活动时，可以跟练一段轻量练习。'}</p>
        <div class="coach-mini-list">${day.moves.map(m=>`<span>${esc(m.name)} <b>${m.sets}组</b></span>`).join('')}</div>
        <p class="muted">今日已完成 ${finished} / ${day.moves.length} 个动作</p>
        ${day.training?`<div class="coach-options"><button data-coach-mode="normal" aria-pressed="${mode==='normal'}">正常安排</button><button data-coach-mode="short" aria-pressed="${mode==='short'}">只有 5 分钟</button><button data-coach-mode="easy" aria-pressed="${mode==='easy'}">今天有点累</button></div>`:''}
        <div class="actions">${startButton('today',day,finished)}<button data-nav="plan">查看完整安排</button></div></section>`;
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
      app.innerHTML=`<div class="page-head"><h1>本周计划</h1><p class="muted">每周目标 ${args.plan.weekly} 次 · ${esc(args.plan.goal)}</p></div><section class="card calendar-card"><div class="row"><h2>本周安排</h2><button data-nav="setup">调整目标</button></div><div class="week-strip">${strip}</div><div class="day-summary"><div><span class="eyebrow">周${labels[chosen-1]} · ${day.training?'训练日':'恢复日'}</span><h3>${day.training?esc(day.title):'留出恢复时间'}</h3><p>${day.training?esc(day.reason):'如果想活动，可以跟练以下轻量安排。'}</p></div><span class="badge">${day.minutes} 分钟</span></div></section><section class="card coach-routine"><h2>${day.training?'当天训练内容':'可选轻量练习'}</h2><p class="muted">已完成 ${finished} / ${day.moves.length} 个动作</p><p class="muted">热身：${esc(day.warmup)}</p><div class="coach-moves">${day.moves.map(moveCard).join('')}</div><p class="muted">收尾：${esc(day.cooldown)}</p><p class="notice">训练目标可随时调整；身体疼痛或明显不适时应停止。</p>${startButton('selected',day,finished)}</section>`;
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

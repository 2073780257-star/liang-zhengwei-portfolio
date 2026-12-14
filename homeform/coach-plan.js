/* A small, explainable training planner. All recommendations stay on this device. */
(() => {
  const defaults = {2:[2,5],3:[1,3,5],4:[1,3,5,7],5:[1,2,4,6,7]};
  const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
  const localDate = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const weekday = date => (date.getDay()+6)%7+1;
  const completedSessions = records => {
    const routines = new Map();
    let standalone = 0;
    for (const record of records) {
      if (record.demo) continue;
      const coach = record.coach;
      if (!coach) { standalone++; continue; }
      if (!coach.dayDate || !Number.isInteger(coach.totalMoves) || coach.totalMoves < 1) continue;
      if (!Number.isInteger(coach.moveIndex) || coach.moveIndex < 0 || coach.moveIndex >= coach.totalMoves) continue;
      const key = `${coach.dayDate}:${coach.routineId || coach.totalMoves}`;
      const group = routines.get(key) || { date: coach.dayDate, id: coach.routineId, total: coach.totalMoves, moves: new Set() };
      if (coach.setsDone >= coach.move?.sets) group.moves.add(coach.moveIndex);
      routines.set(key, group);
    }
    const completedDays = new Set();
    for (const group of routines.values()) {
      if (group.moves.size === group.total) completedDays.add(group.date);
      if (!group.id || completedDays.has(group.date)) continue;
      const routine = { date:group.date, id:group.id, moves:group.id.split('-').map(key=>({key})) };
      if (routine.moves.every((_, index)=>moveCompleted(records,routine,index))) completedDays.add(group.date);
    }
    return standalone + completedDays.size;
  };
  const moveCompleted = (records, routine, index) => records.some(record => {
    const coach = record.coach;
    return !record.demo && coach?.dayDate === routine.date && coach.moveIndex === index &&
      (coach.routineId ? coach.routineId === routine.id : coach.totalMoves === routine.moves.length) &&
      record.exerciseKey === routine.moves[index].key && coach.setsDone >= coach.move?.sets;
  });
  const daysFor = (plan,profile) => {
    const weekly=clamp(Math.round(Number(plan.weekly)||3),2,5);
    const chosen=Array.isArray(profile.days)?[...new Set(profile.days.map(Number).filter(x=>Number.isInteger(x)&&x>=1&&x<=7))]:[];
    return chosen.length===weekly?chosen.sort((a,b)=>a-b):defaults[weekly];
  };
  const build = (date,plan={},profile={}) => {
    const day=weekday(date),days=daysFor(plan,profile),training=days.includes(day),slot=Math.max(0,days.indexOf(day));
    const minutes=training?clamp(Number(plan.minutes)||10,5,20):5;
    const goal=plan.goal||profile.goal||'建立运动习惯';
    const experience=profile.experience||'刚开始';
    const low=experience==='刚开始'||(profile.needs||[]).includes('希望低强度开始');
    const adjustment=clamp(Number(plan.volumeAdjustment)||0,-1,1);
    const gentle=/放松/.test(goal);
    const baseSets=minutes<=5||gentle?1:minutes>=20&&!low?3:2;
    const sets=minutes<=5?1:clamp(baseSets+adjustment,1,4);
    const baseReps=gentle?6:low?6:experience==='有规律训练'?10:8;
    const rest=low?60:45;
    const variants=/放松/.test(goal)?[['squat','plank','lunge','pushup'],['plank','squat','pushup','lunge']]:/体能/.test(goal)?[['squat','lunge','plank','pushup'],['lunge','squat','pushup','plank']]:/力量/.test(goal)?[['squat','pushup','lunge','plank'],['pushup','lunge','squat','plank']]:[['squat','pushup','plank','lunge'],['lunge','pushup','plank','squat']];
    const order=variants[slot%2].slice(0,minutes<=5?2:minutes<=10?3:4);
    const names={squat:'徒手深蹲',pushup:'跪姿俯卧撑',lunge:'交替弓步',plank:'平板支撑'};
    const cues={squat:'双脚站稳，膝盖朝脚尖方向；按舒适幅度下蹲。',pushup:'双手在肩部附近，身体保持稳定，缓慢推起。',lunge:'左右交替，扶稳也可以；先保证平衡。',plank:'自然呼吸，保持身体稳定；不追求憋到极限。'};
    const alternatives={squat:'扶稳椅背，做幅度更小的半蹲。',pushup:'改用墙面俯卧撑，双手扶墙缓慢屈伸。',lunge:'扶稳椅背，缩小步幅；保持平衡优先。',plank:'膝盖落地，缩短支撑时间。'};
    const moves=order.map((key,index)=>({key,name:names[key],order:index+1,sets,target:key==='plank'?(low?15:experience==='有规律训练'?30:20):key==='lunge'?Math.max(4,baseReps-2)*2:baseReps,unit:key==='plank'?'秒':'次',rest,cue:cues[key],alternative:alternatives[key],display:key==='lunge'?`左右各 ${Math.max(4,baseReps-2)} 次`:key==='plank'?`${low?15:experience==='有规律训练'?30:20} 秒`:`${baseReps} 次`}));
    const reason=`根据“${goal}”、${experience}、每次 ${minutes} 分钟及每周 ${days.length} 次的偏好安排。`;
    return {id:order.join('-'),date:localDate(date),day,training,minutes,goal,experience,reason,moves,rest,slot,title:gentle?'轻量舒展':slot%2?'均衡与稳定':'基础力量与核心',warmup:'原地轻步或肩髋活动 1 分钟，逐渐进入状态。',cooldown:'慢走并自然呼吸 1 分钟；不适时及时停止。'};
  };
  window.HomeformCoach={build,daysFor,localDate,weekday,completedSessions,moveCompleted};
})();

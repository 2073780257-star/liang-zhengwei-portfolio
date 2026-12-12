(function (root) {
  'use strict';
  class SquatCounter {
    constructor() { this.reset(); }
    reset() { this.valid = 0; this.shallow = 0; this.fast = 0; this.events = []; this.rearm(); }
    rearm() { this.phase = 'calibrating'; this.stableSince = null; this.bottom = 180; this.startedAt = 0; this.lastTime = -1; }
    update(knee, time, visible = true) {
      if (!visible || !Number.isFinite(knee)) { this.rearm(); return { state: 'lost' }; }
      if (time <= this.lastTime) return { state: this.phase };
      this.lastTime = time;
      if (this.phase === 'calibrating') {
        if (knee >= 160) { this.stableSince ??= time; if (time - this.stableSince >= 250) this.phase = 'up'; }
        else this.stableSince = null;
        return { state: this.phase };
      }
      if (this.phase === 'up' && knee < 150) { this.phase = 'down'; this.startedAt = time; this.bottom = knee; }
      if (this.phase === 'down') {
        this.bottom = Math.min(this.bottom, knee);
        if (knee > 160) {
          this.phase = 'up';
          if (time - this.startedAt < 450) {
            const event = { kind: 'fast', minAngle: Math.round(this.bottom), atMs: Math.round(time) };
            this.fast++; this.events.push(event); return { state: 'tooFast', event };
          }
          const event = { kind: this.bottom <= 115 ? 'valid' : 'shallow', minAngle: Math.round(this.bottom), atMs: Math.round(time) };
          this[event.kind]++; this.events.push(event); return { state: 'completed', event };
        }
        return { state: this.bottom <= 115 ? 'depthReached' : 'descending' };
      }
      return { state: this.phase };
    }
  }
  function kneeAngle(a, b, c, width, height) {
    const ab = [(a.x - b.x) * width, (a.y - b.y) * height];
    const cb = [(c.x - b.x) * width, (c.y - b.y) * height];
    const m = Math.hypot(...ab) * Math.hypot(...cb);
    return m ? Math.acos(Math.max(-1, Math.min(1, (ab[0] * cb[0] + ab[1] * cb[1]) / m))) * 180 / Math.PI : NaN;
  }
  function kneeAngle3D(a, b, c) {
    const ab = [a.x - b.x, a.y - b.y, a.z - b.z];
    const cb = [c.x - b.x, c.y - b.y, c.z - b.z];
    const dot = ab.reduce((sum, value, index) => sum + value * cb[index], 0);
    const magnitude = Math.hypot(...ab) * Math.hypot(...cb);
    return magnitude ? Math.acos(Math.max(-1, Math.min(1, dot / magnitude))) * 180 / Math.PI : NaN;
  }
  function jointAngle(a, b, c, width, height) { return kneeAngle(a, b, c, width, height); }
  const vis = (p, ids) => ids.every(i => p[i] && (p[i].visibility ?? 0) >= .55 && p[i].x >= 0 && p[i].x <= 1 && p[i].y >= 0 && p[i].y <= 1);
  class MoveRecognizer {
    constructor(move) { this.move = move; this.reset(); }
    reset() { this.reps = 0; this.fast = 0; this.events = []; this.holdMs = 0; this.lastTime = -1; this.phase = 'calibrating'; this.stableSince = null; this.startedAt = 0; this.minAngle = 180; this.activeSide = ''; this.lastLeadSide = ''; this.validSince = null; this.rearm(); }
    rearm() { this.phase = 'calibrating'; this.stableSince = null; this.startedAt = 0; this.minAngle = 180; this.activeSide = ''; this.validSince = null; this.lastTime = -1; }
    lost() { this.rearm(); }
    update(p, width, height, time) {
      if (!p || !width || !height || !Number.isFinite(time)) { this.lost(); return { state: 'lost', reps: this.reps, holdMs: this.holdMs }; }
      if (time <= this.lastTime) return { state: this.phase, reps: this.reps, holdMs: this.holdMs };
      const dt = this.lastTime < 0 ? 0 : Math.min(100, Math.max(0, time - this.lastTime));
      this.lastTime = time;
      if (this.move === 'pushup') return this.pushup(p, width, height, time);
      if (this.move === 'lunge') return this.lunge(p, width, height, time);
      if (this.move === 'plank') return this.plank(p, width, height, time, dt);
      return { state: 'unsupported', reps: this.reps, holdMs: this.holdMs };
    }
    pushup(p, w, h, time) {
      const arms = [[11,13,15,'左'],[12,14,16,'右']].filter(x=>vis(p,x.slice(0,3)));
      if (!arms.length) { this.lost(); return { state:'lost', reps:this.reps, holdMs:this.holdMs }; }
      const [a,b,c,side] = arms.sort((x,y)=>Math.min(p[y[0]].visibility,p[y[1]].visibility,p[y[2]].visibility)-Math.min(p[x[0]].visibility,p[x[1]].visibility,p[x[2]].visibility))[0];
      const angle = jointAngle(p[a],p[b],p[c],w,h);
      if (!Number.isFinite(angle)) return { state:'lost', reps:this.reps, holdMs:this.holdMs };
      const hips=[[11,23,25],[12,24,26]].filter(ids=>vis(p,ids)).map(ids=>jointAngle(p[ids[0]],p[ids[1]],p[ids[2]],w,h)).filter(Number.isFinite);
      const bodyAngle=hips.length?Math.max(...hips):NaN;
      if (this.phase === 'calibrating') {
        if (angle >= 145) { this.stableSince ??= time; if (time-this.stableSince>=250) this.phase='up'; }
        else this.stableSince=null;
        return { state:'calibrating', angle, bodyAngle, reps:this.reps, holdMs:this.holdMs, message:'侧身入镜，先让手臂伸展并稳定支撑。' };
      }
      if (this.phase==='up' && angle<115) { this.phase='down'; this.startedAt=time; this.minAngle=angle; this.activeSide=side; return {state:'descending',angle,bodyAngle,reps:this.reps,holdMs:this.holdMs,message:bodyAngle<140?'保持肩、髋和膝尽量在自然直线上，再慢慢下放。':'慢慢下放，保持身体稳定。'}; }
      if (this.phase==='down') {
        this.minAngle=Math.min(this.minAngle,angle);
        if (angle>145) {
          this.phase='up'; const duration=time-this.startedAt;
          if (duration<450) { this.fast++; this.events.push({kind:'fast',angle:Math.round(this.minAngle),atMs:Math.round(time)}); return {state:'tooFast',angle,bodyAngle,reps:this.reps,holdMs:this.holdMs,message:'动作有些快，试着放慢下放和推起。'}; }
          this.reps++; this.events.push({kind:'rep',angle:Math.round(this.minAngle),atMs:Math.round(time)});
          return {state:'completed',angle,bodyAngle,reps:this.reps,holdMs:this.holdMs,message:bodyAngle<140?`完成第 ${this.reps} 次。注意保持肩、髋和膝自然稳定。`:`完成第 ${this.reps} 次跪姿俯卧撑，保持呼吸。`};
        }
        return {state:'descending',angle,bodyAngle,reps:this.reps,holdMs:this.holdMs,message:this.minAngle<105?'可以平稳推起。':'继续在舒适范围内下放。'};
      }
      return {state:'up',angle,bodyAngle,reps:this.reps,holdMs:this.holdMs,message:'手臂稳定伸展后，开始下一次。'};
    }
    lunge(p, w, h, time) {
      const left=vis(p,[23,25,27]), right=vis(p,[24,26,28]);
      if (!left&&!right) { this.lost(); return {state:'lost',reps:this.reps,holdMs:this.holdMs}; }
      const la=left?jointAngle(p[23],p[25],p[27],w,h):NaN, ra=right?jointAngle(p[24],p[26],p[28],w,h):NaN;
      const vals=[['左',la],['右',ra]].filter(x=>Number.isFinite(x[1]));
      const bent=vals.filter(x=>x[1]<130).sort((a,b)=>a[1]-b[1])[0];
      const standing=vals.length>=1&&vals.every(x=>x[1]>=150);
      if (this.phase==='calibrating') {
        if (standing) {this.stableSince??=time;if(time-this.stableSince>=250)this.phase='up';} else this.stableSince=null;
        return {state:'calibrating',angle:Math.min(...vals.map(x=>x[1])),reps:this.reps,holdMs:this.holdMs,message:'请侧身站稳，双腿与脚踝尽量完整入镜。'};
      }
      if (this.phase==='up'&&bent) {this.phase='down';this.activeSide=bent[0];this.startedAt=time;this.minAngle=bent[1];return {state:'descending',angle:bent[1],reps:this.reps,holdMs:this.holdMs,message:`检测到${bent[0]}腿屈膝，保持平衡并舒适下蹲。`};}
      if(this.phase==='up'&&!bent){const slight=vals.filter(x=>x[1]<145).sort((a,b)=>a[1]-b[1])[0];if(slight)return {state:'shallow',angle:slight[1],reps:this.reps,holdMs:this.holdMs,message:'屈膝幅度较小，保持舒适范围再完成站起；不适时不要勉强。'};}
      if (this.phase==='down') {
        if(bent&&bent[0]===this.activeSide)this.minAngle=Math.min(this.minAngle,bent[1]);
        if(standing){this.phase='up';const duration=time-this.startedAt;if(duration<450){this.fast++;this.events.push({kind:'fast',side:this.activeSide,atMs:Math.round(time)});return {state:'tooFast',angle:this.minAngle,reps:this.reps,holdMs:this.holdMs,message:'弓步节奏较快，请放慢并先站稳。'};}
          this.reps++;const side=this.activeSide;const alternate=this.lastLeadSide&&this.lastLeadSide===side;this.lastLeadSide=side;this.events.push({kind:'rep',side,angle:Math.round(this.minAngle),atMs:Math.round(time)});
          return {state:'completed',angle:this.minAngle,reps:this.reps,holdMs:this.holdMs,message:alternate?`已记录${side}侧一次。下一次可以换另一侧。`:`完成第 ${this.reps} 次交替弓步，注意左右轮换。`};}
        return {state:'descending',angle:bent?.[1]??this.minAngle,reps:this.reps,holdMs:this.holdMs,message:'缓慢回到站立，站稳后换侧。'};
      }
      return {state:'up',angle:Math.min(...vals.map(x=>x[1])),reps:this.reps,holdMs:this.holdMs,message:'站稳后再开始下一侧。'};
    }
    plank(p, w, h, time, dt) {
      const candidates=[[11,23,27,'左'],[12,24,28,'右']].filter(x=>vis(p,x.slice(0,3)));
      if(!candidates.length){this.validSince=null;this.phase='adjust';return {state:'lost',reps:this.reps,holdMs:this.holdMs,message:'请侧身入镜，让肩、髋和脚踝都能看见。'};}
      let best=null;
      for(const [s,hip,a,side] of candidates){const angle=jointAngle(p[s],p[hip],p[a],w,h);const dx=(p[a].x-p[s].x)*w,dy=(p[a].y-p[s].y)*h;const tilt=Math.min(Math.abs(Math.atan2(dy,dx)*180/Math.PI),Math.abs(180-Math.abs(Math.atan2(dy,dx)*180/Math.PI)));if(Number.isFinite(angle)&&(!best||angle>best.angle))best={angle,tilt,side};}
      if(!best)return {state:'lost',reps:this.reps,holdMs:this.holdMs};
      const aligned=best.angle>=150&&best.tilt<=35;
      if(aligned){if(this.phase!=='holding'){this.phase='holding';this.validSince=time;return {state:'holdStart',angle:best.angle,tilt:best.tilt,reps:this.reps,holdMs:this.holdMs,message:'姿势基本稳定，开始计时。保持呼吸，不要勉强。'};}
        this.holdMs+=dt;return {state:'holding',angle:best.angle,tilt:best.tilt,reps:this.reps,holdMs:this.holdMs,message:'姿势稳定，继续自然呼吸。'};}
      const wasHolding=this.phase==='holding';this.phase='adjust';this.validSince=null;
      const message=best.angle<150?'调整髋部，让肩、髋与脚踝尽量保持自然直线。':best.tilt>35?'请把身体转为侧面完整入镜，便于判断支撑姿势。':'调整支撑姿势后继续。';
      return {state:wasHolding?'adjusted':'adjust',angle:best.angle,tilt:best.tilt,reps:this.reps,holdMs:this.holdMs,message};
    }
  }
  const api = { SquatCounter, MoveRecognizer, jointAngle, kneeAngle, kneeAngle3D };
  if (typeof module !== 'undefined') module.exports = api;
  else root.HomefitPose = api;
})(typeof window !== 'undefined' ? window : globalThis);

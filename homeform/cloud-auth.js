/* Optional Supabase Auth + per-user state sync. Camera frames never enter this service. */
(() => {
  const config = window.HOMEFORM_CLOUD_CONFIG || {};
  const configured = /^https:\/\//.test(config.url || '') && !!config.publishableKey;
  const androidApp=navigator.userAgent.includes('HOMEFORMAndroid/')||new URLSearchParams(location.search).get('source')==='android';
  const authRedirect=androidApp?'com.homeform.app://auth-callback':(config.redirectUrl||location.origin+location.pathname);
  const keyPrefix = 'homeform.';
  const state = {configured, client:null, user:null, recovering:false, ready:false, syncReady:false, status:configured?'connecting':'offline', error:'', channel:null, readyPromise:null};
  const local = window.localStorage;
  const nativeGet = Storage.prototype.getItem;
  const nativeSet = Storage.prototype.setItem;
  const nativeRemove = Storage.prototype.removeItem;
  const pendingKey = 'homeform-cloud-pending-v1';
  const ownerKey = 'homeform-cloud-owner-v1';
  let applyingRemote = false;
  let storageHooked = false;
  const writeTimers = new Map();
  let pendingOffline = new Map(),pendingOwner='';
  try{const saved=JSON.parse(nativeGet.call(local,pendingKey)||'null');if(Array.isArray(saved))pendingOffline=new Map(saved);else if(saved&&Array.isArray(saved.entries)){pendingOwner=saved.userId||'';pendingOffline=new Map(saved.entries);}}catch{}
  const persistPending=()=>nativeSet.call(local,pendingKey,JSON.stringify({userId:state.user?.id||pendingOwner,entries:[...pendingOffline]}));
  const cancelPendingTimers=()=>{for(const timer of writeTimers.values())clearTimeout(timer);writeTimers.clear();};
  const emit = (name, detail={}) => window.dispatchEvent(new CustomEvent(name,{detail}));
  const localKeys = () => Object.keys(local).filter(k=>k.startsWith(keyPrefix));
  const unpack = raw => { try { return JSON.parse(raw); } catch { return raw; } };
  const pack = value => typeof value === 'string' ? value : JSON.stringify(value);
  const updateStatus = (status, error='') => {
    state.status=status;state.error=error;
    const label=document.querySelector('#accountAccessLabel');
    const dot=document.querySelector('.account-status');
    const access=document.querySelector('.account-access');
    if(label)label.textContent=state.user?'已登录':'登录';
    if(access){access.dataset.nav=state.user?'mine':'login';access.setAttribute('aria-label',state.user?'查看账号与训练资料':'登录 HOMEFORM');}
    if(dot){dot.dataset.state=status;dot.setAttribute('aria-label',status==='online'?'云端已连接':status==='offline'?'账号服务未连接':status==='error'?'同步异常':'正在连接');}
    emit('homeform:cloud-status',{status,error,user:state.user});
  };
  const storageChanged = (key, value, remove=false) => {
    if(applyingRemote||!state.user||!key.startsWith(keyPrefix))return;
    pendingOffline.set(key,remove?null:value);
    persistPending();
    clearTimeout(writeTimers.get(key));
    const timer=setTimeout(async()=>{
      writeTimers.delete(key);
      try {
        const query=state.client.from('homeform_user_state');
        const result=remove?await query.delete().eq('user_id',state.user.id).eq('data_key',key):await query.upsert({user_id:state.user.id,data_key:key,value:unpack(value),updated_at:new Date().toISOString()},{onConflict:'user_id,data_key'});
        if(result.error)throw result.error;
        pendingOffline.delete(key);
        persistPending();
        updateStatus('online');
      } catch(error) { updateStatus('error',error.message||'云端保存失败'); }
    },280);
    writeTimers.set(key,timer);
  };
  const hookStorage = () => {
    if(storageHooked)return;storageHooked=true;
    Storage.prototype.setItem=function(key,value){nativeSet.call(this,key,value);if(this===local)storageChanged(String(key),String(value),false);};
    Storage.prototype.removeItem=function(key){nativeRemove.call(this,key);if(this===local)storageChanged(String(key),'',true);};
  };
  const applyRow = row => {
    if(pendingOffline.has(row.data_key))return;
    applyingRemote=true;
    try { if(row.eventType==='DELETE') nativeRemove.call(local,row.data_key); else nativeSet.call(local,row.data_key,pack(row.value)); }
    finally { applyingRemote=false; }
  };
  const subscribe = () => {
    if(!state.user||!state.client)return;
    if(state.channel)state.client.removeChannel(state.channel);
    state.channel=state.client.channel(`homeform-state-${state.user.id}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'homeform_user_state',filter:`user_id=eq.${state.user.id}`},payload=>{
        const row=payload.eventType==='DELETE'?{...payload.old,eventType:'DELETE'}:payload.new;
        if(!row?.data_key?.startsWith(keyPrefix))return;
        applyRow(row);updateStatus('online');emit('homeform:cloud-updated',{key:row.data_key});
      }).subscribe(status=>{if(status==='SUBSCRIBED')updateStatus('online');else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')updateStatus('error','实时连接中断，正在等待恢复');});
  };
  const syncAccountInternal = async user => {
    if(!state.client||!user)throw new Error('账号尚未登录');
    const cachedOwner=nativeGet.call(local,ownerKey);
    if((cachedOwner&&cachedOwner!==user.id)||(pendingOwner&&pendingOwner!==user.id)){
      applyingRemote=true;try{localKeys().forEach(key=>nativeRemove.call(local,key));}finally{applyingRemote=false;}
      pendingOffline.clear();
    }
    pendingOwner=user.id;
    persistPending();
    updateStatus('connecting');
    const {data,error}=await state.client.from('homeform_user_state').select('data_key,value,updated_at').eq('user_id',user.id);
    if(error)throw error;
    const localSnapshot=localKeys().map(key=>({user_id:user.id,data_key:key,value:unpack(nativeGet.call(local,key)),updated_at:new Date().toISOString()}));
    if(data.length===0&&localSnapshot.length){
      const result=await state.client.from('homeform_user_state').upsert(localSnapshot,{onConflict:'user_id,data_key'});
      if(result.error)throw result.error;
      pendingOffline.clear();persistPending();
    }else{
      applyingRemote=true;
      try{
        localKeys().forEach(key=>nativeRemove.call(local,key));
        data.forEach(row=>nativeSet.call(local,row.data_key,pack(row.value)));
      }finally{applyingRemote=false;}
      if(pendingOffline.size){
        const pendingBatch=[...pendingOffline];
        const writes=[];
        for(const [data_key,raw] of pendingBatch){
          if(raw===null){const removed=await state.client.from('homeform_user_state').delete().eq('user_id',user.id).eq('data_key',data_key);if(removed.error)throw removed.error;}
          else writes.push({user_id:user.id,data_key,value:unpack(raw),updated_at:new Date().toISOString()});
        }
        if(writes.length){const result=await state.client.from('homeform_user_state').upsert(writes,{onConflict:'user_id,data_key'});if(result.error)throw result.error;}
        for(const [key,raw] of pendingBatch)if(pendingOffline.get(key)===raw)pendingOffline.delete(key);
        persistPending();
      }
    }
    state.user=user;state.ready=true;state.syncReady=true;nativeSet.call(local,ownerKey,user.id);hookStorage();subscribe();updateStatus('online');
    emit('homeform:cloud-updated',{all:true});
    return user;
  };
  let activeSync=null;
  const syncAccount = user => {
    if(activeSync?.userId===user?.id)return activeSync.promise;
    const promise=syncAccountInternal(user);
    activeSync={userId:user?.id,promise};
    promise.then(()=>{if(activeSync?.promise===promise)activeSync=null;},()=>{if(activeSync?.promise===promise)activeSync=null;});
    return promise;
  };
  const init = async () => {
    if(!configured){state.ready=true;updateStatus('offline');return null;}
    if(!window.supabase?.createClient){state.error='账号服务组件加载失败，请检查网络';updateStatus('error',state.error);state.ready=true;return null;}
    state.client=window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
    state.client.auth.onAuthStateChange((event,session)=>{
      if(event==='PASSWORD_RECOVERY'&&session?.user){
        state.recovering=true;state.user=session.user;state.ready=true;
        emit('homeform:password-recovery');return;
      }
      if(event==='SIGNED_OUT'){cancelPendingTimers();applyingRemote=true;try{localKeys().forEach(key=>nativeRemove.call(local,key));nativeRemove.call(local,pendingKey);nativeRemove.call(local,ownerKey);}finally{applyingRemote=false;}pendingOffline.clear();pendingOwner='';state.user=null;state.ready=false;state.syncReady=false;if(state.channel)state.client.removeChannel(state.channel);state.channel=null;updateStatus('offline');emit('homeform:signed-out');return;}
      if(event==='SIGNED_IN'&&session?.user&&!state.recovering){state.user=session.user;setTimeout(()=>syncAccount(session.user).catch(error=>updateStatus('error',error.message||'同步失败')),0);}
    });
    const {data,error}=await state.client.auth.getSession();
    if(error)throw error;
    if(data.session?.user&&!state.recovering){state.user=data.session.user;hookStorage();await syncAccount(data.session.user);}
    else{state.ready=true;updateStatus('offline');}
    return state.user;
  };
  state.readyPromise=Promise.resolve().then(init).catch(error=>{state.ready=true;state.syncReady=false;updateStatus('error',error.message||'账号服务初始化失败');return null;});
  const callAuth = async action => {
    if(!configured||!state.client)throw new Error('账号云服务还未连接');
    if(action==='update-password'){
      if(!state.recovering)throw new Error('请从有效的密码重置邮件进入');
      const password=document.querySelector('#newPassword').value;
      if(password!==document.querySelector('#confirmPassword').value)throw new Error('两次输入的密码不一致');
      const {data,error}=await state.client.auth.updateUser({password});
      if(error)throw error;
      state.recovering=false;state.user=data.user;hookStorage();
      try{await syncAccount(data.user);emit('homeform:signed-in',{user:data.user});}
      catch(syncError){updateStatus('error',syncError.message||'同步失败');emit('homeform:signed-in',{user:data.user,offline:true});}
      return '密码已更新';
    }
    if(action==='signin'){
      const {data,error}=await state.client.auth.signInWithPassword({email:document.querySelector('#loginEmail').value.trim(),password:document.querySelector('#loginPassword').value});
      if(error)throw error;
      state.user=data.user;state.ready=true;hookStorage();
      try{await syncAccount(data.user);emit('homeform:signed-in',{user:data.user});return '登录成功，训练资料已同步';}
      catch(syncError){updateStatus('error',syncError.message||'云端同步暂不可用');emit('homeform:signed-in',{user:data.user,offline:true});return '登录成功，但云端暂未连接。资料保存在本机，联网后可重试同步。';}
    }
    if(action==='signup'){
      const {data,error}=await state.client.auth.signUp({email:document.querySelector('#loginEmail').value.trim(),password:document.querySelector('#loginPassword').value,options:{emailRedirectTo:authRedirect}});
      if(error)throw error;
      if(data.session?.user){state.user=data.session.user;state.ready=true;hookStorage();try{await syncAccount(data.session.user);emit('homeform:signed-in',{user:data.session.user});return '账号已创建并登录';}catch(syncError){updateStatus('error',syncError.message||'云端同步暂不可用');emit('homeform:signed-in',{user:data.session.user,offline:true});return '账号已创建，但云端暂未连接。请稍后重试同步。';}}
      return '验证邮件已发送。请先完成邮箱验证，再返回登录。';
    }
    if(action==='reset'){
      const email=document.querySelector('#loginEmail').value.trim();if(!email)throw new Error('请先填写邮箱地址');
      const {error}=await state.client.auth.resetPasswordForEmail(email,{redirectTo:authRedirect});if(error)throw error;return '密码重置邮件已发送，请查看邮箱';
    }
    throw new Error('未知账号操作');
  };
  const esc = value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  state.renderLogin = (root,message='') => {
    if(state.recovering){
      root.innerHTML='<section class="login-panel"><div class="login-panel-head"><h2>设置新密码</h2><p>请设置至少 8 位的新密码。</p></div><form id="homeformLoginForm" class="login-form"><label for="newPassword">新密码</label><input id="newPassword" type="password" autocomplete="new-password" minlength="8" required><label for="confirmPassword">确认新密码</label><input id="confirmPassword" type="password" autocomplete="new-password" minlength="8" required><button class="login-submit" type="submit" data-auth-action="update-password">更新密码</button></form></section>';
      return;
    }
    const readyText=configured?'邮箱账号 · 云端同步':'还未连接账号云服务';
    const form=configured?`<form id="homeformLoginForm" class="login-form"><label for="loginEmail">邮箱</label><input id="loginEmail" type="email" name="email" autocomplete="email" placeholder="name@example.com" required><label for="loginPassword">密码</label><input id="loginPassword" type="password" name="password" autocomplete="current-password" minlength="8" placeholder="至少 8 位" required><div class="login-actions"><button class="login-submit" type="submit" data-auth-action="signin">登录</button><button class="login-create" type="submit" data-auth-action="signup">创建账号</button></div><button class="login-forgot" type="submit" formnovalidate data-auth-action="reset">忘记密码</button></form>`:`<div class="cloud-setup-note"><span class="cloud-note-icon">↗</span><div><b>账号服务还未连接</b><p>接入云端账号后，才能登录并在手机、电脑间同步计划、偏好与训练记录。</p></div><small>需要绑定 Supabase 项目与数据库策略</small></div>`;
    root.innerHTML=`<section class="login-page"><div class="login-art"><div class="login-orbit orbit-a"></div><div class="login-orbit orbit-b"></div><span class="login-art-mark"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="34.5" cy="10.5" r="5.5"/><path d="M23 17 17 27l8 5-5 10m3-25 9 7 8-3M17 27l-7 6m15-1 9 8"/></svg></span><span class="login-art-label">MOVE · RESET · REPEAT</span><h1>训练，<br>从自己的节奏开始。</h1><div class="login-art-line"><i></i><small>HOME · FORM · FLOW</small></div></div><div class="login-panel"><div class="login-panel-head"><span class="login-eyebrow"><i data-state="${state.status}"></i>${readyText}</span><h2>欢迎回来</h2><p>登录后，你的训练计划与进度会跟着账号同步。</p></div>${state.error&&!message?`<p class="login-message" role="alert">${esc(state.error)}</p>`:''}${message?`<p class="login-message" role="status">${esc(message)}</p>`:''}${form}<p class="login-privacy">摄像头画面只在当前设备处理，不上传。账号同步仅用于训练资料。<a href="./privacy.html">隐私与账号删除</a></p>${!configured?'<button class="login-back" data-nav="home">继续体验本机原型</button>':''}</div></section>`;
  };
  state.signOut=async()=>{
    if(pendingOffline.size&&state.user)await syncAccount(state.user);
    cancelPendingTimers();
    if(state.client&&state.user){const {error}=await state.client.auth.signOut();if(error)throw error;}
    applyingRemote=true;try{localKeys().forEach(key=>nativeRemove.call(local,key));}finally{applyingRemote=false;}
    state.user=null;state.ready=false;state.syncReady=false;pendingOffline.clear();pendingOwner='';nativeRemove.call(local,pendingKey);nativeRemove.call(local,ownerKey);updateStatus('offline');emit('homeform:signed-out');
  };
  state.syncNow=async()=>{if(!state.user)throw new Error('请先登录');await syncAccount(state.user);return '资料已同步';};
  window.homeformCloud=state;
  document.addEventListener('submit',async event=>{
    const form=event.target.closest('#homeformLoginForm');if(!form)return;event.preventDefault();
    const button=event.submitter;const message=form.parentElement.querySelector('.login-message');
    const show=text=>{const target=form.parentElement.querySelector('.login-message')||form.parentElement.insertBefore(document.createElement('p'),form);target.className='login-message';target.setAttribute('role','status');target.textContent=text;};
    try{const value=await callAuth(button?.dataset.authAction||'signin');show(value);}
    catch(error){show(error.message||'登录未成功，请检查网络后重试。');}
  });
  document.addEventListener('click',async event=>{
    const deleteButton=event.target.closest('#cloudDeleteAccount');
    if(deleteButton){
      if(!state.client||!state.user)return;
      if(!window.confirm('永久删除账号及云端训练资料？此操作无法撤销。'))return;
      deleteButton.disabled=true;
      try{
        const {error}=await state.client.functions.invoke('delete-account',{method:'POST'});
        if(error)throw error;
        cancelPendingTimers();
        try{await state.client.auth.signOut({scope:'local'});}catch{}
        applyingRemote=true;
        try{localKeys().forEach(key=>nativeRemove.call(local,key));nativeRemove.call(local,pendingKey);nativeRemove.call(local,ownerKey);}finally{applyingRemote=false;}
        pendingOffline.clear();pendingOwner='';state.user=null;state.ready=false;state.syncReady=false;
        if(state.channel)state.client.removeChannel(state.channel);state.channel=null;
        updateStatus('offline');emit('homeform:signed-out');location.hash='#login';
        window.homeformToast?.('账号已删除');
      }catch{window.homeformToast?.('账号删除未完成，请检查网络或稍后重试');}
      finally{deleteButton.disabled=false;}
      return;
    }
    if(event.target.closest('#cloudSyncNow')){
      try{await state.syncNow();emit('homeform:sync-result',{message:'账号资料已同步'});}
      catch(error){updateStatus('error',error.message||'同步失败');emit('homeform:sync-result',{message:'同步失败，已保留本机数据'});}
      return;
    }
    if(!event.target.closest('#cloudSignout'))return;
    try{await state.signOut();location.hash='#login';}catch(error){window.homeformToast?.(error.message||'退出登录失败');}
  });
  window.addEventListener('online',()=>{if(state.user)state.syncNow().catch(error=>updateStatus('error',error.message||'同步失败'));});
})();

/* Web releases and signed Android releases are checked independently. */
(() => {
  const webVersion = '0.9.5';
  const base = 'https://2073780257-star.github.io/liang-zhengwei-portfolio/homeform/';
  const androidManifest = 'https://raw.githubusercontent.com/2073780257-star/liang-zhengwei-portfolio/main/homeform/android-release.json';
  const androidVersion = navigator.userAgent.match(/HOMEFORMAndroid\/(\d+\.\d+\.\d+)/)?.[1] || null;
  const testBuild = !!androidVersion && !navigator.userAgent.includes('HOMEFORMBuild/release');
  const versionParts = value => /^\d+\.\d+\.\d+$/.test(value || '') ? value.split('.').map(Number) : null;
  const newer = (a,b) => {
    const x=versionParts(a), y=versionParts(b);
    if(!x||!y)return false;
    for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];
    return false;
  };
  const safeApk = url => {
    try {
      const u=new URL(url);
      const release=u.hostname==='github.com' &&
        u.pathname.startsWith('/2073780257-star/liang-zhengwei-portfolio/releases/download/') && /\.apk$/i.test(u.pathname);
      const hosted=u.hostname==='raw.githubusercontent.com' &&
        /^\/2073780257-star\/liang-zhengwei-portfolio\/main\/homeform\/downloads\/HOMEFORM-\d+\.\d+\.\d+\.apk$/.test(u.pathname);
      return u.protocol==='https:' && !u.username && !u.password && !u.port && (release||hosted) ? u.href : null;
    } catch { return null; }
  };
  const androidDownloadPage = (url, version) => {
    const u=new URL(url);
    if(u.hostname!=='raw.githubusercontent.com')return url;
    const page=new URL('../homeform-download.html',base);
    page.searchParams.set('version',version);
    return page.href;
  };
  const row = () => `<button type="button" class="mine-utility" id="checkHomeformUpdates">
    <span class="mine-utility-icon" aria-hidden="true">↻</span>
    <b>检查更新 <small id="homeformUpdateStatus" role="status">网页 ${webVersion}${androidVersion?' · 安卓 '+androidVersion:''}</small></b>
    <i aria-hidden="true">›</i></button>`;
  let running=null, result=null, lastCheck=0;
  const status = text => {
    const el=document.querySelector('#homeformUpdateStatus');
    if(el)el.textContent=text;
  };
  const fetchJson = async url => {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try {
      const response=await fetch(url,{cache:'no-store',signal:controller.signal,credentials:'omit'});
      if(!response.ok)throw new Error('network');
      return await response.json();
    } finally { clearTimeout(timer); }
  };
  const notifyOnce = id => {
    try {
      if(sessionStorage.getItem('homeform-update-notified')===id)return;
      sessionStorage.setItem('homeform-update-notified',id);
    } catch {}
    window.homeformToast?.('发现新版本，可在「我的」中查看更新');
  };
  const check = async (manual=false) => {
    if(running){const found=await running;if(manual&&found)showResult(found);return found;}
    if(!manual && result && Date.now()-lastCheck<60000){status(result.label);return result;}
    status('正在检查更新…');
    running=(async()=>{
      const info=await fetchJson(base+'release-info.json?t='+Date.now());
      if(!versionParts(info.webVersion))throw new Error('invalid');
      const found={web:newer(info.webVersion,webVersion)?info:null,apk:null,androidChecked:!androidVersion};
      {
        try {
          const release=await fetchJson(base+'android-release.json?t='+Date.now())
            .catch(()=>fetchJson(androidManifest+'?t='+Date.now()));
          if(!release||typeof release!=='object')throw new Error('invalid');
          found.androidChecked=true;
          const url=safeApk(release.apkUrl);
          if(url && versionParts(release.version) && !androidVersion){
            found.download={version:release.version,url};
          }
          if(androidVersion && url && versionParts(release.version) &&
              (newer(release.version,androidVersion)||(testBuild&&release.version===androidVersion))){
            found.apk={version:release.version,url,notes:typeof release.notes==='string'?release.notes.slice(0,1200):''};
          }
        } catch { if(androidVersion)found.androidChecked=false; }
      }
      found.label=found.apk?`${testBuild?'可安装正式版':'发现安卓'} ${found.apk.version}`:found.web?`发现网页 ${found.web.webVersion}`:
        !found.androidChecked?'网页已是最新 · 安卓检查失败':androidVersion?'未发现已发布的新版安装包':`网页 ${webVersion} · 已是最新`;
      result=found;lastCheck=Date.now();status(found.label);
      if(found.web||found.apk)notifyOnce([found.web?.webVersion,found.apk?.version].join('|'));
      if(manual)showResult(found);
      return found;
    })().catch(()=>{
      result=null;lastCheck=0;
      status('检查失败，请检查网络后重试');
      if(manual)window.homeformToast?.('检查更新失败，请检查网络');
      return null;
    }).finally(()=>{running=null;});
    return running;
  };
  const showResult = found => {
    const dialog=document.createElement('dialog');
    dialog.className='avatar-dialog update-dialog';
    const title=document.createElement('h2');
    title.textContent=found.apk||found.web?'发现新版本':'检查更新';
    dialog.append(title);
    const detail=document.createElement('p');
    detail.textContent=found.label;
    dialog.append(detail);
    if(found.web?.webNotes?.length){
      const list=document.createElement('ul');
      for(const note of found.web.webNotes.slice(0,8)){const item=document.createElement('li');item.textContent=String(note);list.append(item);}
      dialog.append(list);
    }
    if(found.apk?.notes){
      const notes=document.createElement('p');notes.textContent=found.apk.notes;dialog.append(notes);
    }
    const actions=document.createElement('div');actions.className='avatar-dialog-actions';
    if(found.download){
      const link=document.createElement('a');link.className='primary';link.href=found.download.url;
      link.textContent='下载安卓安装包 '+found.download.version;link.rel='noopener noreferrer';actions.append(link);
    }
    if(found.apk){
      const link=document.createElement('a');link.className='primary';link.href=androidDownloadPage(found.apk.url,found.apk.version);
      link.textContent=testBuild?'下载正式版 APK':'下载安卓安装包';link.rel='noopener noreferrer';actions.append(link);
      if(testBuild){const hint=document.createElement('p');hint.textContent='测试版与正式版是不同应用，安装后请登录原账号同步资料。';dialog.append(hint);}
    }
    if(found.web){
      const reload=document.createElement('button');reload.className='primary';reload.textContent='加载网页新版';
      reload.onclick=()=>{const url=new URL(location.href);url.searchParams.set('_hf_version',found.web.webVersion);location.replace(url.href);};
      actions.append(reload);
    }
    const close=document.createElement('button');close.textContent='关闭';close.onclick=()=>dialog.close();actions.append(close);
    dialog.append(actions);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);dialog.showModal();
  };
  document.addEventListener('click',e=>{if(e.target.closest('#checkHomeformUpdates'))check(true);});
  document.addEventListener('DOMContentLoaded',()=>check(),{once:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
  window.homeformUpdates={row,onMine:()=>check()};
})();

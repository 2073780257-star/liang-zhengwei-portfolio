const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../homeform/update-tools.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(agent, responses) {
  const events={}, dialogs=[], status={textContent:''}, store=new Map();
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.textContent='';}
    append(...children){this.children.push(...children);}
    addEventListener(){}
    showModal(){dialogs.push(this);}
    close(){}
    remove(){}
  }
  const document={
    hidden:false, body:new Element('body'),
    createElement:tag=>new Element(tag),
    querySelector:selector=>selector==='#homeformUpdateStatus'?status:null,
    addEventListener:(name,fn)=>{events[name]=fn;}
  };
  const context={document,navigator:{userAgent:agent},URL,AbortController,setTimeout,clearTimeout,
    sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    location:{href:'https://example.org/homeform/#mine',replace(){}},
    window:{homeformToast(){}},
    fetch:async url=>{
      const data=url.includes('release-info.json')?responses.web:responses.android;
      if(data instanceof Error)throw data;
      return {ok:true,json:async()=>data};
    }};
  vm.runInNewContext(source,context);
  return {events,dialogs,status,context};
}
async function manual(state) {
  state.events.click({target:{closest:()=>true}});
  await tick();await tick();
}
test('reports current web version',async()=>{
  const s=setup('Chrome',{web:{webVersion:'0.9.4'}});
  await manual(s);
  assert.match(s.status.textContent,/已是最新/);
  assert.equal(s.dialogs[0].children[0].textContent,'检查更新');
});
test('offers web reload for a newer version',async()=>{
  const s=setup('Chrome',{web:{webVersion:'0.10.0',webNotes:['新版']}});
  await manual(s);
  assert.match(s.status.textContent,/0\.10\.0/);
  assert.equal(s.dialogs[0].children[0].textContent,'发现新版本');
});
test('offers only repository release APKs to Android',async()=>{
  const s=setup('HOMEFORMAndroid/0.9.1 HOMEFORMBuild/release',{
    web:{webVersion:'0.9.2'},
    android:{version:'0.9.2',apkUrl:'https://github.com/2073780257-star/liang-zhengwei-portfolio/releases/download/homeform-v0.9.2/HOMEFORM-0.9.2.apk'}});
  await manual(s);
  assert.match(s.status.textContent,/安卓 0\.9\.2/);
  const actions=s.dialogs[0].children.find(x=>x.className==='avatar-dialog-actions');
  assert.match(actions.children[0].href,/github\.com\/2073780257-star/);
});
test('rejects APKs outside the project release location',async()=>{
  const s=setup('HOMEFORMAndroid/0.9.1 HOMEFORMBuild/release',{
    web:{webVersion:'0.9.2'},android:{version:'9.0.0',apkUrl:'https://evil.example/a.apk'}});
  await manual(s);
  assert.match(s.status.textContent,/未发现/);
});
test('network errors do not claim the app is current',async()=>{
  const s=setup('Chrome',{web:new Error('offline')});
  await manual(s);
  assert.match(s.status.textContent,/检查失败/);
  assert.equal(s.dialogs.length,0);
});
test('offers the hosted project APK for first installation in a browser',async()=>{
  const url='https://raw.githubusercontent.com/2073780257-star/liang-zhengwei-portfolio/main/homeform/downloads/HOMEFORM-0.9.2.apk';
  const s=setup('Chrome',{web:{webVersion:'0.9.3'},android:{version:'0.9.2',apkUrl:url}});
  await manual(s);
  const actions=s.dialogs[0].children.find(x=>x.className==='avatar-dialog-actions');
  assert.equal(actions.children[0].href,url);
});

test('opens the external download page for a hosted Android update',async()=>{
  const s=setup('HOMEFORMAndroid/0.9.2 HOMEFORMBuild/release',{
    web:{webVersion:'0.9.5'},
    android:{version:'0.9.3',apkUrl:'https://raw.githubusercontent.com/2073780257-star/liang-zhengwei-portfolio/main/homeform/downloads/HOMEFORM-0.9.3.apk'}});
  await manual(s);
  const actions=s.dialogs[0].children.find(x=>x.className==='avatar-dialog-actions');
  assert.equal(actions.children[0].href,'https://2073780257-star.github.io/liang-zhengwei-portfolio/homeform-download.html?version=0.9.3');
});

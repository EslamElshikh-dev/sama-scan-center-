const paths={
  clock:'<circle cx="12" cy="12" r="9.2"/><path d="M12 6v6l4 2"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="3.5"/><path d="m3 6 7.3 5.3a3 3 0 0 0 3.4 0L21 6"/>',
  inbox:'<path d="M3 13 6 5.5A2 2 0 0 1 7.8 4h8.4A2 2 0 0 1 18 5.5l3 7.5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 13h5l1.8 2.5h4.4L16 13h5"/>',
  reply:'<path d="M20 18c0-5-3-9-11-9V5l-6 6 6 6v-4c6 0 8 1 11 5Z"/>',
  open:'<path d="M21.5 9v9.4a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9L11 3a2 2 0 0 1 2 0l8.5 6Z"/><path d="m2.9 9.4 8.1 5a2.1 2.1 0 0 0 2 0l8-5"/>',
  write:'<path d="M13 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-7"/><path d="M9 15.2 10 11 18.5 2.5a2.2 2.2 0 1 1 3 3L13 14l-4 1.2ZM17 4l3 3"/>',
  send:'<path d="M3 10.4 21 3l-6.4 18-3.6-8-8-2.6ZM11 13 21 3"/>',
  outgoing:'<path d="m3 14 2.3-6.2H7m10 0h1.7L21 14v5a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 19v-5Zm0 0h5l1.7 2h4.6L16 14h5M12 11V2m-3.5 3.6L12 2l3.5 3.6"/>',
  draft:'<path d="M5 19V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM14 3v5h5M9 12h6m-6 4h4"/>',
  search:'<circle cx="10.7" cy="10.7" r="7"/><path d="m16 16 5 5"/>',
  filter:'<path d="M4 7h4m4 0h8M4 17h8m4 0h4"/><circle cx="10" cy="7" r="2.2"/><circle cx="14" cy="17" r="2.2"/>',
  star:'<path d="m12 2 3.1 6.5 7 1-5.1 4.9 1.2 7L12 18l-6.2 3.4 1.2-7-5.1-4.9 7-1Z"/>',
  clip:'<path d="M21 12 12.4 20.5a6.1 6.1 0 0 1-8.6-8.6L12.9 3a4.1 4.1 0 0 1 5.8 5.8l-9.3 9.1a2.1 2.1 0 0 1-3-3L15 6.4"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3"/>',
  user:'<circle cx="12" cy="8.1" r="3.6"/><path d="M4.5 20c.4-7.3 14.6-7.3 15 0"/>',
  share:'<path d="M8 9H5a1.3 1.3 0 0 0-1.3 1.3v10A1.3 1.3 0 0 0 5 21.6h14a1.3 1.3 0 0 0 1.3-1.3v-10A1.3 1.3 0 0 0 19 9h-3M12 14V2M7.5 6.5 12 2l4.5 4.5"/>',
  sign:'<path d="M13.5 4H19a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5.5M3 12h13m-5-5 5 5-5 5"/>',
  menu:'<g fill="currentColor" stroke="none"><circle cx="12" cy="4" r="2.15"/><circle cx="12" cy="12" r="2.15"/><circle cx="12" cy="20" r="2.15"/></g>',
  right:'<path d="m9 5 7 7-7 7"/>',
  phone:'<rect x="5" y="1.9" width="14" height="20.2" rx="3.2"/><path d="M10 5h4m-3.2 14h2.4"/>',
  fold:'<path d="M20 13.5V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9m1.7 1.2L19 2l3.3 3.2M19 2v9.5M3 7l7.5 5.3a2 2 0 0 0 2.3 0L15 11"/>',
};
const icon=(n,s=24,w=1.8,cl='')=>'<svg class="sym '+cl+'" aria-hidden="true" viewBox="0 0 24 24" width="'+s+'" height="'+s+'" fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round">'+paths[n]+'</svg>';
Object.assign(paths,{
 bell:'<path d="M18 9a6 6 0 0 0-12 0c0 6-2.7 6.2-2.7 8a1 1 0 0 0 1 1h15.4a1 1 0 0 0 1-1c0-1.8-2.7-2-2.7-8ZM10 21a3 3 0 0 0 4 0M12 2V1"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 reload:'<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
 eye:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 back:'<path d="M3 12h18m-8-8 8 8-8 8"/>',
 check:'<path d="m4 12 5 5 11-11"/>',
})
const $=id=>document.getElementById(id), mount=$("app"),modal=$("modal");
const esc=s=>String(s??"").replace(/[&<>"']/g,k=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[k]));
const phoneIcon='<img class="appicon" src="/mail/icon-192.png" alt="">';
const head=(title,extra='')=>`<header class="line"><button class="simple" data-c="back" aria-label="رجوع">${icon("back")}</button><h2>${title}</h2>${extra}</header>`;
const boxes={inbox:["الوارد","inbox"],outbox:["الصادر","outgoing"],sent:["المرسلة","send"],drafts:["المسودات","draft"]};
const labels={scheduled:"المجدولة",inbox:"البريد الوارد",sent:"الرسائل المرسلة",outbox:"البريد الصادر",drafts:"المسودات"};
const errors={schedule_time:"اختر موعدًا قادمًا خلال سنة بتوقيت الرياض.",schedule_changed:"تغيّرت حالة الرسالة. افتح المجدولة للتأكد قبل أي محاولة أخرى.",queue_full:"وصلت إلى ٣٠ رسالة مجدولة. ألغِ إحداها لإضافة رسالة جديدة.",too_long:"النص أو عدد التنسيقات كبير. اختصر الرسالة قليلًا.",test_wait:"انتظر ٣٠ ثانية قبل اختبار الإشعارات مرة أخرى.",unavailable:"خدمة الإشعارات غير متاحة حاليًا.",push_invalid:"تعذّر ربط الجهاز. افتح الرابط في المتصفح الرئيسي وأعد المحاولة.",subscription_expired:"انتهى اشتراك هذا الجهاز. فعّل الإشعارات مجددًا.",push_failed:"تعذّر إرسال التنبيه التجريبي. أعد المحاولة بعد قليل.",credentials:"تحقق من اسم المستخدم وكلمة المرور.",service:"تعذّر الاتصال بنظام المركز. حاول بعد قليل.",provider:"تعذّر الاتصال بخادم البريد. حاول مجددًا.",blocked:"حدّث الصفحة لفتح جلسة آمنة.",unbound:"هذا الحساب غير مفعّل للبريد.",password:"اختر كلمة مرور جديدة من ١٢ حرفًا على الأقل، بحد أقصى ٧٢ بايت.",different:"تغيّر الحساب المفتوح. سجّل الدخول مجددًا.",offline:"تحقق من اتصال الإنترنت ثم حاول مجددًا.",rate_limit:"وصلت إلى حد المحاولات. حاول بعد ١٥ دقيقة.",large:"الحد الأقصى ٥ مرفقات بإجمالي ٣ ميجابايت.",large_read:"حجم الرسالة كبير. افتحها في تطبيق البريد الأساسي.",folder:"لم يتوفر هذا المجلد لدى مزوّد البريد.",missing:"تغيّرت الرسالة. حدّث القائمة.",address:"أدخل عنوان بريد صحيحًا. افصل العناوين بفاصلة.",invalid:"راجع بيانات الرسالة وحاول مجددًا.",empty:"اكتب موضوعًا أو نصًا للرسالة.",save:"لم نتمكن من حفظ المسودة.",refused:"لم يقبل الخادم الإرسال. تحقّق من العناوين.",uncertain:"لم نتأكد من الإرسال. راجع المرسلة قبل المحاولة مجددًا.",duplicate:"عولج طلب الإرسال مسبقًا. راجع المرسلة أولًا."};
const demo=new URLSearchParams(location.search).get("preview")==="1";
let user=null,folder="inbox",filter="",query="",items=[],before=null,selected=null,version=0,scene="",timer,timeout,install;
let queue=[],draft=null,lastRead=0,seq=0,returnScroll=0,loadedAt=0;
const fmtSize=n=>n>1048576?(n/1048576).toFixed(1)+" م.ب":Math.max(1,Math.ceil(n/1024))+" ك.ب";
const safeError=e=>Object.hasOwn(errors,e.message)?errors[e.message]:"تعذّرت العملية، حاول مرة أخرى.";
const format={};
function when(t,full=false){
 if(!t)return "";
 const d=new Date(t);
 if(full)return (format.full??=new Intl.DateTimeFormat("ar-EG",{dateStyle:"medium",timeStyle:"short"})).format(d);
 if(d.toDateString()===new Date().toDateString())return (format.time??=new Intl.DateTimeFormat("ar-EG",{hour:"numeric",minute:"2-digit"})).format(d);
 if(d.toDateString()===new Date(Date.now()-86400000).toDateString())return "أمس";
 return (format.day??=new Intl.DateTimeFormat("ar-EG",{day:"numeric",month:"short"})).format(d);
}
function msg(note,persist=false){
 clearTimeout(timer);$("toast").textContent=note;$("toast").hidden=!note;
 if(!persist)timer=setTimeout(()=>$("toast").hidden=true,5100);
}
const button=(cmd,label,sym)=>`<button type="button" class="simple" data-c="${cmd}" aria-label="${label}" title="${label}">${icon(sym,23)}</button>`;
function page(name,content){
 scene=name;version++;closePopup();modal.replaceChildren();
 mount.innerHTML=(demo?'<div class="trial">معاينة · لا تُرسل رسائل حقيقية<a href="/mail">تسجيل الدخول</a></div>':'')+content;
 showArrival();
}
// A dismissed sheet only cancels the question. Never forward the same tap
// to a control underneath it, particularly Send or Discard.
let resolveChoice=null,backdropStart=null;
function settleChoice(approved=false){
 const done=resolveChoice;
 resolveChoice=null;
 done?.(approved);
}
function closePopup(approved=false){
 settleChoice(approved);
 backdropStart=null;
 if(modal.open)modal.close();
}
function fitPopup(){
 if(!modal.open)return;
 const v=window.visualViewport;
 modal.style.setProperty("--view-height",(v?.height||innerHeight)+"px");
 modal.style.setProperty("--view-top",(v?.offsetTop||0)+"px");
 modal.style.setProperty("--view-width",(v?.width||innerWidth)+"px");
 modal.style.setProperty("--view-left",(v?.offsetLeft||0)+"px");
}
for(const evt of ["resize","scroll"])window.visualViewport?.addEventListener(evt,fitPopup,{passive:true});
window.addEventListener("resize",fitPopup,{passive:true});
function outside(e){
 const b=modal.getBoundingClientRect();
 return e.target===modal&&(e.clientX<b.left||e.clientX>=b.right||e.clientY<b.top||e.clientY>=b.bottom);
}
modal.addEventListener("pointerdown",e=>{
 backdropStart=e.isPrimary&&e.button===0&&outside(e)?e.pointerId:null;
});
modal.addEventListener("pointercancel",()=>{backdropStart=null});
modal.addEventListener("click",e=>{
 const start=backdropStart;backdropStart=null;
 if(!modal.open||!outside(e)||e.button!==0||(start==null&&"PointerEvent" in window&&e.detail!==0))return;
 e.preventDefault();e.stopPropagation();closePopup();
});
modal.addEventListener("cancel",e=>{e.preventDefault();closePopup()});
modal.addEventListener("close",()=>{if(!modal.open)settleChoice()});
function popup(title,body,kind=""){
 settleChoice();
 backdropStart=null;
 modal.dataset.kind=kind;
 modal.innerHTML=`<div class="line"><h2 id="modalTitle">${esc(title)}</h2>${button("close","إغلاق","close")}</div><div class="dialogContent">${body}</div>`;
 if(!modal.open)modal.showModal();
 fitPopup();
 modal.querySelector('[data-c="close"]').focus({preventScroll:true});
}
function confirmChoice(title,body,action,danger=false){
 popup(title,`<p>${esc(body)}</p><div class="confirmActions"><button type="button" class="sec" data-c="close">رجوع</button><button type="button" class="main ${danger?"destructive":""}" data-c="approveChoice">${esc(action)}</button></div>`,"confirm");
 return new Promise(resolve=>{resolveChoice=resolve});
}
function reset(note=""){
 release();
 cover(false);
 clearTimeout(timeout);user=null;queue=[];selected=null;draft=null;folder="inbox";query="";filter="";items=[];before=null;seq++;lastRead++;msg("");login(note);
}
// The first line unlocks the authenticated UI. The second finishes the
// inbox request. Read across UTF-8 and JSON chunk boundaries, including proxies
// that buffer the whole response. Only the active page holds the result.
async function startupData(response){
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let buffer="";
 async function next(){
   while(!buffer.includes("\n")){
     const {done,value}=await reader.read();
     if(done)throw Error("offline");
     buffer+=decoder.decode(value,{stream:true});
   }
   const end=buffer.indexOf("\n"),line=buffer.slice(0,end);
   buffer=buffer.slice(end+1);
   return JSON.parse(line);
 }
 const first=await next();
 first.inboxRequest=next().catch(()=>({ok:false,code:"offline"})).finally(()=>reader.releaseLock());
 return first;
}
async function api(action,props={},initial=null){
 if(demo)return sample(action,props);
 const prior=user?.scope;
 if(props.inbox&&(!window.ReadableStream||!window.TextDecoder||new URLSearchParams(location.search).has("write")))props.inbox=false;
 const started=initial?.started??performance.now();
 let r,data;
 try{
  const early=initial&&await initial.response;
  r=early?.r||await fetch("/mail/api",{method:"POST",credentials:"same-origin",cache:"no-store",
    headers:{"content-type":"application/json","x-sama-mail":"1"},
    body:JSON.stringify({action,scope:prior,...props}),signal:AbortSignal.timeout(63000)});
  const firstByte=early?.firstByte??performance.now();
  data=r.headers.get("content-type")?.includes("application/x-ndjson")?await startupData(r):await r.json();
  if(data.quick&&action==="me")data.timing={request:Math.round(started),firstByte:Math.round(firstByte)};
 }catch{throw Error(action==="send"?"uncertain":"offline")}
 if(action!=="login"&&action!=="me"&&prior!==user?.scope)throw Error("different");
 if(!r.ok||!data.ok){
  if((r.status===401||["different","unbound"].includes(data.code))&&user&&prior===user.scope) reset("انتهت جلسة البريد. سجّل الدخول مجددًا.");
  throw Error(data.code||"service");
 }
 return data;
}
function addDeveloperCredit(container){
 const template=$("developer-credit");
 if(template)container.append(template.content.cloneNode(true));
}
function login(note=""){
 const change=user?.mustChange, title=change?"اختر كلمة مرور جديدة":"تسجيل الدخول";
 page(change?"change":"login",`<div class="splash">
 <div class="brand">${phoneIcon}<div><h1>سما ميل</h1><small lang="en">SAMA MAIL</small></div></div>
 <div class="panel"><h2>${title}</h2><p>${change?"حسابك مخصّص للبريد. اختر كلمة مرور من ١٢ حرفًا على الأقل.":"افتح بريدك بحسابك في نظام سما سكان."}</p>
 <form id="credentials" autocomplete="on">
 ${change?"":'<label>اسم المستخدم<input name="name" dir="ltr" required maxlength="40" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username"></label>'}
 <label>${change?"كلمة المرور الجديدة":"كلمة المرور"}<span class="pwd"><input type="password" name="password" autocomplete="${change?"new-password":"current-password"}" required maxlength="72" dir="ltr">${button("eye","إظهار كلمة المرور","eye")}</span></label>
 ${change?'<label>تأكيد كلمة المرور<input type="password" name="confirm" dir="ltr" autocomplete="new-password" required></label>':""}
 ${change?"":'<label class="personal"><input type="checkbox" name="remember" value="yes"><span>تذكّرني ١٤ يومًا على جهازي الخاص</span></label>'}
 <div role="alert" class="notice" id="error">${esc(note)}</div>
 <button class="main wide" type="submit">${change?"حفظ ومتابعة":"دخول"} ${icon("sign",22)}</button>
 </form>
 ${change?'<button class="muted" data-c="logout">خروج</button>':'<button data-c="install" class="muted">'+icon("phone",22)+' إضافة إلى الشاشة الرئيسية</button>'}
 </div><div class="signature" id="credits"><span class="center-id"><img src="/sama-scan-icon.png" width="30" height="30" alt=""><span><span class="center-label">مركز</span> سما سكان</span></span></div></div>`);
 addDeveloperCredit($("credits"));
 $("credentials").onsubmit=async event=>{
  event.preventDefault();const f=event.currentTarget,btn=f.querySelector('button[type=submit]');
  if(btn.disabled)return;
  const p=new FormData(f);const pw=p.get("password");
  if(change&&pw!==p.get("confirm")){$("error").textContent="كلمتا المرور غير متطابقتين.";return;}
  btn.disabled=true;btn.textContent="لحظة من فضلك…";$("error").textContent="";
  try{
    if(change){await api("change",{password:pw});reset("تم تغيير كلمة المرور. سجّل الدخول بالكلمة الجديدة.");return}
    const r=await api("login",{inbox:true,quick:true,name:p.get("name").trim(),password:pw,remember:p.get("remember")==="yes"});f.reset();sharedTabs?.postMessage({type:"in",scope:r.profile.scope});enter(r.profile,r);
  }catch(e){if($("error"))$("error").textContent=safeError(e);btn.disabled=false;btn.textContent=change?"حفظ ومتابعة":"دخول"}
 };
}
function enter(p,start={}){
 user=p;clearTimeout(timeout);
 timeout=setTimeout(()=>reset("انتهت جلسة البريد. سجّل الدخول مجددًا."),Math.max(p.expires-Date.now(),0));
 if(p.mustChange){login();return}
 for(const box of ["sent","drafts"]){
   const r=start.folders?.[box];
   if(r)keepView(JSON.stringify([box,"",""]),{folder:box,items:r.items,before:r.before,loadedAt:Date.now()-r.age,scroll:0,scope:p.scope});
 }
 const snapshot=start.cached;
 if(snapshot){
   items=snapshot.items;before=snapshot.before;inboxCount=snapshot.unread;
   loadedAt=Date.now()-snapshot.age;
 }
 if(document.hidden&&!demo)cover(true);
 if(new URLSearchParams(location.search).get("write")==="1"){
   history.replaceState(null,"",demo?"/mail?preview=1":"/mail");
   write();checkBell();return;
 }
 home();
 if(snapshot){list();readAhead()}
 if(start.quick&&start.timing&&!document.hidden&&window.requestAnimationFrame){
   // Time navigation to the first painted inbox, not the splash screen. Piggyback
   // three integer durations on the live refresh; never send message data.
   const ver=version;
   let sent=false;
   const startLive=painted=>{
     if(sent||version!==ver||!current(p.scope))return;
     sent=true;
     const timing=painted&&!document.hidden?{...start.timing,paint:Math.round(performance.now())}:null;
     refresh(false,true,null,timing);
   };
   requestAnimationFrame(()=>requestAnimationFrame(()=>startLive(true)));
   setTimeout(()=>startLive(false),300);
 }else refresh(false,!!snapshot,start.inboxRequest);
 checkBell();
}
// Browser-side summaries never leave tab memory. Clear on every identity change.
const views=new Map(),loading=new Map(),flagging=new Set();
let pendingNew=false,inboxCount=null,validation=0,receipt=0;
const viewKey=()=>JSON.stringify([folder,query,filter]);
const onInbox=()=>folder==="inbox"&&!query&&!filter;
const digits=n=>(format.numbers??=new Intl.NumberFormat("ar-EG")).format(n);
function keepView(key,value){
 views.delete(key);views.set(key,value);
 if(views.size>9)views.delete(views.keys().next().value);
}
// Read-ahead belongs to the current visible tab only. Never put message
// bodies in local storage, the background worker, or a server-side cache.
const texts=new Map(),preparing=new Map(),seenWrites=new Map();
let textEpoch=0,prepareTimer,testStarted=null,measurements=0;
const textKey=(box,id)=>JSON.stringify([user.scope,box,id]);
function clearTexts(){
 textEpoch++;texts.clear();preparing.clear();clearTimeout(prepareTimer);
}
function rememberText(box,m){
 if(document.hidden||!user||demo||m.folder!==box||m.text?.length>90000)return;
 const key=textKey(box,m.id);
 texts.delete(key);
 texts.set(key,{m,until:Date.now()+120000});
 if(texts.size>10)texts.delete(texts.keys().next().value);
}
function readyText(box,id){
 const key=textKey(box,id),entry=texts.get(key);
 if(entry&&entry.until>Date.now()&&!document.hidden&&user.expires>Date.now()&&!document.body.classList.contains("locked"))return entry.m;
 texts.delete(key);return null;
}
function readAhead(index=null){
 clearTimeout(prepareTimer);
 if(demo||!user||!items.length||folder==="outbox"||folder==="scheduled"||document.hidden||navigator.connection?.saveData)return;
 const scope=user.scope,epoch=textEpoch,box=folder;
 prepareTimer=setTimeout(async()=>{
   if(!current(scope)||document.hidden||epoch!==textEpoch||box!==folder||scene!==(index===null?"list":"read")||document.body.classList.contains("locked")||preparing.has(box))return;
   let start=0;
   if(index!==null)start=Math.max(0,index-1);
   else if($("threads")?.scrollTop>0){
     const clip=$("threads").getBoundingClientRect().top;
     start=Math.max(0,Array.from($("threads").querySelectorAll(".row")).findIndex(row=>row.getBoundingClientRect().bottom>clip));
   }
   const ids=items.slice(start,start+6).filter(m=>!readyText(box,m.id)).map(m=>m.id);
   if(!ids.length)return;
   const request=api("prepare",{folder:box,ids});
   preparing.set(box,{ids,request});
   try{
     const r=await request;
     if(!current(scope)||epoch!==textEpoch||document.hidden)return;
     for(const m of r.messages||[])if(ids.includes(m.id))rememberText(box,m);
   }catch{/* An explicit open always has a direct fallback. */}
   finally{if(epoch===textEpoch)preparing.delete(box)}
 },index===null?($("threads")?.scrollTop?65:0):80);
}
// Limit measurements per tab and send only integer durations and fixed
// categories after the browser has had an opportunity to paint the content.
function measure(kind,started,hit){
 if(demo||!user||document.hidden||measurements>=16&&kind!=="receipt")return;
 const scope=user.scope,ver=version;
 const record=()=>{
   if(!current(scope)||ver!==version||document.hidden)return;
   const ms=Math.round(performance.now()-started);
   if(ms<0||ms>120000)return;
   measurements++;
   api("measure",{kind,ms,hit}).catch(()=>{});
 };
 if(kind==="receipt")record();
 else if(window.requestAnimationFrame)requestAnimationFrame(()=>requestAnimationFrame(record));
}
// Only an actual open may mark a prepared row read. Serialize any subsequent
// "mark unread" behind the write and recover the badge if the provider fails.
function markOpened(box,item){
 const scope=user.scope,key=box+":"+item.id;
 if(seenWrites.has(key))return;
 const pending=api("flag",{folder:box,id:item.id,kind:"unread",value:false}).catch(()=>{
   if(!current(scope))return;
   item.unread=true;
   invalidate(box);
   if(folder===box){
     const related=items.find(x=>x.id===item.id);
     if(related)related.unread=true;
     if(selected?.id===item.id)selected.unread=true;
     if(scene==="list"){list();refresh(false,true)}
   }
   if(inboxCount!==null){inboxCount++;badge(inboxCount);updateCount()}
   msg("تعذّر تأكيد القراءة. حدّث البريد للمحاولة مجددًا.");
 }).finally(()=>{if(seenWrites.get(key)===pending)seenWrites.delete(key)});
 seenWrites.set(key,pending);
}
function rememberList(){
 if(!loadedAt||folder==="scheduled"||folder==="outbox"||!$("threads")||items.length>110)return;
 keepView(viewKey(),{folder,items,before,scroll:$("threads").scrollTop,loadedAt,scope:user.scope});
}
function invalidate(box){
 for(const [key,saved] of views)if(saved.folder===box)views.delete(key);
 for(const [key,req] of loading)if(req.folder===box)loading.delete(key);
 if(folder===box)loadedAt=0;
}
function requestList(props,initial,timing){
 const key=JSON.stringify([user.scope,props]);
 const active=loading.get(key);
 if(active)return active.promise;
 const savedKey=viewKey(),scope=user.scope;
 const task=initial?initial.then(r=>{
  if(!current(scope))throw Error("different");
  if(r.code==="credentials")reset("انتهت جلسة البريد. سجّل الدخول مجددًا.");
  if(!r.ok)throw Error(r.code||"provider");
  return r;
 }):api("list",timing?{...props,timing}:props);
 const req={folder:props.folder,promise:task.then(r=>{
  // A slow first page may finish while a different folder is active.
  if(!props.before&&scope===user?.scope&&loading.get(key)===req&&savedKey!==viewKey()&&!views.has(savedKey)){
    keepView(savedKey,{folder:props.folder,items:r.items,before:r.before,unread:r.unread,scroll:0,loadedAt:Date.now()-(r.age||0),scope});
  }
  return r;
 }).finally(()=>{
  if(loading.get(key)===req)loading.delete(key);
 })};
 loading.set(key,req);return req.promise;
}
function switchView(box,search="",only="",force=false){
 if(box!=="scheduled"&&!Object.hasOwn(boxes,box))return;
 const started=performance.now();
 rememberList();seq++;lastRead++;msg("");
 folder=box;query=search;filter=only;
 const saved=views.get(viewKey());
 let recent=saved?.scope===user.scope&&Date.now()-saved.loadedAt<360000?saved:null;
 // A complete, recently loaded mailbox can satisfy flag filters immediately.
 // Never filter a partial page or infer the results of a full-text search.
 if(!recent&&!search&&(only==="unread"||only==="starred")){
   const base=views.get(JSON.stringify([box,"",""]));
   if(base?.scope===user.scope&&!base.before&&Date.now()-base.loadedAt<20000)
     recent={...base,scroll:0,items:base.items.filter(m=>m[only])};
 }
 items=recent?.items||[];before=recent?.before||null;loadedAt=recent?.loadedAt||0;
 home();
 if(recent){
   list();$("threads").scrollTop=force?0:recent.scroll;readAhead();
   measure("folder",started,true);
   if(folder==="inbox"&&inboxCount===null&&recent.unread!=null){
     inboxCount=recent.unread;updateCount();badge(inboxCount);
   }
 }
 if(force||!recent||Date.now()-loadedAt>20000||onInbox()&&pendingNew)refresh(false,!!recent&&!force||onInbox()&&pendingNew,null,null,recent?null:started);
}
function home(){
 const tabs=Object.entries(boxes).map(([f,[label,sym]])=>`<button class="tab ${folder===f?"active":""}" data-c="folder" data-id="${f}" aria-current="${folder===f?"page":"false"}">
 <span>${icon(sym,23,1.85)}${f==="inbox"?'<b id="navCount" hidden></b>':""}</span>${label}${f==="outbox"&&queue.length?" ("+queue.length+")":""}</button>`);
 page("list",`<div class="shell">
 <div class="toparea">
 <div class="apptitle">${phoneIcon}<div class="brandtext">سما ميل<bdi dir="ltr">${esc(user.address)}</bdi></div>
 ${button("refresh","تحديث البريد","reload")}<button type="button" class="simple bellbtn" id="bell" data-c="bell" aria-label="إشعارات البريد">${icon("bell",22)}</button><button data-c="me" class="me" aria-label="حسابي">${icon("user",23,1.85)}</button></div>
 ${folder==="outbox"||folder==="scheduled"?"":`<form class="search" role="search" id="search"><button type="submit" aria-label="بحث">${icon("search",21)}</button><input type="search" name="q" aria-label="بحث في البريد" value="${esc(query)}" maxlength="100" placeholder="ابحث عن رسالة أو مرسل" enterkeyhint="search" autocomplete="off">${button("filter","تصفية البريد","filter")}</form>`}
 </div>
 <div class="heading">
 <div class="titlemail"><h1>${labels[folder]}</h1><span id="count" hidden></span><span class="grow"></span><span id="sync" role="status"></span>
 ${folder==="scheduled"?'':`<button type="button" class="calendarlink" data-c="folder" data-id="scheduled">${icon("clock",16)}المجدولة</button>`}</div>
 <div id="filters"></div></div>
 <div class="pushhint" id="tips" hidden><button data-c="bell">${icon("bell",19)} فعّل تنبيهات البريد الجديد</button><button data-c="skipTip" aria-label="إخفاء الاقتراح">${icon("close",18)}</button></div>
 <div class="mailbody"><div id="pull" hidden>${icon("reload",19)} <span></span></div>
 <div id="threads" class="threads" tabindex="0" aria-label="${labels[folder]}"></div></div>
 <nav class="tabs" aria-label="مجلدات البريد">${tabs.slice(0,2).join("")}
 <button type="button" data-c="write" aria-label="إنشاء رسالة" class="compose"><span>${icon("write",25,2)}</span>إنشاء</button>
 ${tabs.slice(2).join("")}</nav></div>`);
 showBell();showFilters();showStatus();updateCount();pullGesture();
 if($("search")){
  // A focus change on pointer-down can move the search bar before the
  // click on a short screen, especially when the keyboard is still visible.
  $("search").onmousedown=e=>{
    if(e.target.closest("button")&&document.activeElement===$("search").elements.q)e.preventDefault();
  };
  $("search").onsubmit=e=>{
   e.preventDefault();const field=e.currentTarget.elements.q;
   const q=field.value.trim();field.blur();
   if(q===query)refresh();else switchView(folder,q,filter);
  };
  $("search").elements.q.oninput=e=>{if(!e.target.value&&query)switchView(folder,"",filter)};
 }
}
function showFilters(){
 if(folder==="outbox"||folder==="scheduled")return;
 $("filters").innerHTML=`<div class="quick">${[["","الكل",""],["unread","غير مقروء","mail"],["starred","المميّزة","star"]].map(([f,label,sym])=>`<button class="pill" data-c="quick" data-value="${f}" aria-pressed="${filter===f}">${sym?icon(sym,16):""}${label}</button>`).join("")}
 ${query||filter?button("clear","إلغاء التصفية والبحث","close"):""}</div>`;
}
function updateCount(){
 if(!$("count"))return;
 const show=inboxCount>0,n=inboxCount>99?"٩٩+":digits(inboxCount);
 $("count").hidden=!show||folder!=="inbox";
 $("count").textContent=n;
 $("count").setAttribute("aria-label","غير مقروءة "+n);
 $("navCount").hidden=!show||folder==="inbox";
 $("navCount").textContent=n;
}
function showStatus(state=""){
 const field=$("sync");if(!field)return;
 const offline=!navigator.onLine&&!demo;
 if(offline)state="offline";
 field.dataset.state=state;
 if(state==="busy")field.textContent="جارٍ التحديث";
 else if(state==="offline")field.textContent="غير متصل";
 else if(state==="retry")field.innerHTML='<button data-c="refresh">إعادة المحاولة</button>';
 else if(demo)field.textContent=items.length>2?digits(items.length)+" رسائل":"";
 else if(folder==="outbox")field.textContent=queue.length?digits(queue.length)+" في الصادر":"";
 else field.textContent=loadedAt?"آخر تحديث "+when(loadedAt):"";
}
function initial(name){
 const clean=name.trim().replace(/^ال(?=.{2})/u,"");
 const letter=Array.from(clean)[0]?.toUpperCase()||"–";
 const tone=Array.from(clean).reduce((n,c)=>(n*65599+c.codePointAt(0))>>>0,0)%6;
 return `<span aria-hidden="true" class="initial tone${tone}">${esc(letter)}</span>`;
}
function row(m,i){
 const address=folder==="inbox"?m.from?.[0]?.address:m.to?.[0]?.address;
 const name=m.name&&m.name!==address?m.name:address?.split("@")[0]||m.name||(folder==="inbox"?"بدون اسم":"بدون مستلم");
 const s=m.subject||"بدون موضوع",canStar=folder!=="outbox";
 return `<article class="row ${m.unread?"unread":""}">
 <button class="openrow" data-c="open" data-id="${i}">
 ${initial(name)}
 <span class="info"><span class="sender"><bdi>${esc(name)}</bdi><time>${esc(when(m.time))}</time></span>
 <span class="subject"><bdi>${esc(s)}</bdi>${m.attachment?icon("clip",16,1.8,"clip"):""}</span>
 <span class="excerpt" dir="auto">${esc(m.preview||address||"")}</span></span></button>
 ${canStar?`<button class="quickstar ${m.starred?"star":""}" data-c="quickstar" data-id="${i}" aria-pressed="${!!m.starred}" aria-label="تمييز رسالة ${esc(name)}">${icon("star",19)}</button>`:""}</article>`;
}
function empty(text,retry=false){return `<div class="blank"><span>${icon(retry?"reload":boxes[folder][1],35,1.55)}</span><p>${esc(text)}</p>${retry?'<button data-c="refresh">حاول مجددًا</button>':query||filter?'<button data-c="clear">عرض الكل</button>':""}</div>`}
function list(){
 const node=$("threads");if(!node)return;
 updateCount();
 if(folder==="scheduled"){showSchedules(node);return}
 if(folder==="outbox"){
   node.innerHTML=queue.length?queue.map((m,i)=>row({name:m.to,subject:m.subject,preview:m.status,time:m.time,attachment:m.files.length},i)).join(""):empty("لا توجد رسائل قيد الإرسال.");return;
 }
 node.innerHTML=items.length?items.map(row).join("")+(before?'<button data-c="more" class="muted">عرض رسائل أقدم</button>':""):empty((query||filter)?"لا توجد رسائل مطابقة.":"لا توجد رسائل في هذا المجلد.");
}
function skeleton(n){
 return '<div class="skeleton" role="status" aria-label="جارٍ التحميل">'+'<div><i></i><span><b></b><b></b><b></b></span></div>'.repeat(n)+'</div>';
}
async function refresh(more=false,quiet=false,initial=null,timing=null,navStart=null){
 const started=performance.now();
 const node=$("threads");if(!node||!user)return;
 if(folder==="scheduled")return refreshSchedules(node,quiet);
 if(folder==="outbox"){list();showStatus();if(navStart!=null)measure("folder",navStart,true);return}
 if(more&&!before)return;
 if(!more&&(!quiet||!pendingNew)&&node.getAttribute("aria-busy")==="true")return;
 const id=++seq,ver=version;
 const keep=!!(more||items.length||loadedAt);
 const top=mount.querySelector('[data-c="refresh"]');
 node.setAttribute("aria-busy","true");top.classList.add("spin");showStatus("busy");
 if(!keep)node.innerHTML=skeleton(5);
 if(more)node.querySelector('[data-c=more]')?.setAttribute("disabled","");
 try{
   const sync=quiet&&!more&&onInbox()&&!seenWrites.size&&!flagging.size;
   // After a push, only use the monitored page if it already includes the new head.
   const after=sync&&pendingNew?items[0]?.id||"empty":null;
   const r=await requestList({folder,query,filter,before:more?before:null,sync,after},initial,timing);
   if(id!==seq||version!==ver)return;
   if(more&&items.length&&r.items.length&&r.items[0].id.split("-")[0]!==items[0].id.split("-")[0]){
     invalidate(folder);items=[];before=null;return refresh();
   }
   const pos=node.scrollTop;
   // Preserve older pages and the visible row when the refreshed head overlaps.
   const anchor=quiet&&pos>0?Array.from(node.querySelectorAll(".row")).findIndex(x=>x.offsetTop+x.offsetHeight>pos):-1;
   const oldId=items[anchor]?.id;
   const offset=anchor>=0?pos-node.querySelectorAll(".row")[anchor].offsetTop:0;
   const overlap=items.findIndex(m=>m.id===r.items.at(-1)?.id);
   if(more)items=items.concat(r.items);
   else if(quiet&&overlap>=0&&items.length>overlap+1&&r.before&&items.length>22){
     items=r.items.concat(items.slice(overlap+1));
   }else{items=r.items;before=r.before}
   if(more)before=r.before;
   loadedAt=Date.now()-(r.age||0);
   if(folder==="inbox"&&r.unread!=null){inboxCount=r.unread;badge(inboxCount)}
   if(onInbox()&&!more&&(!quiet||!pos)){pendingNew=false;showArrival()}
   list();showStatus();
   if(!more){
     if(navStart!=null)measure("folder",navStart,false);
     else if(onInbox())measure("sync",started,!!r.live);
     readAhead();
   }
   const idx=oldId?items.findIndex(m=>m.id===oldId):-1;
   node.scrollTop=idx>=0?node.querySelectorAll(".row")[idx].offsetTop+offset:quiet||more?pos:0;
 }catch(e){
   if(ver!==version||id!==seq)return;
   showStatus("retry");
   if(keep){if(!quiet||navigator.onLine)msg(safeError(e));node.querySelector('[data-c=more]')?.removeAttribute("disabled")}
   else node.innerHTML=empty(safeError(e),true);
 }finally{
   if(ver===version&&id===seq){node.setAttribute("aria-busy","false");top.classList.remove("spin")}
 }
}
function pullGesture(){
 const node=$("threads"),indicator=$("pull");
 if(folder==="outbox"||folder==="scheduled")return;
 node.addEventListener("scroll",()=>readAhead(),{passive:true});
 let start=null,ready=false;
 const resetPull=()=>{start=null;ready=false;indicator.hidden=true};
 node.addEventListener("touchstart",e=>{
   resetPull();
   if(node.scrollTop<=0&&e.touches.length===1&&node.getAttribute("aria-busy")!=="true")start=e.touches[0];
 },{passive:true});
 node.addEventListener("touchmove",e=>{
   if(!start)return;
   const dy=e.touches[0].clientY-start.clientY,dx=Math.abs(e.touches[0].clientX-start.clientX);
   if(e.touches.length!==1||dy<0||dx>35||node.scrollTop>0)return resetPull();
   ready=dy>75;indicator.hidden=dy<20;
   indicator.classList.toggle("ready",ready);
   indicator.querySelector("span").textContent=ready?"اترك للتحديث":"اسحب للتحديث";
 },{passive:true});
 node.addEventListener("touchend",()=>{if(ready)refresh(false,onInbox());resetPull()});
 node.addEventListener("touchcancel",resetPull);
}
let readingIndex=-1,readingScroll=0;
function back(update=false){
 selected=null;draft=null;lastRead++;
 if(filter)items=items.filter(m=>m[filter]);
 home();list();$("threads").scrollTop=returnScroll;
 if(update||!loadedAt||filter||onInbox()&&pendingNew&&returnScroll===0)refresh(false,true);
}
function navigate(){if(!history.state?.detail)history.pushState({detail:true},"",location.href)}
function leave(update=false,returnReader=false){
 if(pendingNew&&scene==="compose")msg("");
 if(returnReader&&scene==="compose"&&selected){
   draft=null;renderMessage(selected);$("bodytext").scrollTop=readingScroll;navigate();return;
 }
 if(history.state?.detail)history.back();
 back(update);
}
function formatAddress(a=[]){return a.map(t=>t.address).join(", ")}
function steps(i){
 return `<div class="steps">
 <button class="simple" data-c="prev" aria-label="الرسالة السابقة" ${i<=0?"disabled":""}>${icon("right",19)}</button>
 <span>${digits(i+1)} من ${digits(items.length)}</span>
 <button class="simple" data-c="next" aria-label="الرسالة التالية" ${i>=items.length-1?"disabled":""}>${icon("right",19)}</button>
 </div>`;
}
function renderMessage(m){
 const person=m.from[0]?.name||m.from[0]?.address||"بدون اسم";
 page("read",`<div class="reader">
 ${head(boxes[folder][0],steps(readingIndex)+button("star","تمييز الرسالة","star")+button("unread","تحديد كغير مقروءة","mail"))}
 <div class="reading" id="bodytext"><h1 dir="auto">${esc(m.subject||"بدون موضوع")}</h1>
 <div class="who">${initial(person)}<div><bdi>${esc(person)}</bdi>${person!==m.from[0]?.address?`<bdi dir="ltr">${esc(m.from[0]?.address)}</bdi>`:""}<small>${esc(when(m.time,true))}</small></div></div>
 <details class="addresses"><summary>تفاصيل الرسالة</summary>
 ${[["من",m.from],["إلى",m.to],["نسخة",m.cc],["الرد على",m.reply]].filter(([,v])=>v?.length).map(([n,v])=>`<div>${n} <bdi dir="ltr">${esc(formatAddress(v))}</bdi></div>`).join("")}</details>
 <div class="paper" dir="auto">${esc(m.text||"هذه الرسالة بلا نص قابل للعرض.")}</div>
 ${m.shortened?"<p>تم اختصار النص لطوله.</p>":""}
 ${m.files.map(a=>`<button class="file" data-c="download" data-id="${a.index}">${icon("clip",21)}<bdi>${esc(a.name)}</bdi><small>${a.approximate?"≈ ":""}${fmtSize(a.size)}</small>${icon("download",21)}</button>`).join("")}
 </div><footer>${folder==="drafts"?'<button class="main" data-c="edit">متابعة الكتابة</button>':
 `<button data-c="reply" class="main">${icon("reply")}رد</button><button data-c="forward" class="sec">${icon("send",21)}إعادة توجيه</button>`}</footer></div>`);
 starButton(m.starred);
 const node=$("bodytext");
 if(m.rich)window.SamaEditor.paint(node.querySelector(".paper"),m.rich,m.text);
 let touch;
 node.addEventListener("touchstart",e=>{
   touch=e.touches.length===1&&e.touches[0].clientX>35&&e.touches[0].clientX<innerWidth-35?e.touches[0]:null;
 },{passive:true});
 node.addEventListener("touchend",e=>{
   if(!touch||e.touches.length||window.getSelection()?.toString()||node!==$("bodytext"))return;
   const t=e.changedTouches[0],dx=t.clientX-touch.clientX,dy=t.clientY-touch.clientY;
   if(Math.abs(dx)>82&&Math.abs(dy)<40)openRow(readingIndex+(dx>0?1:-1));
 },{passive:true});
}
async function openRow(i){
 const started=performance.now();
 if(scene==="list")returnScroll=$("threads").scrollTop;
 if(folder==="outbox"){
   const q=queue[i];if(!q||q.busy)return msg("جارٍ إرسال الرسالة.");
   popup("رسالة في الصادر",`<p>${esc(q.status)}</p><button class="choice" data-c="editFailed" data-id="${i}">مراجعة الرسالة</button><button class="choice danger" data-c="remove" data-id="${i}">إزالة من الصادر</button>`);return;
 }
 const item=items[i];if(!item)return;
 const id=++lastRead,epoch=textEpoch,loadingText=preparing.get(folder);
 let prepared=readyText(folder,item.id);
 selected=null;readingIndex=i;msg("");navigate();
 page("opening",`<div class="reader">${head(boxes[folder][0],steps(i))}<div class="reading"><h1 dir="auto">${esc(item.subject||"بدون موضوع")}</h1><div id="wait">${skeleton(2)}</div></div></div>`);
 const ver=version;
 try{
   // Revalidate on the tap itself, in parallel with a matching in-flight
   // read-ahead. A fresh read is still authoritative when the batch stalls.
   const joining=!prepared&&loadingText?.ids.includes(item.id);
   const scope=user.scope,box=folder;
   let pending,slow=false;
   if(prepared||joining){
     let timer;
     try{
       pending=joining?loadingText.request.then(()=>readyText(box,item.id),()=>null):Promise.resolve(prepared);
       const [{profile},ready]=await Promise.all([api("me"),joining?Promise.race([pending,new Promise(resolve=>{
         timer=setTimeout(()=>{slow=true;resolve(null)},1350);
       })]):pending]);
       if(id!==lastRead||version!==ver||scope!==user?.scope)return;
       if(profile.scope!==scope||profile.address!==user.address||profile.mustChange){
         reset("تغيّرت جلسة البريد. سجّل الدخول مجددًا.");return;
       }
       if(epoch!==textEpoch||document.hidden||profile.expires<=Date.now())throw Error("offline");
       prepared=ready;
     }finally{clearTimeout(timer)}
   }
   let m;
   if(slow){
     // A late batch can still win. Both paths are read-only, and the single
     // seen flag is applied only after the current tab can display the result.
     const direct=api("read",{folder:box,id:item.id,parts:true,peek:true}).then(r=>({message:r.message}));
     const first=await Promise.race([direct,pending.then(ready=>({ready}))]);
     prepared=first.ready;
     m=first.message||prepared||(await direct).message;
   }else m=prepared||(await api("read",{folder:box,id:item.id,parts:true})).message;
   if(id!==lastRead||version!==ver||scope!==user?.scope)return;
   if(epoch!==textEpoch||document.hidden||user.expires<=Date.now())throw Error("offline");
   if(!prepared)rememberText(box,m);
   if(prepared||slow){
     if(item.unread&&box==="inbox")markOpened(box,item);
     m={...m,starred:item.starred,unread:false};
   }
   if(item.unread&&folder==="inbox"&&inboxCount>0){inboxCount--;badge(inboxCount)}
   for(const [key,saved] of views)if(saved.folder===folder)views.delete(key);
   for(const [key,req] of loading)if(req.folder===folder)loading.delete(key);
   item.unread=m.unread;
   if(flagging.has(folder+":"+m.id))m.starred=item.starred;
   else item.starred=m.starred;
   selected=m;renderMessage(m);measure("read",started,!!prepared);readAhead(i);
 }catch(e){
   if(version===ver&&id===lastRead&&$("wait"))$("wait").innerHTML=`<div class="blank"><p>${esc(safeError(e))}</p><button data-c="retryRead">إعادة المحاولة</button></div>`;
 }
}
function starButton(value){
 const el=mount.querySelector('[data-c="star"]');
 if(el){el.classList.toggle("star",!!value);el.setAttribute("aria-pressed",!!value)}
}
async function flag(kind,index=readingIndex){
 const m=items[index];if(!m)return;
 const box=folder,scope=user.scope,key=box+":"+m.id;
 if(flagging.has(key))return;
 const value=!m[kind];
 const apply=v=>{
   m[kind]=v;
   if(folder!==box)return;
   const idx=items.findIndex(x=>x.id===m.id);
   if(idx!==-1)items[idx][kind]=v;
   if(selected?.id===m.id){selected[kind]=v;if(kind==="starred")starButton(v)}
   const btn=$("threads")?.querySelector('[data-c="quickstar"][data-id="'+idx+'"]');
   if(btn){btn.classList.toggle("star",v);btn.setAttribute("aria-pressed",v)}
 };
 flagging.add(key);
 const ver=version;
 if(kind==="starred")apply(value);
 try{
   if(kind==="unread"&&seenWrites.has(key))await seenWrites.get(key);
   if(scope!==user?.scope)return;
   await api("flag",{folder:box,id:m.id,kind,value});
   if(scope!==user?.scope)return;
   const priorLoad=loadedAt;
   invalidate(box);
   if(kind==="unread"){
    if(!m.unread&&box==="inbox"&&inboxCount!==null){inboxCount++;badge(inboxCount)}
    m.unread=true;
    if(ver===version)leave(true);else if(scene==="list"&&folder===box)refresh(false,true);
   }else{
    apply(value);
    if(folder===box)loadedAt=priorLoad;
    if(scene==="list"&&folder===box&&filter==="starred"&&!value){
      items=items.filter(t=>t.id!==m.id);list();if(!items.length&&before)refresh();
    }
   }
 }catch(e){
   if(scope===user?.scope&&kind==="starred")apply(!value);
   throw e;
 }finally{if(scope===user?.scope)flagging.delete(key)}
}
async function retrieve(m,index){
 const ver=version;const f=await api("file",{folder:m.folder,id:m.id,index,part:m.files.find(f=>f.index===index)?.part});
 if(ver!==version)throw Error("different");
 return {data:f.file,name:f.name,size:Math.floor(f.file.length*3/4)-(f.file.endsWith("==")?2:f.file.endsWith("=")?1:0)};
}
async function download(index){
 const f=await retrieve(selected,index);
 const href=URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data),c=>c.charCodeAt(0))],{type:"application/octet-stream"}));
 const el=document.createElement("a");el.href=href;el.download=f.name;el.click();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
function attachUI(){
 $("files").innerHTML=draft.files.map((f,i)=>`<div class="file">${icon("clip",20)}<bdi>${esc(f.name)}</bdi><small>${fmtSize(f.size)}</small><button class="simple" type="button" data-id="${i}" data-c="detach" aria-label="إزالة الملف">${icon("close",20)}</button></div>`).join("");
}
function readFile(file){return new Promise((resolve,reject)=>{
 const r=new FileReader();r.onerror=()=>reject(Error("invalid"));r.onload=()=>resolve({name:file.name,data:String(r.result).split(",")[1],size:file.size});r.readAsDataURL(file);
})}
function sizeOK(files){if(files.length>5||files.reduce((n,f)=>n+f.size,0)>3145728)throw Error("large")}
// Use a Riyadh wall clock regardless of the phone's locale or timezone.
const riyadhLabel=at=>new Intl.DateTimeFormat("ar-EG",{timeZone:"Asia/Riyadh",weekday:"short",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}).format(at);
const riyadhValue=at=>new Date(at+10800000).toISOString().slice(0,16);
function setScheduleTime(option){
 const slot=$("scheduleTime");
 if(!slot)return;
 if(option==="morning"){
   slot.value=riyadhValue(Date.now()+86400000).slice(0,10)+"T09:00";
 }else slot.value=riyadhValue(Math.ceil((Date.now()+3600000)/60000)*60000);
}
function pickSchedule(){
 if(!draft||draft.busy||draft.loading)return;
 const el=$("letter").elements;
 if(!el.to.value.trim()){el.to.focus();return msg(errors.address)}
 if(!el.subject.value.trim()&&!$("editor").textContent.trim()&&!draft.files.length)return msg(errors.empty);
 const value=draft.job?.at||Math.ceil((Date.now()+3600000)/60000)*60000;
 const now=Date.now();
 popup(draft.job?"تعديل موعد الإرسال":"إرسال لاحقًا",`<form id="scheduleForm">
 <p>بتوقيت الرياض (‎UTC+3‎). ${demo?"هذه معاينة فقط. لن تُرسل الرسالة.":"سيُرسل الخادم الرسالة حتى لو كان جهازك مغلقًا."}</p>
 <div class="times"><button type="button" class="pill" data-c="quickTime" data-when="hour">بعد ساعة</button><button type="button" class="pill" data-c="quickTime" data-when="morning">غدًا ٩ صباحًا</button></div>
 <label for="scheduleTime">التاريخ والوقت</label>
 <input type="datetime-local" id="scheduleTime" dir="ltr" required min="${riyadhValue(now+60000)}" max="${riyadhValue(now+366*86400000)}" value="${riyadhValue(value)}">
 <div class="notice" role="alert" id="timeError"></div>
 <button type="submit" class="main wide">${icon("clock",20)}${draft.job?"حفظ التعديل":"تأكيد الجدولة"}</button></form>`);
 $("scheduleForm").onsubmit=e=>{
   e.preventDefault();
   const at=Date.parse($("scheduleTime").value+":00+03:00");
   if(!Number.isSafeInteger(at)||at<=Date.now()||at>Date.now()+366*86400000){$("timeError").textContent=errors.schedule_time;return}
   closePopup();submit(false,at);
 };
}
const states={
 pending:"بانتظار الموعد",sending:"جارٍ الإرسال",copy:"تم الإرسال. الحفظ قيد المحاولة",filing:"تم الإرسال. جارٍ حفظ النسخة",
 failed:"لم تُرسل. راجع الرسالة والموعد",unknown:"الإرسال غير مؤكّد. راجع المستلم قبل إعادة الإرسال",
 partial:"قَبِل الخادم بعض المستلمين فقط",unfiled:"تم الإرسال وتعذّر حفظ النسخة"
};
function showSchedules(node){
 const actions=(job,i)=>{
   const btn=(cmd,caption,cls="")=>`<button class="pill ${cls}" data-c="${cmd}" data-id="${i}">${caption}</button>`;
   const pending=job.status==="pending";
   const edit=!job.locked&&pending?btn("changeJob","تعديل الرسالة والموعد"):"";
   const retry=job.status==="unfiled"?btn("retryJob","إعادة حفظ النسخة"):"";
   const cancel=["pending","failed","unknown","partial","unfiled"].includes(job.status)?btn("cancelJob",pending?"إلغاء الجدولة":"إزالة","danger"):"";
   return '<div class="jobActions">'+edit+retry+cancel+'</div>';
 };
 node.innerHTML=items.length?'<div class="jobCaption">كل المواعيد بتوقيت الرياض</div>'+items.map((m,i)=>`<article class="job">
  <div class="jobTime">${icon("clock",17)}<time>${esc(riyadhLabel(m.at))}</time></div>
  <h3 dir="auto">${esc(m.locked?"تعذّر فتح الرسالة":m.subject||"بدون موضوع")} ${m.attachment?icon("clip",15):""}</h3>
  <bdi dir="ltr">${esc(m.to)}</bdi>
  <p>${esc(states[m.status])}${m.partial&&m.status!=="partial"?" · بعض المستلمين فقط":""}</p>${actions(m,i)}</article>`).join(""):
  '<div class="blank"><span>'+icon("clock",34)+'</span><p>لا توجد رسائل مجدولة حاليًا.</p><button data-c="write">إنشاء رسالة</button></div>';
}
async function refreshSchedules(node,quiet=false){
 if(node.getAttribute("aria-busy")==="true")return;
 const id=++seq,ver=version;
 node.setAttribute("aria-busy","true");showStatus("busy");
 if(!items.length&&!quiet)node.innerHTML=skeleton(3);
 try{
   const r=await api("scheduledList");
   if(ver!==version||seq!==id)return;
   if(items.length>r.items.length)invalidate("sent");
   items=r.items;loadedAt=Date.now();showSchedules(node);showStatus();
 }catch(e){
   if(ver!==version||seq!==id)return;
   showStatus("retry");
   if(!items.length)node.innerHTML=empty(safeError(e),true);else msg(safeError(e));
 }finally{node.setAttribute("aria-busy","false")}
}
async function handleJob(el,cmd){
 const job=items[Number(el.dataset.id)],ver=version;
 if(!job||folder!=="scheduled"||scene!=="list")return;
 const token={id:job.id,version:job.version};
 el.disabled=true;
 try{
   if(cmd==="changeJob"){
     const r=await api("scheduledRead",token);if(version!==ver)return;
     return write("resume",{...r.letter,job:{...token,at:r.at}});
   }
   const cancel=cmd==="cancelJob";
   if(cancel){
     const pending=job.status==="pending";
     const accepted=await confirmChoice(pending?"إلغاء الجدولة":"إزالة السجل",
       pending?"هل تريد إلغاء إرسال هذه الرسالة في موعدها المحدد؟":"إزالة السجل لا تسحب البريد المُرسل.",
       pending?"إلغاء الجدولة":"إزالة السجل",true);
     if(!accepted||version!==ver)return;
   }
   await api(cancel?"cancelSchedule":"retryCopy",token);
   if(version!==ver)return;
   switchView("scheduled","","",true);msg(cancel?(job.status==="pending"?"تم إلغاء الجدولة.":"تمت إزالة السجل."):"ستُحفظ نسخة فقط دون تكرار الإرسال.");
 }catch(e){
   if(version===ver){msg(safeError(e));refresh(false,true)}
 }finally{el.disabled=false}
}
const demoQueue=new Map();
function sampleSchedule(action,p){
 if(action==="scheduledList")return {items:[...demoQueue.values()].map(({job})=>job).sort((a,b)=>a.at-b.at)};
 const key=p.id||p.key,old=demoQueue.get(key);
 if(action==="schedule"||action==="reschedule"){
   demoQueue.set(key,{job:{id:key,version:(p.version||0)+1,at:p.at,status:"pending",to:p.to,subject:p.subject,attachment:!!p.files.length},letter:p});
   return {id:key};
 }
 if(action==="scheduledRead")return {letter:old.letter,at:old.job.at};
 demoQueue.delete(key);return {};
}

async function write(mode="new",failed=null){
 const m=selected,edit=mode==="edit",answer=mode==="reply",forward=mode==="forward";
 if(scene==="list")returnScroll=$("threads")?.scrollTop||0;
 if(scene==="read")readingScroll=$("bodytext").scrollTop;
 const d=failed?{...failed,files:[...failed.files]}:{to:"",cc:"",subject:"",text:"",files:[]};
 if(edit||forward||answer){
   d.to=edit?formatAddress(m.to):answer?formatAddress(folder==="sent"?m.to:m.reply?.length?m.reply:m.from):"";
   d.cc=edit?formatAddress(m.cc):"";
   d.subject=(answer&&!/^re:/i.test(m.subject)?"Re: ":forward?"Fwd: ":"")+m.subject;
   if(answer)d.inReplyTo=m.mid;
   if(edit){d.draftId=m.id;d.text=m.text;d.rich=m.rich;if(m.shortened)throw Error("large_read")}
   if(forward)d.text="\n\n—— رسالة مُعاد توجيهها ——\nمن "+formatAddress(m.from)+"\n"+m.subject+"\n\n"+m.text;
   if(!answer&&m.files.length){
     sizeOK(m.files.filter(f=>!f.approximate));if(m.files.length>5)throw Error("large");msg("جارٍ تحميل المرفقات…");
     for(const f of m.files){d.files.push(await retrieve(m,f.index));sizeOK(d.files)}msg("");
   }
 }
 if(!user)return;
 msg("");draft=d;d.busy=false;navigate();
 page("compose",`<div class="reader">${head(d.job?"تعديل الرسالة المجدولة":edit?"تعديل المسودة":answer?"رد على رسالة":forward?"إعادة توجيه":"إنشاء رسالة",button("attach","إرفاق ملف","clip"))}
 <form id="letter"><div class="writing">
 <div class="senderlabel">من <bdi dir="ltr">${esc(user.address)}</bdi></div>
 <label class="field">إلى<input inputmode="email" autocomplete="off" name="to" dir="ltr" maxlength="700" aria-label="إلى" value="${esc(d.to)}" autocapitalize="off" spellcheck="false"><button type="button" class="flat" data-c="cc">نسخة</button></label>
 <label class="field" id="cc" ${d.cc?"":"hidden"}>نسخة<input inputmode="email" name="cc" dir="ltr" autocomplete="off" value="${esc(d.cc)}" maxlength="700" autocapitalize="off"></label>
 <label class="field"><input name="subject" placeholder="الموضوع" aria-label="الموضوع" maxlength="250" value="${esc(d.subject)}" dir="auto"></label>
 <input id="pick" type="file" hidden multiple>
 <div id="files"></div>
 ${d.job?`<div class="scheduleNote">الموعد الحالي ${esc(riyadhLabel(d.job.at))} بتوقيت الرياض. يظل الموعد ساريًا حتى تحفظ التعديل.</div>`:""}
 ${window.SamaEditor.toolbar()}
 <div id="editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="نص الرسالة" data-placeholder="اكتب رسالتك هنا…" dir="auto" spellcheck="true"></div>
 <small>حتى ٥ مرفقات بإجمالي ٣ ميجابايت</small></div>
 <footer class="composeActions">${d.job?`<button type="button" class="main" data-c="schedule">${icon("clock",19)}تعديل الموعد وحفظ الرسالة</button>`:`<button type="submit" class="main">${icon("send",19)}إرسال</button><button type="button" class="sec" data-c="schedule">${icon("clock",19)}جدولة</button><button type="button" class="sec" data-c="save">${icon("draft",19)}حفظ مسودة</button>`}</footer></form></div>`);
 window.SamaEditor.mount($("editor"),d);
 attachUI();
 $("pick").onchange=async ev=>{
   const files=Array.from(ev.currentTarget.files);ev.currentTarget.value="";
   try{
    sizeOK([...d.files,...files]);d.loading=true;const addition=await Promise.all(files.map(readFile));
    if(draft===d){d.files.push(...addition);attachUI()}
   }catch(e){msg(safeError(e))}finally{d.loading=false}
 };
 $("letter").onsubmit=e=>{e.preventDefault();if(d.job)pickSchedule();else submit(false)};
}
function finished(){
 invalidate("sent");invalidate("drafts");
 if(scene!=="list")return;
 const b=mount.querySelector('[data-id="outbox"]');
 if(b&&b.lastChild?.nodeType===3)b.lastChild.nodeValue=boxes.outbox[0]+(queue.length?" ("+queue.length+")":"");
 if(folder==="outbox"){list();showStatus()}
 else if(folder==="sent"||folder==="drafts"){
   // Supersede any older request, even when the folder is still busy.
   seq++;$("threads").removeAttribute("aria-busy");refresh(false,true);
 }
}
async function submit(save,at=null){
 const d=draft;if(!d||d.busy||d.loading)return;
 try{Object.assign(d,Object.fromEntries(new FormData($("letter"))),window.SamaEditor.read($("editor")))}
 catch(e){return msg(safeError(e))}
 if(d.job&&!at)return pickSchedule();
 if(!save&&!d.to.trim())return msg(errors.address);
 if(!d.text.trim()&&!d.subject.trim()&&!d.files.length)return msg(errors.empty);
 if(!demo&&!navigator.onLine)return msg("أنت غير متصل. اترك الرسالة مفتوحة وأعد المحاولة بعد عودة الاتصال.");
 if(demo&&!save&&!at)return msg("المعاينة للعرض فقط. سجّل الدخول لإرسال بريد حقيقي.");
 if(!save&&!d.subject.trim()){
   const accepted=await confirmChoice("رسالة بدون موضوع",at?"هل تريد جدولة الرسالة بدون كتابة موضوع؟":"هل تريد إرسال الرسالة بدون كتابة موضوع؟",at?"جدولة":"إرسال");
   if(!accepted||draft!==d||d.busy)return;
 }
 d.busy=true;const scope=user.scope;
 const payload={to:d.to,cc:d.cc,subject:d.subject,text:d.text,rich:d.rich,files:d.files,draftId:d.draftId,inReplyTo:d.inReplyTo,key:crypto.randomUUID()};
 if(at){
   d.scheduleKey??=crypto.randomUUID();
   const job=d.job;
   try{
     msg("جارٍ حفظ الموعد…");
     await api(job?"reschedule":"schedule",{...payload,key:d.scheduleKey,id:job?.id,version:job?.version,at});
     if(draft!==d||user?.scope!==scope)return;
     if(history.state?.detail)history.back();
     draft=null;selected=null;switchView("scheduled","","",true);
     msg((demo?"معاينة فقط · ":"")+"تمت الجدولة ليوم "+riyadhLabel(at)+" بتوقيت الرياض.");
   }catch(e){
     if(draft===d)msg(["offline","service","provider"].includes(e.message)?"تعذّر تأكيد الجدولة. راجع المجدولة قبل المحاولة مجددًا.":safeError(e),true);
   }finally{d.busy=false}
   return;
 }
 if(save){
   try{msg("جارٍ حفظ المسودة…");await api("save",payload);if(draft!==d)return;invalidate("drafts");leave(folder==="drafts");msg("تم حفظ المسودة.")}
   catch(e){if(draft===d)msg(safeError(e))}finally{d.busy=false}return;
 }
 d.time=Date.now();d.status="قيد الإرسال";queue.unshift(d);leave();msg("جارٍ الإرسال…");
 try{
   const r=await api("send",payload);if(user?.scope!==scope)return;
   queue=queue.filter(x=>x!==d);
   const summary=r.rejected?.length?"لم يقبل الخادم الإرسال إلى "+r.rejected.join("، ")+".":"تم إرسال الرسالة.";
   const note=r.saved?"":r.retrying?" جارٍ حفظ النسخة تلقائيًا. لا تُعد الإرسال.":" تعذّر حفظ النسخة. لا تُعد الإرسال.";
   msg(summary+note,!r.saved||!!r.rejected?.length);
   sharedTabs?.postMessage({type:"filed",scope});
 }catch(e){if(user?.scope!==scope)return;d.busy=false;d.status=safeError(e);msg(d.status+" راجع الصادر.")}
 if(user?.scope===scope)finished();
}
function wantBack(){
 if(scene==="compose"){
  if(draft.busy)return;
  if(draft.job){
    popup("مغادرة التعديل",'<p>ستظل الرسالة الأصلية مجدولة بموعدها السابق.</p><button class="choice danger" data-c="discard">تجاهل التعديلات</button><button class="choice" data-c="close">متابعة التعديل</button>');return;
  }
  const f=new FormData($("letter"));if($("editor")?.textContent||draft.files.length||Array.from(f.values()).some(Boolean)){
   popup("مغادرة الرسالة",'<button class="choice" data-c="save">حفظ في المسودات</button><button class="choice danger" data-c="discard">تجاهل التعديلات</button><button class="choice" data-c="close">متابعة الكتابة</button>');return;
  }
 }
 leave(false,true);
}
function account(){
 popup("حسابي",`<div class="identity"><b>${esc(user.display)}</b><bdi dir="ltr">${esc(user.address)}</bdi></div>
 ${demo?"":'<button class="choice" data-c="bell">'+icon("bell")+'إشعارات البريد<span class="grow"></span><small>'+(bellOn?"مفعّلة":"الإعدادات")+'</small></button>'}
 <div class="appearance" role="group" aria-label="المظهر">${[["auto","الجهاز"],["light","نهاري"],["dark","ليلي"]].map(([p,n])=>`<button data-c="theme" data-theme="${p}" aria-pressed="${document.documentElement.dataset.appearance===p}">${n}</button>`).join("")}</div>
 <button class="choice" data-c="shareInstall">${icon("share")} مشاركة رابط التثبيت</button>
 <button class="choice" data-c="install">${icon("phone")} إضافة إلى الشاشة الرئيسية</button>
 <button class="choice danger" data-c="logout">${icon("sign")}${demo?"إنهاء المعاينة":"تسجيل الخروج"}</button>`);
 addDeveloperCredit(modal.querySelector(".dialogContent"));
}
async function installApp(){
 if(install){const choice=install;install=null;closePopup();await choice.prompt();return}
 if(matchMedia("(display-mode: standalone)").matches||navigator.standalone){msg("سما ميل مثبت على جوالك.");return}
 popup("إضافة سما ميل",`<div class="guide">${phoneIcon}<b>على الآيفون</b><p>افتح الرابط في سفاري واضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية» ثم «إضافة».</p><b>على أندرويد</b><p>من قائمة Chrome اختر «التثبيت وإنشاء اختصار» ثم «تثبيت»، أو «إضافة إلى الشاشة الرئيسية» حسب إصدار المتصفح.</p></div>`);
}
function choose(f){
 if(f!=="scheduled"&&!Object.hasOwn(boxes,f))return;
 if(folder===f&&!filter&&!query){
   if($("threads").scrollTop>0){$("threads").scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});return}
   refresh(false,onInbox());return;
 }
 switchView(f);
}
async function logout(){
 if(demo)return location.replace("/mail");
 if(queue.length&&!await confirmChoice("تسجيل الخروج","هناك رسائل في الصادر. ستفقد نسخها على هذا الجهاز عند الخروج. هل تريد المتابعة؟","خروج",true))return;
 if(!user)return;
 const old=user?.scope;validation++;closePopup();cover(true);
 try{await api("logout");sharedTabs?.postMessage({type:"out",scope:old});await forgetDevice(old,true).catch(()=>{});reset("تم تسجيل الخروج.")}
 catch{if(old===user?.scope){reset("تعذّر تأكيد الخروج. أعد الاتصال وسجّل الخروج.");mount.innerHTML='<div class="startup"><h2>لم يكتمل تسجيل الخروج</h2><button class="main" data-c="retryLogout">إعادة المحاولة</button></div>';user={scope:old};scene="retryLogout"}}
 finally{cover(false)}
}
document.addEventListener("click",async event=>{
 const el=event.target.closest("button[data-c]");if(!el||el.disabled)return;
 const cmd=el.dataset.c,i=Number(el.dataset.id);
 try{
 switch(cmd){
  case "close":closePopup();break;
  case "approveChoice":if(resolveChoice)closePopup(true);break;
  case "eye":{const pwd=$("credentials").elements.password;pwd.type=pwd.type==="text"?"password":"text";el.setAttribute("aria-label",pwd.type==="text"?"إخفاء كلمة المرور":"إظهار كلمة المرور");break}
  case "me":account();break;
  case "bell":bellPanel();break;
  case "pushEnable":case "pushTest":case "pushDisable":await pushAction(cmd);break;
  case "skipTip":alertHidden=true;showBell();break;
  case "shareInstall":await shareInstall();break;
  case "retryLogout":case "logout":await logout();break;
  case "install":await installApp();break;
  case "folder":choose(el.dataset.id);break;
  case "filter":popup("عرض الرسائل",["","unread","starred"].map((name,k)=>`<button class="choice" data-c="pick" data-id="${name}">${["كل الرسائل","غير المقروءة","المميزة بنجمة"][k]}${filter===name?icon("check"):""}</button>`).join(""));break;
  case "pick":closePopup();switchView(folder,query,el.dataset.id);break;
  case "quick":if(filter!==el.dataset.value)switchView(folder,query,el.dataset.value);break;
  case "clear":switchView(folder);break;
  case "arrival":notice();break;
  case "recheck":await recheck();break;
  case "next":case "prev":await openRow(readingIndex+(cmd==="next"?1:-1));break;
  case "retryRead":await openRow(readingIndex);break;
  case "quickstar":await flag("starred",i);break;
  case "theme":{
   const pref=el.dataset.theme;
   try{localStorage.setItem("sama-mail-theme",pref)}catch{/* Session appearance only. */}
   setTheme(pref);account();break;
  }
  case "refresh":refresh(false,onInbox());break;
  case "more":refresh(true);break;
  case "open":await openRow(i);break;
  case "back":wantBack();break;
  case "forward":case "reply":case "edit":case "write":el.disabled=true;await write(cmd==="write"?"new":cmd);break;
  case "unread":case "star":el.disabled=true;await flag(cmd==="star"?"starred":"unread");break;
  case "download":el.disabled=true;await download(i);break;
  case "save":closePopup();await submit(true);break;
  case "schedule":pickSchedule();break;
  case "quickTime":setScheduleTime(el.dataset.when);break;
  case "changeJob":case "cancelJob":case "retryJob":await handleJob(el,cmd);break;
  case "discard":leave(false,true);break;
  case "attach":$("pick").click();break;
  case "detach":if(!draft.busy){draft.files.splice(i,1);attachUI()}break;
  case "cc":$("cc").hidden=false;$("letter").elements.cc.focus();break;
  case "editFailed":{
    const d=queue[i];if(!d||d.busy)return;
    if((d.status===errors.uncertain||d.status===errors.duplicate)&&!await confirmChoice("مراجعة الرسالة","قد تكون الرسالة وصلت بالفعل. راجع المرسلة قبل فتح نسخة للتعديل.","فتح نسخة"))return;
    const slot=queue.indexOf(d);
    if(slot<0||!user)return;
    queue.splice(slot,1);await write("resume",d);break;
  }
  case "remove":if(!queue[i]?.busy){queue.splice(i,1);closePopup();finished()}break;
 }
 }catch(e){msg(safeError(e))}
 finally{if(cmd!=="more")el.disabled=false}
});
window.addEventListener("popstate",()=>{if(modal.open){closePopup();if(["compose","read","opening"].includes(scene))navigate();return}if(scene==="compose"||scene==="read"||scene==="opening"){wantBack();if(scene==="compose")navigate()}});
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();install=event});
function showArrival(){
 const banner=$("arrival");
 banner.hidden=!pendingNew||!user||scene==="compose"||scene==="change";
}
function notice(){
 if(scene==="list")switchView("inbox","","",true);
 else if(scene==="read"||scene==="opening"){
   if(history.state?.detail)history.back();
   selected=null;lastRead++;switchView("inbox","","",true);
 }
}
function cover(on,failed=false){
 if(failed&&modal.open)closePopup();
 document.body.classList.toggle("locked",on);
 $("guard").hidden=!on;
 $("retry").hidden=!failed;
 $("guardText").textContent=failed?"أعد الاتصال لتأكيد جلستك. ستبقى الصفحة مفتوحة.":"جارٍ تأكيد الجلسة…";
}
async function recheck(){
 if(!user||demo||scene==="retryLogout")return;
 const run=++validation,scope=user.scope;
 const update=scene==="list"&&!$("threads").scrollTop&&(folder==="sent"||folder==="scheduled"||pendingNew&&onInbox()||Date.now()-loadedAt>30000);
 const inbox=update&&onInbox()&&!loading.size;
 cover(true);
 try{
   const r=await api("me",{inbox,quick:true});
   if(scope!==user?.scope||validation!==run||document.hidden)return;
   if(r.profile.scope!==scope||r.profile.address!==user.address||r.profile.mustChange!==user.mustChange){
     reset("تغيّرت جلسة البريد. سجّل الدخول مجددًا.");return;
   }
   cover(false);
   if(user.mustChange)return;
   if(update&&scene==="list"&&!$("threads").scrollTop){
     // The resume response may already contain a fresh live first page.
     const fresh=inbox&&onInbox()&&r.cached?.live&&r.cached.age<8000&&!pendingNew&&!flagging.size&&!seenWrites.size;
     refresh(false,true,fresh?Promise.resolve({ok:true,...r.cached}):onInbox()?r.inboxRequest:null);
   }
   else if(scene==="list")readAhead();
   if(!bellBusy&&(Date.now()-bellChecked>90000||alertsAvailable()&&Notification.permission!==lastPermission))checkBell();
 }catch(e){
   if(scope===user?.scope&&validation===run&&!document.hidden){
     if(["credentials","unbound","different"].includes(e.message))reset("سجّل الدخول مجددًا.");
     else cover(true,true);
   }
 }
}
window.addEventListener("pagehide",()=>{validation++;clearTexts();cover(true)});
window.addEventListener("pageshow",e=>{if(e.persisted){if(user&&!demo)recheck();else cover(false)}});
window.addEventListener("beforeunload",e=>{if((scene==="compose"||queue.length)&&!demo){e.preventDefault();e.returnValue=""}});
document.addEventListener("visibilitychange",()=>{
 if(!user||demo||scene==="retryLogout")return;
 if(document.hidden){validation++;clearTexts();cover(true)}
 else recheck();
});
window.addEventListener("online",()=>{
 if(!user||demo)return;
 if(document.body.classList.contains("locked")&&!document.hidden)recheck();
 else if(scene==="list")refresh(false,true);
});
window.addEventListener("offline",()=>{if(scene==="list")showStatus()});
setInterval(()=>{
 if(!demo&&user&&!document.hidden&&!document.body.classList.contains("locked")&&navigator.onLine&&scene==="list"&&(onInbox()||folder==="scheduled"||folder==="sent"&&!filter&&!query)&&$("threads")?.scrollTop===0&&Date.now()-loadedAt>=25000&&!loading.size)refresh(false,true);
},15000);
document.addEventListener("keydown",e=>{
 if(modal.open||!user||document.body.classList.contains("locked")||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.target.isContentEditable||e.target.matches("input,textarea,select"))return;
 if(e.key==="Escape"&&["read","opening","compose"].includes(scene))wantBack();
 else if(scene==="read"&&["ArrowLeft","ArrowRight"].includes(e.key))openRow(readingIndex+(e.key==="ArrowLeft"?1:-1));
 else if(scene==="list"&&e.key==="/"&&$("search")){e.preventDefault();$("search").elements.q.focus()}
});
function setTheme(preference){
 const dark=preference==="dark"||preference==="auto"&&matchMedia("(prefers-color-scheme:dark)").matches;
 document.documentElement.dataset.appearance=preference;
 document.documentElement.classList.toggle("night",dark);
}
try{setTheme(localStorage.getItem("sama-mail-theme")||"auto")}catch{setTheme("auto")}
matchMedia("(prefers-color-scheme:dark)").addEventListener?.("change",()=>{
 if(document.documentElement.dataset.appearance==="auto")setTheme("auto");
});
const samples=[
 ["إدارة المركز","اجتماع الفريق","نلتقي غدًا في قاعة الاجتماعات.",0,"inbox"],
 ["الموارد البشرية","جدول المناوبات","مرفق جدول الأسبوع القادم للمراجعة.",1,"inbox"],
 ["فريق التسويق","تصاميم الحملة الجديدة","بانتظار ملاحظاتكم على التصاميم.",2,"inbox"],
 ["الدعم التقني","تحديث نظام الحجز","اكتمل التحديث ويمكنكم متابعة العمل.",3,"inbox"],
 ["إدارة المركز","تأكيد حضور الاجتماع","شكرًا لكم، أؤكد حضوري غدًا.",4,"sent"],
 ["فريق التسويق","ملاحظات على التصميم","أقترح إضافة شعار المركز.",5,"drafts"]
].map(([name,subject,preview,i,box])=>{
 const address="team"+i+"@example.com",me={address:"mail@example.com",name:"حساب تجريبي"},them={address,name};
 return {name,folder:box,subject,preview,id:"demo"+i,text:preview,from:[box==="inbox"?them:me],to:[box==="inbox"?me:them],files:i===1?[{index:0,name:"مثال.txt",size:12}]:[],attachment:i===1,time:Date.now()-[0,1560000,86400000,86400000,94000000,97000000][i],unread:i<2,starred:i===2};
});
function sample(action,p){
 if(["schedule","reschedule","scheduledList","scheduledRead","cancelSchedule"].includes(action))return sampleSchedule(action,p);
 if(action==="list")return {items:samples.filter(m=>m.folder===p.folder&&(!p.filter||m[p.filter])&&(!p.query||(m.name+m.subject+m.text).includes(p.query))).map(m=>({...m})),unread:samples.filter(m=>m.unread).length};
 if(action==="file")return {name:"example.txt",file:btoa("Sama Mail demo")};
 const m=samples.find(x=>x.id===p.id);
 if(action==="flag"){m[p.kind]=p.value;return {}}
 if(action==="read"){m.unread=false;return {message:{...m}}}
 if(action==="save"){
   const row={name:p.to,folder:"drafts",subject:p.subject,preview:p.text,id:p.draftId||crypto.randomUUID(),text:p.text,rich:p.rich,from:[{address:"mail@example.com"}],to:[{address:p.to}],files:[],time:Date.now()};
   if(p.draftId)Object.assign(samples.find(x=>x.id===p.draftId),row);else samples.unshift(row);return {};
 }
 throw Error("invalid");
}
const appMode=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone;
const iosPhone=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const alertsAvailable=()=>!!(window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window&&"caches" in window);
const sharedTabs=!demo&&"BroadcastChannel" in window?new BroadcastChannel("sama-mail-sessions"):null;
const pushCache="sama-mail-device-v2",pushSlot="/mail/.notification-binding";
let bellOn=false,alertHidden=false,bellBusy=false,swReady=null,watchId=0,bellChecked=0,lastPermission="";
const sw=()=>Promise.race([swReady||Promise.reject(Error("unavailable")),new Promise((_,reject)=>setTimeout(()=>reject(Error("unavailable")),10000))]);
const current=scope=>!!scope&&scope===user?.scope&&!demo;
async function binding(){
 if(!("caches" in window))return null;
 const cached=await(await caches.open(pushCache)).match(pushSlot);
 return cached?cached.json():null;
}
function badge(n){
 if(demo||!user||!bellOn)return;
 if(n>0&&navigator.setAppBadge)navigator.setAppBadge(n).catch(()=>{});
 else if(n===0&&navigator.clearAppBadge)navigator.clearAppBadge().catch(()=>{});
}
async function forgetDevice(scope,unsubscribe=false){
 if(!scope||demo||!("caches" in window))return;
 const cached=await binding().catch(()=>null);
 if(!cached||cached.scope!==scope)return;
 const cache=await caches.open(pushCache);
 await cache.delete(pushSlot);await cache.delete(pushSlot+"-event");
 if(navigator.clearAppBadge)await navigator.clearAppBadge().catch(()=>{});
 if(!("serviceWorker" in navigator))return;
 const reg=await navigator.serviceWorker.getRegistration("/mail");
 if(!reg)return;
 if(reg.getNotifications)for(const n of await reg.getNotifications())if(n.data?.scope===scope)n.close();
 if(unsubscribe&&!(await binding())){const sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe()}
}
function showBell(){
 const btn=$("bell");if(!btn)return;
 btn.classList.toggle("active",bellOn);
 btn.setAttribute("aria-label",bellOn?"إشعارات البريد مفعّلة":"إشعارات البريد");
 const suggest=$("tips");
 if(suggest)suggest.hidden=!!(alertHidden||bellOn||!user?.pushKey||folder!=="inbox"||demo||!alertsAvailable()||Notification.permission==="denied"||(!appMode()&&iosPhone()));
}
async function checkBell(){
 const scope=user?.scope;if(!current(scope)||user.mustChange||!alertsAvailable()||bellBusy||!user.pushKey)return;
 const run=++watchId;
 lastPermission=Notification.permission;
 try{
  const prev=await binding();if(!current(scope)||run!==watchId)return;
  if(prev&&prev.scope!==scope){await forgetDevice(prev.scope,true);if(!current(scope)||run!==watchId)return}
  if(Notification.permission!=="granted"){
   if(prev?.scope===scope){await api("pushDisable");await forgetDevice(scope,true)}
   if(current(scope)&&run===watchId){bellChecked=Date.now();bellOn=false;showBell();if(modal.open&&modal.querySelector(".bellart"))bellPanel()}return;
  }
  const reg=await sw(),sub=await reg.pushManager.getSubscription();
  if(!current(scope)||run!==watchId)return;
  const enabled=sub&&(await api("pushStatus",{endpoint:sub.endpoint})).enabled;
  if(!current(scope)||run!==watchId)return;
  bellChecked=Date.now();bellOn=!!enabled;
  if(bellOn){
   await (await caches.open(pushCache)).put(pushSlot,Response.json({scope,expires:user.expires}));
   if(inboxCount!==null)badge(inboxCount);
  }else if(prev?.scope===scope)await forgetDevice(scope);
  showBell();if(modal.open&&modal.querySelector(".bellart"))bellPanel();
 }catch{/* Leave mail usable if a platform service is unavailable. */}
}
function bellPanel(note=""){
 if(!user)return;
 if(demo){popup("إشعارات البريد",'<div class="bellart">'+icon("bell",31)+'</div><p>بعد تسجيل الدخول، اضغط على الجرس لتفعيل التنبيهات على جهازك واختبار وصولها. تظهر إشعارات البريد من دون اسم المرسل أو محتوى الرسالة.</p><a class="how" href="/mail">تسجيل الدخول</a>');return}
 const needsHome=iosPhone()&&!appMode();
 const unavailable=!alertsAvailable()||!user.pushKey;
 const declined=alertsAvailable()&&Notification.permission==="denied";
 const blocked=iosPhone()?"من إعدادات الآيفون افتح «الإشعارات»، ثم «سما ميل»، وفعّل «السماح بالإشعارات».":"من إعدادات الموقع في المتصفح اسمح بالإشعارات. تأكّد أيضًا من تفعيل إشعارات المتصفح في إعدادات الجهاز.";
 const wrap=(text,button="")=>'<p>'+text+'</p>'+button;
 const action=(label,cmd)=>'<button class="main wide" data-c="'+cmd+'" '+(bellBusy?"disabled":"")+'>'+label+'</button>';
 let body;
 if(needsHome)body=wrap("أضف سما ميل إلى الشاشة الرئيسية في سفاري، ثم افتحه من أيقونته وفعّل الإشعارات.",'<a class="how" href="/mail/install">عرض خطوات التثبيت</a>');
 else if(unavailable)body=wrap("الإشعارات غير متاحة في هذه النافذة. جرّب أحدث إصدار من متصفح جهازك وافتح سما ميل من الشاشة الرئيسية.");
 else if(declined)body=wrap(blocked+" عد إلى الجرس بعد السماح.");
 else if(bellOn)body=wrap("التنبيهات مفعّلة على هذا الجهاز. يظهر تنبيه عام عند وصول بريد جديد، من دون اسم المرسل أو نص الرسالة.",action("اختبار الإشعارات","pushTest")+'<button class="muted danger" data-c="pushDisable" '+(bellBusy?"disabled":"")+'>إيقاف الإشعارات على هذا الجهاز</button>');
 else body=wrap("يصلك تنبيه عام عند وصول بريد جديد حتى لو كان التطبيق مغلقًا. لن يظهر اسم المرسل أو نص الرسالة على شاشة القفل.",action("تفعيل الإشعارات","pushEnable"));
 const until=new Date(user.expires).toLocaleString("ar-EG",{day:"numeric",month:"long",hour:"numeric",minute:"2-digit"});
 popup("إشعارات البريد",'<div class="bellart '+(bellOn?"live":"")+'">'+icon("bell",31)+'</div>'+body+'<div class="feedback" role="status">'+esc(note)+'</div><small>ترتبط الإشعارات بجلسة هذا الجهاز وتتوقف عند الخروج أو انتهاء الجلسة في '+esc(until)+'.</small>');
}
async function pushAction(action){
 const scope=user?.scope;if(!current(scope)||bellBusy||!alertsAvailable())return;
 bellBusy=true;watchId++;
 let note="";
 try{
  if(action==="pushEnable"){
    // Ask only in response to the person's explicit tap.
    const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
    if(permission!=="granted"){note="لم يتم تفعيل الإشعارات.";return}
    if(!current(scope))return;
    bellPanel("جارٍ ربط هذا الجهاز ببريدك…");
    const reg=await sw();
    const key=user.pushKey.replace(/-/g,"+").replace(/_/g,"/");
    const bytes=Uint8Array.from(atob(key+"=".repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
    let sub=await reg.pushManager.getSubscription();
    const previous=sub?.options?.applicationServerKey;
    if(sub&&(!previous||new Uint8Array(previous).length!==bytes.length||new Uint8Array(previous).some((b,i)=>b!==bytes[i]))){await sub.unsubscribe();sub=null}
    if(!current(scope))return;
    sub=sub||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
    if(!current(scope))return;
    const cache=await caches.open(pushCache);
    await cache.put(pushSlot,Response.json({scope,expires:user.expires}));
    try{await api("pushEnable",{subscription:sub.toJSON()})}
    catch(e){await forgetDevice(scope,true).catch(()=>{});throw e}
    if(!current(scope))return;
    bellOn=true;alertHidden=true;if(inboxCount!==null)badge(inboxCount);
    note="تم تفعيل التنبيهات. جرّب إرسال إشعار إلى جهازك.";
  }else if(action==="pushDisable"){
    bellPanel("جارٍ إيقاف التنبيهات…");
    await api(action);if(!current(scope))return;
    bellOn=false;alertHidden=true;
    await forgetDevice(scope,true).catch(()=>{});
    note="تم إيقاف التنبيهات على هذا الجهاز.";
  }else{
    const sub=await(await sw()).pushManager.getSubscription();
    if(!sub)throw Error("subscription_expired");
    bellPanel("جارٍ إرسال إشعار الاختبار…");
    const started=Date.now();
    testStarted=performance.now();
    await api("pushTest",{endpoint:sub.endpoint});
    note=receipt>=started?"أكّد جهازك استلام إشعار الاختبار.":"أُرسل إشعار الاختبار. بانتظار تأكيد الجهاز. إذا لم يظهر، راجع الأذونات ووضع التركيز.";
  }
  if(current(scope)){bellChecked=Date.now();lastPermission=Notification.permission;sharedTabs?.postMessage({type:"bell",scope})}
 }catch(e){
  if(e.message==="subscription_expired"&&current(scope)){bellOn=false;await forgetDevice(scope,true).catch(()=>{})}
  note=Object.hasOwn(errors,e.message)?safeError(e):"تعذّر إتمام الخطوة. افتح سما ميل من متصفح الجهاز وتحقّق من أذونات الإشعارات.";
 }finally{
  bellBusy=false;
  if(current(scope)){showBell();if(modal.open&&modal.querySelector(".bellart"))bellPanel(note);else if(note)msg(note)}
 }
}
if(sharedTabs)sharedTabs.onmessage=e=>{
 if(!user){
  if(!scene&&["out","in"].includes(e.data?.type))reset("تغيّرت جلسة البريد في نافذة أخرى.");
  return;
 }
 if(e.data?.type==="out"&&current(e.data.scope)||e.data?.type==="in"&&!current(e.data.scope))reset("تغيّرت جلسة البريد في نافذة أخرى.");
 if(e.data?.type==="bell"&&current(e.data.scope))checkBell();
 if(e.data?.type==="filed"&&current(e.data.scope))finished();
};
if(!demo&&"serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",e=>{
 const data=e.data;
 if(!current(data?.scope)||user.mustChange)return;
 if(data.type==="test-shown"){
   receipt=Date.now();
   if(testStarted!=null){measure("receipt",testStarted,false);testStarted=null}
   const note="أكّد جهازك استلام إشعار الاختبار.";
   if(modal.open&&modal.querySelector(".bellart"))bellPanel(note);else msg(note);
   return;
 }
 if(!["open-inbox","new-mail"].includes(data.type))return;
 pendingNew=true;invalidate("inbox");
 if(data.unread>0){inboxCount=data.unread;updateCount()}
 showArrival();
 if(scene!=="list"){
   if(scene==="compose")msg("وصل بريد جديد. أكمل رسالتك ثم افتح الوارد.");
   return;
 }
 if(data.type==="open-inbox"){notice();return}
 if(onInbox()&&!document.hidden&&$("threads").scrollTop===0&&!document.body.classList.contains("locked"))refresh(false,true);
});
function release(){
 const scope=user?.scope;
 validation++;clearTexts();views.clear();loading.clear();flagging.clear();seenWrites.clear();testStarted=null;measurements=0;
 loadedAt=returnScroll=readingScroll=receipt=0;pendingNew=false;inboxCount=null;
 bellOn=false;alertHidden=false;bellChecked=0;watchId++;
 if(scope&&!demo)forgetDevice(scope).catch(()=>{});
}
function shareInstall(){
 const url=location.origin+"/mail/install";
 if(navigator.share)return navigator.share({title:"سما ميل",text:"ثبّت سما ميل لفتح بريدك في مركز سما سكان.",url}).catch(e=>{if(e.name!=="AbortError")msg("افتح صفحة التثبيت لمشاركة الرابط.")});
 if(navigator.clipboard)return navigator.clipboard.writeText(url).then(()=>{closePopup();msg("تم نسخ رابط التثبيت")}).catch(()=>msg("افتح صفحة التثبيت لمشاركة الرابط."));
 popup("رابط تثبيت سما ميل",'<p>اضغط مطوّلًا على الرابط لنسخه ومشاركته مع الفريق.</p><a dir="ltr" class="how" href="/mail/install">'+esc(url)+'</a>');
}

async function boot(){
 window.samaBootClaimed=true;
 const initial=window.samaStartup;
 delete window.samaStartup;
 if("serviceWorker" in navigator&&!demo){
  swReady=navigator.serviceWorker.register("/mail/sw.js",{scope:"/mail",updateViaCache:"none"}).then(()=>navigator.serviceWorker.ready);
  swReady.catch(()=>{});
 }
 if(demo)return enter({display:"حساب تجريبي",address:"mail@example.com",scope:"demo",expires:Date.now()+3600000});
 try{
  const start=await api("me",{inbox:true,quick:true},initial);
  if(!scene)enter(start.profile,start);
 }catch(e){if(!scene)login(e.message==="credentials"?"":safeError(e))}
}
boot();

"use client";

import { useEffect, useState } from "react";
import { Phone, MessageCircle, RefreshCw, ShieldCheck, Link2, Copy, Clock3, Unplug, AlertCircle } from "lucide-react";
import { displayDate, riyadhDay, type User } from "@/lib/crm/types";

type Channel="calls"|"whatsapp";
type Daily={day:string;callsCoverage:"complete"|"partial"|"unobserved";whatsappObserved:boolean;incoming:number;answered:number;missed:number;rejected:number;blocked:number;outgoing:number;durationSeconds:number;whatsappInbound:number;whatsappPeople:number;whatsappUnknown:number;whatsappOutbound:number};
type Connection={id:string;channel:Channel;provider:"android"|"kapso"|"meta";label:string;createdAt:string;disabledAt:string|null;lastSyncAt:string|null;lastEventAt:string|null;coveredFrom:string|null;coveredThrough:string|null;lastComplete:boolean|null;phoneNumberId:string|null;scope:string|null};
type Event={event_key:string;channel:Channel;status:string;occurred_at:string;phone:string|null;duration_seconds:number|null;contact_id:string|null;contact_name:string|null;needs_followup:boolean};
type Report={from:string;to:string;days:Daily[];connections:Connection[];recent:Event[];updatedAt:string};
type Paired={id:string;channel:Channel;createdAt:string;credentials:{token?:string;signingSecret?:string;verifyToken?:string}};
const ENDPOINT="https://vddoeiggfcwllfxpirep.supabase.co/functions/v1/samascan-live-comms";
const errors:Record<string,string>={credentials:"انتهت جلسة الدخول. سجّل الدخول مجددًا.",forbidden:"لا توجد صلاحية لهذا الإجراء.",invalid:"راجع نطاق التاريخ أو بيانات إعداد الربط.",conflict:"توجد وصلة فعالة لهذه القناة بالفعل. حدّث حالتها أولًا.",not_found:"الوصلة غير موجودة أو متوقفة بالفعل.",unavailable:"تعذّر الوصول إلى خدمة القياس. البيانات غير مؤكدة الآن."};
const statusLabels:Record<string,string>={answered:"واردة مجابة",answered_elsewhere:"مجابة على جهاز مرتبط",missed:"واردة فائتة",rejected:"واردة مرفوضة",blocked:"محظورة",outgoing:"صادرة",inbound:"رسالة واردة",outbound:"رسالة من التطبيق"};
const numeric=(n:number)=>n.toLocaleString("en-US");
function previousDay(days:number){return riyadhDay(new Date(Date.now()-days*86400000));}

async function request<T>(action:string,payload:Record<string,unknown>,signal?:AbortSignal):Promise<T>{
  const response=await fetch("/api/dashboard/live-comms",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({action,payload}),signal});
  const value=await response.json();
  if(!response.ok||value?.ok!==true)throw new Error(errors[value?.code]||errors.unavailable);
  return (action==="report"?value.data:value) as T;
}
function CopyValue({label,value}:{label:string;value:string}){
  const [feedback,setFeedback]=useState("");
  return <div className="live-comms-copy"><label>{label}<code dir="ltr">{value}</code></label><button type="button" className="button outline" aria-label={"نسخ "+label} onClick={()=>void navigator.clipboard.writeText(value).then(()=>setFeedback("تم النسخ")).catch(()=>setFeedback("انسخ النص يدويًا"))}><Copy size={15}/>نسخ</button>{feedback&&<small role="status">{feedback}</small>}</div>;
}
function CallInstructions({paired,scope,sim}:{paired:Paired;scope:string;sim:string}){
  const epoch=Math.floor(Date.parse(paired.createdAt)/1000);
  const where="date >= ? AND date <= ? AND type IN (1,2,3,5,6,7)"+(scope==="sim"?" AND subscription_id = ?":"");
  const params="[floor(scanStart*1000),floor(scanEnd*1000)"+(scope==="sim"?","+JSON.stringify(sim):"")+"]";
  return <div className="live-comms-instructions">
    <h3>أكمل ربط الجوال من Automate</h3>
    <p>هذه بيانات دخول خاصة تظهر مرة واحدة. استخدمها على جوال المركز فقط، ولا تشاركها أو ترفع نسخة من الـ Flow بعد تعبئة المفتاح.</p>
    <CopyValue label="Request URL" value={ENDPOINT+"/calls/"+paired.id}/>
    <CopyValue label="Request headers (fx)" value={JSON.stringify({Authorization:"Bearer "+paired.credentials.token})}/>
    <ol>
      <li>ثبّت <a href="https://play.google.com/store/apps/details?id=com.llamalab.automate" target="_blank" rel="noreferrer">Automate</a> المجاني من Google Play. أنشئ Flow جديدًا باسم Sama Scan، واسمح بقراءة سجل المكالمات فقط والإنترنت. إذا رفض نظام Android صلاحية سجل المكالمات، لا تتجاوز الحماية.</li>
      <li>بعد Flow beginning، أضف Failure catch (مع مسار فشل إلى Delay ثم العودة للمحاولة). أضف Variable set للاسم <code>scanEnd</code> والقيمة <code>Now</code>، ثم Variable set للاسم <code>scanStart</code> والقيمة الآتية بوضع التعبير (fx).</li>
    </ol>
    <CopyValue label="scanStart (fx)" value={"max(scanEnd-604800,"+epoch+")"}/>
    <p>أضف Content query واضبط Limit على 500، وResult type على Rows as dictionaries، وResult variable على <code>rows</code>.</p>
    <CopyValue label="Content URI" value="content://call_log/calls"/>
    <CopyValue label="Columns" value={"_id,number,date,duration,type"+(scope==="sim"?",subscription_id":"")}/>
    <CopyValue label="Where clause" value={where}/>
    <CopyValue label="Parameters (fx)" value={params}/>
    <CopyValue label="Order by" value="date DESC, _id DESC"/>
    <p>أضف HTTP request: الطريقة POST، وContent type هو application/json. استخدم الرابط والترويسة أعلاه، وضع التعبير التالي في Request content body. اترك التحقق من الشهادة مفعّلًا، وأوقف إعادة التوجيه. Timeout نحو 20 ثانية؛ واجعل Response status code variable هو <code>httpStatus</code>.</p>
    <CopyValue label="Request content body (fx)" value={'jsonEncode({"from":scanStart,"to":scanEnd,"rows":rows})'}/>
    <p>أضف Expression true? للتأكد من <code>httpStatus = 200</code>، ثم Delay لمدة 15 دقيقة سواء للنجاح أو لإعادة المحاولة في حالة خطأ مؤقت. أوقف الـ Flow إذا ظهر 401/403 وتحقق من نطاق الجهاز والمفتاح. صِل Delay ببداية دورة المزامنة. فعّل التشغيل بعد إعادة تشغيل الجهاز، واستثنِ التطبيق من تحسينات البطارية إن لزم.</p>
    <p className="live-comms-note"><strong>التحقق:</strong> انتظر أول مزامنة ثم قارن السجل مع الجوال باستخدام مكالمات عادية حقيقية للمركز بعد وقت التفعيل. لا تُنشئ تحويلًا تجريبيًا في الإعلانات. لا تُدرج المكالمات السابقة لإنشاء الوصلة.</p>
  </div>;
}
function WhatsAppInstructions({paired,provider}:{paired:Paired;provider:string}){
  return <div className="live-comms-instructions">
    <h3>أكمل ربط WhatsApp Business الرسمي</h3>
    <p>لا تُلغِ تسجيل رقم المركز أو تحذف التطبيق. فعِّل Coexistence فقط إذا ظهر أنه مؤهل، وبعد اعتماد حماية البيانات لدى المركز.</p>
    <CopyValue label="Webhook URL" value={ENDPOINT+"/whatsapp/"+paired.id}/>
    {provider==="kapso"?<>
      <CopyValue label="Webhook signing secret" value={paired.credentials.signingSecret||""}/>
      <p>في Kapso، اربط رقم WhatsApp Business الموجود باستخدام Coexistence. لا تستورد سجل الرسائل القديم. افتح الرقم المرتبط ثم Edit لإعداد Webhook destination من نوع Meta (الحمولة الخام، وليس تنسيق Kapso المُبسّط). استخدم العنوان والمفتاح أعلاه. الربط يستقبل messages وsmb_message_echoes ويستبعد باقي الأحداث. راجع <a href="https://docs.kapso.ai/docs/platform/webhooks/overview" target="_blank" rel="noreferrer">تعليمات المزود الرسمية</a>. </p>
      <p>تحقق أولًا من أن Webhook الخام، ترويسة التوقيع وCoexistence متاحة في الخطة المجانية للرقم السعودي. لا تشترك في خطة مدفوعة تلقائيًا.</p>
    </>:<>
      <CopyValue label="Verify token" value={paired.credentials.verifyToken||""}/>
      <p>لربط Meta المباشر بعد اعتماد Coexistence من مزودك، ضع Callback URL وVerify token في إعدادات Webhooks الرسمية واشترك في messages وsmb_message_echoes. تحقق من توقيع X-Hub-Signature-256. لا تنقل الرقم إلى وضع Cloud API فقط.</p>
    </>}
    <p className="live-comms-note">النظام لا يحفظ نص الرسالة أو الوسائط، ولا يرسل رسائل API مدفوعة، ولا يستورد التاريخ. قد يعالج مزود الربط حمولة الرسالة قبل وصولها؛ التفعيل مشروط بموافقات المركز ومراجعة الاستضافة ومعالجة البيانات.</p>
  </div>;
}
function Connections({report,onChange}:{report:Report;onChange:()=>void}){
  const [channel,setChannel]=useState<Channel|null>(null);
  const [scope,setScope]=useState("dedicated");
  const [sim,setSim]=useState("");
  const [provider,setProvider]=useState<"kapso"|"meta">("kapso");
  const [phoneNumberId,setPhoneNumberId]=useState("");
  const [appSecret,setAppSecret]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [paired,setPaired]=useState<Paired|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  function close(){setChannel(null);setPaired(null);setAppSecret("");setConfirmed(false);setError("");setSim("");setPhoneNumberId("");setScope("dedicated");setProvider("kapso");}
  async function pair(){
    if(!channel||busy||!confirmed)return;
    setBusy(true);setError("");
    try{
      const data=await request<Paired>(channel==="calls"?"pair_calls":"pair_whatsapp",channel==="calls"?{scope,simAccountId:sim,confirmed}:{provider,phoneNumberId,appSecret:provider==="meta"?appSecret:undefined,confirmed});
      setPaired(data);setAppSecret("");onChange();
    }catch(error){setError(error instanceof Error?error.message:errors.unavailable);}
    finally{setBusy(false);}
  }
  async function revoke(id:string){
    if(busy||!window.confirm("هل تريد إيقاف استقبال البيانات من هذه الوصلة؟ لن تُحذف السجلات المحفوظة. سيستلزم التفعيل مفتاحًا جديدًا."))return;
    setBusy(true);setError("");
    try{await request("revoke",{id});close();onChange();}
    catch(error){setError(error instanceof Error?error.message:errors.unavailable);}
    finally{setBusy(false);}
  }
  return <section className="panel live-comms-setup">
    <div className="panel-title"><div><h2>إعداد الربط</h2><p>إنشاء المفاتيح وإيقاف الربط للإدارة فقط</p></div><ShieldCheck size={22}/></div>
    <div className="live-comms-actions">
      {(["calls","whatsapp"] as const).map(ch=>{
        const connection=report.connections.find(c=>c.channel===ch&&!c.disabledAt);
        return <div key={ch}><h3>{ch==="calls"?"جوال أندرويد":"واتساب بيزنس"}</h3><button type="button" className={"button "+(connection?"outline":"primary")} disabled={busy||Boolean(channel)} onClick={()=>connection?void revoke(connection.id):setChannel(ch)}>{connection?<Unplug size={16}/>:<Link2 size={16}/>} {connection?"إيقاف الوصلة":"إعداد وصلة جديدة"}</button></div>;
      })}
    </div>
    {channel&&!paired&&<div className="live-comms-form">
      <h3>{channel==="calls"?"نطاق سجل مكالمات الجوال":"إعداد الويب هوك الرسمي"}</h3>
      {channel==="calls"?<>
        <label>الجهاز الذي سيُربط<select value={scope} onChange={event=>{setScope(event.target.value);setConfirmed(false);}}><option value="dedicated">جوال مخصص بالكامل للمركز</option><option value="sim">جوال مشترك — شريحة المركز فقط</option></select></label>
        {scope==="sim"&&<label>معرّف حساب شريحة المركز (subscription_id)<input value={sim} dir="ltr" autoComplete="off" maxLength={128} onChange={event=>{setSim(event.target.value);setConfirmed(false);}} placeholder="معرّف من سجل الهاتف"/><small>حدده محليًا من عمود subscription_id في سجل مكالمة معروفة على شريحة المركز. لا ترسل سجل الشريحة الشخصية.</small></label>}
        <label className="live-comms-check"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>أؤكد أن الجوال مخصص للمركز، أو أن معرّف الشريحة المحدد صحيح وأن التصفية تتم على الجوال قبل الإرسال. لدي موافقة المركز.</label>
      </>:<>
        <label>الطريقة الرسمية<select value={provider} onChange={e=>{setProvider(e.target.value as "kapso"|"meta");setConfirmed(false);setAppSecret("");}}><option value="kapso">Kapso — فقط إن كانت الخطة المجانية تدعم الربط</option><option value="meta">Meta — وصلة مباشرة متاحة بالفعل</option></select></label>
        <p>احصل على Phone number ID من لوحة المزود؛ هذا معرّف رقمي من Meta وليس رقم الجوال.</p>
        <label>Phone number ID<input autoComplete="off" dir="ltr" inputMode="numeric" value={phoneNumberId} onChange={e=>setPhoneNumberId(e.target.value)} maxLength={32}/></label>
        {provider==="meta"&&<label>Meta App Secret<input type="password" dir="ltr" autoComplete="new-password" value={appSecret} onChange={e=>setAppSecret(e.target.value)} maxLength={128}/></label>}
        <label className="live-comms-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>أؤكد أن الرقم يدعم Coexistence، وأن المركز اعتمد مزود الخدمة ومعالجة بيانات التواصل، وسأربط الرقم دون نقل سجل الرسائل أو الاشتراك المدفوع.</label>
      </>}
      <div className="live-comms-buttons"><button type="button" className="button primary" disabled={busy||!confirmed||(channel==="calls"&&scope==="sim"&&!sim.trim())||(channel==="whatsapp"&&(!/^\d{5,32}$/.test(phoneNumberId)||provider==="meta"&&!/^[a-fA-F0-9]{32,128}$/.test(appSecret)))} onClick={()=>void pair()}>{busy?"جارٍ إنشاء الوصلة…":"إنشاء بيانات الربط"}</button><button type="button" className="button outline" disabled={busy} onClick={close}>إلغاء</button></div>
    </div>}
    {paired&&<>{paired.channel==="calls"?<CallInstructions paired={paired} scope={scope} sim={sim}/>:<WhatsAppInstructions paired={paired} provider={provider}/>}<button type="button" className="button outline" onClick={close}>إخفاء بيانات الربط</button></>}
    {error&&<p className="crm-error" role="alert">{error}</p>}
  </section>;
}
function ChannelCard({channel,connection,updatedAt}:{channel:Channel;connection?:Connection;updatedAt:string}){
  const calls=channel==="calls";
  const age=connection?.lastSyncAt?Date.parse(updatedAt)-Date.parse(connection.lastSyncAt):null;
  const stopped=Boolean(connection?.disabledAt);
  const status=!connection?"غير مربوط":stopped?"متوقف":age===null?"بانتظار أول مزامنة":calls&&age>45*60000?"المزامنة متأخرة":calls&&connection.lastComplete===false?"جزئية — راجع سجل الجوال":calls?"وصلت بيانات الجوال":"وصل Webhook موثّق";
  const ok=Boolean(connection&&!stopped&&age!==null&&(!calls||age<=45*60000&&connection.lastComplete!==false));
  return <article className="panel live-comms-channel">
    <div className="live-comms-channel-head"><span className="live-comms-icon">{calls?<Phone size={24}/>:<MessageCircle size={24}/>}</span><div><h3>{calls?"سجل المكالمات":"WhatsApp Business"}</h3><small>{calls?"من سجل هاتف المركز":"الأحداث الرسمية، دون حفظ محتوى الرسالة"}</small></div><span className={ok?"live-comms-pill good":"live-comms-pill"}>{status}</span></div>
    <div className="live-comms-meta"><span><Clock3 size={14}/>آخر مزامنة</span><strong>{connection?.lastSyncAt?displayDate(connection.lastSyncAt):"لم تصل بعد"}</strong></div>
    <div className="live-comms-meta"><span>آخر {calls?"مكالمة":"رسالة"} مسجلة</span><strong>{connection?.lastEventAt?displayDate(connection.lastEventAt):"—"}</strong></div>
    {calls&&connection?.coveredThrough&&<div className="live-comms-meta"><span>نافذة مكتملة حتى</span><strong>{displayDate(connection.coveredThrough)}</strong></div>}
    {!calls&&<small>آخر حدث لا يثبت استمرار الربط أو اكتمال كل رسائل اليوم.</small>}
  </article>;
}
export default function LiveComms({user}:{user:User}){
  const [from,setFrom]=useState(riyadhDay);
  const [to,setTo]=useState(riyadhDay);
  const [revision,setRevision]=useState(0);
  const [report,setReport]=useState<Report|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const reload=()=>setRevision(n=>n+1);

  // Keep existing workspace refresh behavior. No polling while the tab is hidden.
  useEffect(()=>{
    let active=true,requestController:AbortController|undefined;
    const load=async()=>{
      if(document.hidden||requestController)return;
      setLoading(true);setError("");
      const controller=new AbortController();requestController=controller;
      try{const data=await request<Report>("report",{from,to},controller.signal);if(active&&!controller.signal.aborted)setReport(data);}
      catch(error){if(active&&!controller.signal.aborted){setReport(null);setError(error instanceof Error?error.message:errors.unavailable);}}
      finally{if(requestController===controller){requestController=undefined;if(active)setLoading(false);}}
    };
    const visibility=()=>{if(document.hidden){requestController?.abort();requestController=undefined;}else void load();};
    void load();const timer=window.setInterval(()=>void load(),60000);
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("online",visibility);
    return ()=>{active=false;requestController?.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",visibility);window.removeEventListener("online",visibility);};
  },[from,to,revision]);

  // Do not label previously loaded data as the new requested period.
  const data=report?.from===from&&report?.to===to?report:null;
  const days=data?.days??[];
  const hasCalls=days.some(d=>d.callsCoverage!=="unobserved");
  const hasWa=days.some(d=>d.whatsappObserved);
  const callsComplete=days.length>0&&days.every(d=>d.callsCoverage==="complete");
  const total=(key:"incoming"|"answered"|"missed"|"rejected"|"outgoing"|"durationSeconds"|"whatsappInbound"|"whatsappOutbound")=>days.reduce((sum,d)=>sum+d[key],0);
  const metrics=[{label:"مكالمات واردة",value:hasCalls?numeric(total("incoming")):"—",note:callsComplete?"الأيام مكتملة":"المسجل فقط · غير مكتمل",icon:Phone},
    {label:"مكالمات مجابة",value:hasCalls?numeric(total("answered")):"—",note:"وفق سجل جهاز المركز",icon:Phone},
    {label:"مكالمات فائتة",value:hasCalls?numeric(total("missed")):"—",note:hasCalls?numeric(total("rejected"))+" مرفوضة (مستقلة)":"بانتظار المزامنة",icon:AlertCircle},
    {label:"مرسلو واتساب",value:hasWa?numeric(days.reduce((sum,d)=>sum+d.whatsappPeople,0)):"—",note:hasWa?numeric(total("whatsappInbound"))+" رسالة واردة مرصودة"+(days.length>1?" · مجموع المرسلين اليومي":""):"بانتظار وصول الرسائل",icon:MessageCircle}];
  const showCount=(observed:boolean,n:number)=>observed?numeric(n):"—";
  return <div className="live-comms">
    <section className="panel live-comms-header">
      <div><h2>التواصل الفعلي مع المركز</h2><p>مكالمات الهاتف ورسائل واتساب حسب تاريخ حدوثها بتوقيت الرياض. مستقل عن ضغطات الإعلان والحجوزات المؤكدة.</p>{data&&<small className="crm-muted">آخر تحديث للتقرير: {displayDate(data.updatedAt)}</small>}</div>
      <button className="button outline" type="button" disabled={loading} onClick={reload}><RefreshCw size={17} className={loading?"crm-spin":""}/> تحديث</button>
    </section>
    {error&&<div className="crm-error" role="alert">{error}</div>}
    {data&&<div className="live-comms-connections"><ChannelCard channel="calls" updatedAt={data.updatedAt} connection={data.connections.find(c=>c.channel==="calls")}/><ChannelCard channel="whatsapp" updatedAt={data.updatedAt} connection={data.connections.find(c=>c.channel==="whatsapp")}/></div>}
    <section className="panel">
      <div className="contact-monitor-toolbar">
        <label>من<input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)} required/></label>
        <label>إلى<input type="date" value={to} min={from} max={riyadhDay()} onChange={e=>setTo(e.target.value)} required/></label>
        <button type="button" className="button outline" onClick={()=>{setFrom(riyadhDay());setTo(riyadhDay());}}>اليوم</button>
        <button type="button" className="button outline" onClick={()=>{setFrom(previousDay(6));setTo(riyadhDay());}}>آخر 7 أيام</button>
      </div>
    </section>
    {!data&&loading&&<p role="status" className="crm-muted">جارٍ تحميل سجل التواصل…</p>}
    {data&&<>
      <div className="live-comms-metrics">{metrics.map(m=><article className="metric" key={m.label}><div className="metric-top"><span>{m.label}</span><m.icon size={21}/></div><strong dir="ltr">{m.value}</strong><p>{m.note}</p></article>)}</div>
      <section className="panel">
        <div className="panel-title"><div><h2>التقرير اليومي</h2><p>— تعني أن القياس غير متاح، وليس صفرًا. النافذة الجزئية قد لا تتضمن كل المكالمات.</p></div></div>
        <div className="contact-table-wrap"><table className="contact-results-table"><thead><tr><th>اليوم</th><th>تغطية الهاتف</th><th>واردة</th><th>مجابة</th><th>فائتة</th><th>مرفوضة</th><th>محظورة</th><th>صادرة</th><th>مدة الاتصال (د)</th><th>واتساب وارد</th><th>مرسلون مميزون / اليوم</th><th>ردود التطبيق</th></tr></thead>
        <tbody>{days.map(d=>{const observed=d.callsCoverage!=="unobserved";return <tr key={d.day}><td dir="ltr">{d.day}</td><td>{d.callsCoverage==="complete"?"مكتمل":d.callsCoverage==="partial"?"جزئي":"لا مزامنة"}</td><td>{showCount(observed,d.incoming)}</td><td>{showCount(observed,d.answered)}</td><td>{showCount(observed,d.missed)}</td><td>{showCount(observed,d.rejected)}</td><td>{showCount(observed,d.blocked)}</td><td>{showCount(observed,d.outgoing)}</td><td>{observed?(d.durationSeconds/60).toFixed(1):"—"}</td><td>{showCount(d.whatsappObserved,d.whatsappInbound)}</td><td>{showCount(d.whatsappObserved,d.whatsappPeople)}{d.whatsappUnknown>0&&<small>{d.whatsappUnknown} رسالة دون هوية</small>}</td><td>{showCount(d.whatsappObserved,d.whatsappOutbound)}</td></tr>;})}</tbody></table></div>
        <p className="contact-monitor-footnote">المرسلون المميزون يحسبون مرة في اليوم حسب الرقم أو معرّف واتساب المتاح؛ قد تتغير الهوية بين الأيام. بيانات واتساب المرصودة لا تعني اكتمال اليوم. المكالمات المجابة تشمل المجابة على جهاز مرتبط، والمحظور مستقل عن الوارد. لا يُعد أي تواصل حجزًا أو تحويلًا إعلانيًا دون إثبات.</p>
      </section>
      {user.role!=="marketing"&&<section className="panel">
        <div className="panel-title"><div><h2>آخر التواصل</h2><p>أحدث 120 حدثًا في الفترة المختارة — المطابقة مع جهات الاتصال المسجلة إن وُجدت.</p></div></div>
        {data.recent.length===0?<p className="crm-muted">لم تصل سجلات في الفترة المعروضة.</p>:<div className="contact-table-wrap"><table className="contact-results-table"><thead><tr><th>التوقيت</th><th>الوسيلة والحالة</th><th>الرقم</th><th>جهة الاتصال</th><th>المدة</th><th>المتابعة</th></tr></thead><tbody>{data.recent.map(e=><tr key={e.event_key}><td>{displayDate(e.occurred_at)}</td><td>{e.channel==="calls"?"هاتف":"واتساب"} · {statusLabels[e.status]||e.status}</td><td dir="ltr">{e.phone||"—"}</td><td>{e.contact_name||"غير مرتبط"}</td><td>{e.duration_seconds===null?"—":numeric(e.duration_seconds)+" ث"}</td><td>{e.needs_followup?<span className="live-comms-pill">راجع المكالمة الفائتة</span>:"—"}</td></tr>)}</tbody></table></div>}
      </section>}
      {user.role==="admin"&&<Connections report={data} onChange={reload}/>}
      <p className="live-comms-note"><ShieldCheck size={18}/> البيانات هنا خاصة بالمركز. الربط لا يسجل صوت المكالمات أو محتوى الرسائل، ولا يرد على العملاء تلقائيًا، ولا ينشئ حجوزات أو تحويلات تجريبية.</p>
    </>}
  </div>;
}

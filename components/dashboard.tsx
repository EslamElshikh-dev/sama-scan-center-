"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Bell, CalendarDays, ChevronLeft, CircleHelp, ExternalLink, Eye, Globe2, ImagePlus, Info, MapPin, MessageCircle, MousePointer2, Phone, Send, ShieldCheck, Sparkles, Target, TrendingUp, Megaphone, UsersRound, X, Search, Command, LogOut, HeartPulse } from "lucide-react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { snapshot, percentChange } from "@/lib/dashboard/snapshot";
import { GoogleComparisonChart, SearchChart, CompetitorMixChart } from "@/components/dashboard-charts";

import GrowthWorkspace from "@/components/growth-workspace";
import ContactMonitor from "@/components/crm/contact-monitor";
import ContactOverview from "@/components/crm/contact-overview";
import CRMWorkspace from "@/components/crm/workspace";
import ReferralsWorkspace from "@/components/referrals/workspace";
import type { ReferralView } from "@/lib/crm/referrals";
import { roles, type User, type CRMView } from "@/lib/crm/types";

import { dashboardNavigation as nav, canView, crmViews, referralViews, DashboardNavigation, MobileDock, RoutePalette, SectionRoutes, type DashboardView as View } from "@/components/dashboard-navigation";

const tasks = [
  { title: "تسهيل الاتصال والوصول", text: "اختبر زر الاتصال والاتجاهات من الجوال، وسجّل المكالمات المجابة والفائتة وتابع الفائتة أثناء الدوام.", owner: "الاستقبال + مدير الملف" },
  { title: "تحسين صفحات الفحوصات", text: "راجع أول شاشة في صفحات الرنين والسونار والدوبلر و3D/4D: اسم الفحص، التحضير المعتمد، وزر اتصال واضح.", owner: "المطور + المركز" },
  { title: "زيادة نقرات البحث", text: "راجع عنوان ووصف الصفحات ذات الظهور دون نقرات، وافحص الروابط ذات معاملات UTM والربط الداخلي.", owner: "المطور + مسؤول المحتوى" },
  { title: "محتوى وصور أصلية", text: "جهّز منشورين أسبوعيًا بعد مراجعة المعلومات الطبية، وأضف صورًا حديثة للمدخل والاستقبال والأجهزة بموافقة المركز.", owner: "المركز + مسؤول المحتوى" },
];
const format = (n: number, digits = 0) => new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);
const date = (iso: string) => new Intl.DateTimeFormat("ar-SA", { calendar: "gregory", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const periodLabel = (from: string, to: string) => `${date(from)} – ${date(to)}`;
const gbp = snapshot.google;
const search = snapshot.search;
const stats = [
  { title: "ضغطات الاتصال", key: "calls", icon: Phone, accent: true },
  { title: "طلبات الاتجاهات", key: "directions", icon: MapPin },
  { title: "مشاهدات الملف", key: "views", icon: Eye },
  { title: "نقرات الموقع من الملف", key: "website", icon: MousePointer2 },
] as const;
const competitors = [
  { name: "الاستشاريون للأشعة CRC", kind: "مركز أشعة", focus: "العليا · الرياض", services: "الرنين، السونار، الأشعة المقطعية", strength: "طلب موعد بخطوات واضحة", href: "https://crc-scan.com/AR/main/home_4.aspx" },
  { name: "رادكير", kind: "مركز أشعة", focus: "عدة فروع بالرياض", services: "الرنين، السونار، الأشعة المقطعية", strength: "عرض واسع للخدمات والفروع", href: "https://radcarehealth.com/" },
  { name: "المتحالف للأشعة", kind: "مركز أشعة", focus: "طريق الملك عبدالعزيز · الرياض", services: "الرنين، السونار، الأشعة المقطعية", strength: "خدمات متنقلة وحجز موعد", href: "https://allieddiagnostics.net/ar/" },
  { name: "قسم الأشعة بمستشفى دله", kind: "قسم مستشفى", focus: "الرياض", services: "الرنين، السونار، الأشعة المقطعية", strength: "نتائج الفحوصات عبر التطبيق", href: "https://www.dallah-hospital.com/Arabic/Radiology" },
  { name: "أشعة مستشفى فقيه الرياض", kind: "قسم مستشفى", focus: "الرياض", services: "الرنين، السونار، الأشعة المقطعية", strength: "عرض تفاصيل الأجهزة والفحوصات", href: "https://dsfhriyadh.fakeeh.care/facilities/radiology" },
] as const;
const overviewCards = [
  { view: "google", icon: MapPin, label: "الملف التجاري", value: date(gbp.current.to), detail: "نهاية فترة التقرير المحفوظ", tone: "teal" },
  { view: "website", icon: Globe2, label: "أداء الموقع", value: date(search.through), detail: "تاريخ تقرير Search Console المحفوظ", tone: "blue" },
  { view: "ads", icon: Megaphone, label: "قياس الإعلانات", value: "التقرير اليومي", detail: "الضغطات والوارد وتكلفة الحجز", tone: "gold" },
  { view: "competitors", icon: UsersRound, label: "مشهد المنافسة", value: "5 جهات", detail: "3 مراكز أشعة وقسمان بمستشفيات", tone: "violet" },
  { view: "improvements", icon: Sparkles, label: "فرص التحسين", value: "4 أولويات", detail: "التواصل، صفحات الفحوصات، البحث والمحتوى", tone: "green" },
  { view: "publisher", icon: Send, label: "النشر الجماعي", value: "3 قنوات", detail: "جهّز منشورًا وعاين توزيعه على الصفحات", tone: "coral" },
  { view: "channels", icon: MessageCircle, label: "قنوات المركز", value: "13 منشورًا", detail: "سجل المنشورات الظاهرة في الملف وقت التقرير", tone: "slate" },
] as const;
function Metric({title, value, previous, icon: Icon, accent = false}: {title:string;value:number;previous:number;icon:typeof Phone;accent?:boolean}) {
  const delta = percentChange(value, previous);
  return <article className={`metric ${accent ? "metric-accent" : ""}`}><div className="metric-top"><span>{title}</span><span className="metric-icon"><Icon size={19}/></span></div><strong className="metric-value" dir="ltr">{format(value)}</strong><div className="metric-change"><span className="delta positive" dir="ltr">+{format(delta ?? 0, 1)}% <TrendingUp size={13}/></span><span>{format(previous)} سابقًا</span></div></article>;
}
function PeriodNote() { return <div className="filterbar"><div className="period"><CalendarDays size={17}/><span>فترة الملف: {periodLabel(gbp.current.from, gbp.current.to)}</span></div><div className="filter-status"><span>تقرير موثق بتاريخ {date(snapshot.issued)} · بيانات محفوظة</span></div></div>; }
export default function Dashboard({user}:{user:User}) {
  const allowed = (id:string) => canView(user.role,id);
  const [paletteOpen,setPaletteOpen]=useState(false);
  useEffect(()=>{const shortcut=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!document.querySelector("[data-slot=dialog-content]")){event.preventDefault();setPaletteOpen(true);}};window.addEventListener("keydown",shortcut);return()=>window.removeEventListener("keydown",shortcut);},[]);
  const [view, updateView] = useState<View>(user.role==="marketing"?"overview":"today");
  const [crmInitialFilter,setCRMInitialFilter] = useState("");
  function setView(next:View, initialFilter="") { if(!allowed(next))return;setCRMInitialFilter(initialFilter);updateView(next);if(new URLSearchParams(window.location.search).get("view")!==next)window.history.pushState(null,"",`/dashboard?view=${next}`);window.scrollTo({top:0,behavior:"instant"}); }
  useEffect(()=>{
    const readView=()=>{const value=(new URLSearchParams(window.location.search).get("view")||(user.role==="marketing"?"overview":"today")) as View;if(canView(user.role,value)){setCRMInitialFilter("");updateView(value);}};
    readView();window.addEventListener("popstate",readView);return()=>window.removeEventListener("popstate",readView);
  },[user.role]);
  const isCRM = crmViews.includes(view);
  const isReferrals = referralViews.includes(view);
  const [notificationOpen, setNotificationOpen] = useState(true);
  const [greetingAvailable, setGreetingAvailable] = useState(true);
  const notificationTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!notificationOpen) return;
    const dismiss = () => { setNotificationOpen(false); setGreetingAvailable(false); };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Node && notificationTrigger.current?.contains(event.target)) return;
      dismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    const timeout = window.setTimeout(dismiss, 15000);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown);
    return () => { window.clearTimeout(timeout); document.removeEventListener("click", onClick, true); document.removeEventListener("keydown", onKeyDown); };
  }, [notificationOpen]);
  const [clock, setClock] = useState("");
  const [todayLabel,setTodayLabel]=useState("");
  const [targets, setTargets] = useState<string[]>(["ملف Google", "فيسبوك", "إنستغرام"]);
  const [distribution, setDistribution] = useState(false);
  const [help, setHelp] = useState(false);
  const [body, setBody] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const time = () => {setClock(new Intl.DateTimeFormat("ar-SA", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date()));setTodayLabel(new Intl.DateTimeFormat("ar-SA",{calendar:"gregory",timeZone:"Asia/Riyadh",weekday:"long",day:"numeric",month:"long"}).format(new Date()));};
    time(); const tick = window.setInterval(time, 60000);
    return () => { window.clearInterval(tick); };
  }, []);
  const active = nav.find(n => n.id === view)!;
  function selectImage(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 4 * 1024 * 1024) { alert("اختر صورة JPG أو PNG حتى 4 ميجابايت."); return; }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === "string") { setImage(reader.result); setImageName(file.name); } };
    reader.readAsDataURL(file);
  }
  async function copyPost() { try { await navigator.clipboard.writeText(body); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { alert("تعذّر النسخ، حدّد النص وانسخه يدويًا."); } }
  return <SidebarProvider className="studio-shell" style={{ "--sidebar-width": "17.5rem" } as React.CSSProperties}>
    <Sidebar side="right" className="sama-sidebar studio-sidebar"><SidebarHeader className="brand"><span className="studio-brand-logo"><Image src="/sama-scan-logo.png" width={160} height={160} alt="شعار سما سكان"/></span><div><strong>سما سكان<span className="studio-brand-dot"/></strong><span>مساحة إدارة المركز</span><small>SAMA SCAN · CRM</small></div></SidebarHeader><SidebarContent>
      <button type="button" className="studio-sidebar-search" onClick={()=>setPaletteOpen(true)}><Search size={17}/><span>انتقل إلى قسم…</span><kbd>⌘ K</kbd></button>
      <DashboardNavigation view={view} role={user.role} onSelect={setView}/>
      <div className="crm-sidebar-note"><span className="studio-sidebar-note-icon"><HeartPulse size={22}/></span><div><strong>كل خطوة، عناية.</strong><span>مساحة واحدة لفريق متكامل</span></div><div className="studio-sidebar-note-line" aria-hidden="true"/></div>
    </SidebarContent><SidebarFooter className="sidebar-bottom"><div className="user-avatar">{user.displayName.slice(0,1)}</div><div><strong>{user.displayName}</strong><span><i/>{roles[user.role]}</span></div><ShieldCheck size={18}/></SidebarFooter></Sidebar>
    <SidebarInset className="app-main"><header className="topbar"><div className="breadcrumb"><SidebarTrigger aria-label="فتح قائمة التنقل" className="mobile-menu"/><button className="breadcrumb-home" onClick={() => setView(user.role==="marketing"?"overview":"today")}>مساحة سما سكان</button><ChevronLeft size={15}/><strong><active.icon size={15}/>{active.title}</strong></div><div className="topbar-tools"><button className="studio-command-button" type="button" onClick={()=>setPaletteOpen(true)} aria-label="البحث والتنقل السريع"><Search size={17}/><span>ابحث عن مسارك</span><kbd><Command size={11}/> K</kbd></button><a href="/" target="_blank" rel="noreferrer"><Globe2 size={16}/><span>زيارة الموقع</span><ExternalLink size={13}/></a><span className="riyadh-clock" suppressHydrationWarning><i/>{clock || "الرياض"}</span>
      <div className="notification-wrap"><button ref={notificationTrigger} className={`icon-button notification-trigger ${greetingAvailable ? "has-notification" : ""}`} type="button" onClick={() => { if (notificationOpen) setGreetingAvailable(false); setNotificationOpen(v => !v); }} aria-label="الإشعارات" aria-expanded={notificationOpen} aria-controls="sama-notifications"><Bell size={21}/>{greetingAvailable && <i className="notification-dot" aria-hidden="true"/>}</button>{notificationOpen && <div className="notification-popover" id="sama-notifications" role="status"><div className="notification-head"><span><Bell size={16}/> الإشعارات</span><button type="button" onClick={() => setNotificationOpen(false)} aria-label="إغلاق الإشعارات"><X size={17}/></button></div>{greetingAvailable ? <div className="notification-greeting"><span className="notification-avatar" aria-hidden="true">🧑🏻‍⚕️</span><div><strong>نورت يا دكتور</strong><p>أهلًا بك في سما سكان. يومك ومتابعاتك في مكان واحد.</p></div><span className="notification-lifetime" aria-hidden="true"/></div> : <p className="notification-empty">لا توجد إشعارات جديدة الآن</p>}</div>}</div>
      <form action="/api/dashboard/logout" method="post"><button className="studio-logout" type="submit" aria-label="تسجيل الخروج" title="تسجيل الخروج"><LogOut size={17}/><span>خروج</span></button></form><button className="icon-button" onClick={() => setHelp(true)} aria-label="تعريف المقاييس"><CircleHelp size={20}/></button></div></header>
      <main id="dashboard-workspace" className="workspace"><div className="page-heading"><div className="studio-heading-content"><span className={`studio-heading-icon nav-tone-${active.tone}`}><active.icon size={26}/></span><div><span className="eyebrow">SAMA SCAN · {(isCRM||isReferrals)?"RELATIONSHIP MANAGEMENT":"DIGITAL GROWTH"}</span><h1>{view==="today"?"يومك أوضح، وفريقك أقرب":view === "overview" ? "صورة أوضح لأداء المركز" : active.title}</h1><p>{isReferrals?"علاقات مهنية أوضح، وزيارات منظّمة، ونتائج إحالات قابلة للقياس.":isCRM?"تواصل أوضح، مواعيد منظّمة، ومتابعة لكل خطوة.":view === "publisher" ? "تجربة توزيع منشور واحد على قنوات المركز." : "أرقام الأداء، الاتجاهات، وخطوات النمو في مساحة واحدة."}</p></div></div>{!isCRM&&!isReferrals&&view !== "publisher" && <button className="button primary" onClick={() => setView("publisher")}><Send size={17}/> النشر الجماعي</button>}{(isCRM||isReferrals)&&<div className="studio-date-card"><span className="studio-date-icon"><CalendarDays size={20}/></span><div><small>توقيت الرياض</small><strong suppressHydrationWarning>{todayLabel||"يوم جديد، فرص جديدة"}</strong></div></div>}</div>
      <SectionRoutes view={view} role={user.role} onSelect={setView}/>
      {view === "growth" && <GrowthWorkspace/>}
      {isCRM&&<CRMWorkspace key={`${view}:${crmInitialFilter}`} view={view as CRMView} user={user} initialFilter={crmInitialFilter} onNavigate={setView}/>}
      {isReferrals&&<ReferralsWorkspace key={view} view={view as ReferralView} user={user}/>}
      {view === "overview" && <>
        <ContactOverview onOpenDetails={() => setView("ads")}/>
        <section className="overview-hub" aria-labelledby="overview-hub-title">
          <div className="overview-hub-head"><h2 id="overview-hub-title">تقارير وأقسام الأداء</h2></div>
          <div className="overview-grid">{overviewCards.map(card =>
            <button className={`overview-card tone-${card.tone}`} type="button" key={card.view} onClick={() => setView(card.view)}>
              <span className="overview-card-top"><span className="overview-card-icon"><card.icon size={21}/></span><span className="overview-card-arrow"><ChevronLeft size={18}/></span></span>
              <span className="overview-card-label">{card.label}</span>
              <strong>{card.value}</strong>
              <span className="overview-card-detail">{card.detail}</span>
            </button>
          )}</div>
        </section>
      </>}
      {view === "google" && <>
        <PeriodNote/>
        <div className="metrics-grid">{stats.map(s => <Metric key={s.key} title={s.title} value={gbp.current[s.key]} previous={gbp.previous[s.key]} icon={s.icon} accent={"accent" in s && s.accent}/>)}</div>
        <section className="panel">
          <div className="panel-title">
            <div><h2>التفاعل مع الملف التجاري</h2><p>مقارنة فترتين من 32 يومًا</p></div>
            <span className="source-tag">تقرير {date(snapshot.issued)}</span>
          </div>
          <div className="chart-legend"><span><i className="navy"/>الفترة السابقة</span><span><i className="cyan"/>الفترة الأحدث في التقرير</span></div>
          <GoogleComparisonChart/>
        </section>
        <section className="panel data-table"><div className="panel-title"><div><h2>المقارنة التفصيلية</h2><p>{periodLabel(gbp.previous.from, gbp.previous.to)} مقابل {periodLabel(gbp.current.from, gbp.current.to)}</p></div></div><Table><TableHeader><TableRow><TableHead>المقياس</TableHead><TableHead>السابقة</TableHead><TableHead>الحالية</TableHead><TableHead>التغير</TableHead></TableRow></TableHeader><TableBody>{stats.map(s => <TableRow key={s.key}><TableCell>{s.title}</TableCell><TableCell>{format(gbp.previous[s.key])}</TableCell><TableCell>{format(gbp.current[s.key])}</TableCell><TableCell><span className="delta positive" dir="ltr">+{format(percentChange(gbp.current[s.key], gbp.previous[s.key]) ?? 0, 1)}%</span></TableCell></TableRow>)}</TableBody></Table><p className="small-note">ضغطات الاتصال ليست مكالمات مجابة، وطلبات الاتجاهات ليست زيارات مؤكدة. لم تدخل بيانات 27–29 سبتمبر غير المكتملة في هذه المقارنة.</p></section>
      </>}
      {view === "website" && <><div className="filterbar"><div className="period"><CalendarDays size={17}/> Search Console حتى {date(search.through)}</div><span className="filter-status">آخر بيانات {date(search.through)}</span></div><div className="metrics-grid"><article className="metric metric-accent"><div className="metric-top">نقرات البحث <MousePointer2 size={19}/></div><strong className="metric-value">{format(search.clicks)}</strong><span className="small-note">حتى 29 سبتمبر</span></article><article className="metric"><div className="metric-top">مرات الظهور <Eye size={19}/></div><strong className="metric-value">{format(search.impressions)}</strong><span className="small-note">حتى 29 سبتمبر</span></article><article className="metric"><div className="metric-top">نسبة النقر <Target size={19}/></div><strong className="metric-value">{format(search.ctr,2)}%</strong><span className="small-note">النقرات ÷ الظهور</span></article><article className="metric"><div className="metric-top">متوسط الموضع <TrendingUp size={19}/></div><strong className="metric-value">{format(search.position,2)}</strong><span className="small-note">الأقل أفضل</span></article></div><section className="panel data-table"><div className="panel-title"><div><h2>مقارنة أسبوعين مكتملين</h2><p>{periodLabel(search.week.previous.from,search.week.previous.to)} مقابل {periodLabel(search.week.current.from,search.week.current.to)}</p></div></div><Table><TableHeader><TableRow><TableHead>المقياس</TableHead><TableHead>السابق</TableHead><TableHead>الأحدث</TableHead><TableHead>التغير</TableHead></TableRow></TableHeader><TableBody><TableRow><TableCell>ظهور الموقع</TableCell><TableCell>261</TableCell><TableCell>342</TableCell><TableCell><span className="delta positive" dir="ltr">+31.0%</span></TableCell></TableRow><TableRow><TableCell>نقرات البحث</TableCell><TableCell>10</TableCell><TableCell>5</TableCell><TableCell><span className="delta negative" dir="ltr">−50.0%</span></TableCell></TableRow></TableBody></Table><SearchChart/></section><section className="panel"><h2>التواصل من الموقع</h2><p className="small-note">زيارات الموقع وضغطات الهاتف وواتساب والاتجاهات داخله غير متاحة في التقرير الأخير. الأرقام أعلاه من البحث، وليست جلسات موقع أو حجوزات.</p></section></>}
      {view === "ads" && <ContactMonitor user={user} onNavigate={setView}/>}
      {view === "competitors" && <><div className="section-intro"><span className="eyebrow">RIYADH · RADIOLOGY LANDSCAPE</span><h2>خمس جهات تقدم فحوصات مماثلة بالرياض</h2><p>مقارنة الخدمات وطريقة عرضها في المواقع الرسمية.</p></div><div className="competitor-layout"><section className="panel competitor-summary"><div className="panel-title"><div><h2>توزيع جهات المقارنة</h2><p>حسب طبيعة الجهة</p></div><UsersRound size={20}/></div><CompetitorMixChart/><div className="mix-legend"><span><i className="cyan"/>3 مراكز أشعة</span><span><i className="navy"/>2 أقسام مستشفيات</span></div></section><section className="panel competitor-insight"><span className="eyebrow">فرصة سما سكان</span><h2>صفحة الخدمة المختصرة، مع تواصل فوري.</h2><p>ركّز في أول شاشة من كل فحص على اسمه، والتحضير المعتمد، وموقع المربع، وزر اتصال واضح. المنافسة على رحلة الحجز وسهولة الوصول، لا على عدد الخدمات وحده.</p><button className="button outline" onClick={()=>setView("improvements")}>استعرض خطة التحسين <Target size={16}/></button></section></div><div className="competitor-cards">{competitors.map((c,i)=><article className="competitor-card" key={c.name}><div className="competitor-top"><span className="competitor-rank">{String(i+1).padStart(2,"0")}</span><span className="badge neutral">{c.kind}</span></div><h3>{c.name}</h3><p className="competitor-place"><MapPin size={14}/>{c.focus}</p><div className="competitor-service">{c.services}</div><div className="competitor-bottom"><span>{c.strength}</span><a href={c.href} target="_blank" rel="noreferrer" aria-label={`زيارة موقع ${c.name}`}><ExternalLink size={16}/></a></div></article>)}</div></>}
      {view === "improvements" && <><div className="plan-heading"><div><Target size={26}/><div><h2>خطة التحسين</h2><p>أولويات عملية للموقع والملف التجاري.</p></div></div></div><div className="tasks-grid">{tasks.map((t,i) => <article className="task-card" key={t.title}><div className="task-number">{String(i+1).padStart(2,"0")}</div><div className="task-body"><span className="badge neutral">أولوية {String(i+1).padStart(2,"0")}</span><h3>{t.title}</h3><p>{t.text}</p><div className="task-footer">{t.owner}</div></div></article>)}</div></>}
      {view === "publisher" && <div className="editor-grid"><section className="panel editor-panel"><div className="panel-title"><div><h2>منشور واحد، صفحات متعددة</h2><p>تصور لواجهة توزيع المحتوى من مكان واحد</p></div><span className="badge neutral">معاينة</span></div>
        <div className="publish-channels">{["ملف Google", "فيسبوك", "إنستغرام"].map((name,i)=><label className={`publish-channel ${targets.includes(name)?"selected":""}`} key={name}><input type="checkbox" checked={targets.includes(name)} onChange={e=>setTargets(e.target.checked?[...targets,name]:targets.filter(t=>t!==name))}/><span className={`platform-dot platform-${i}`}>{["G","f","◎"][i]}</span><span>{name}<small>قناة ضمن تصور النشر الجماعي</small></span></label>)}</div>
        <label className="field-label" htmlFor="post-body">نص المنشور</label><textarea id="post-body" value={body} onChange={e=>setBody(e.target.value)} maxLength={1500} placeholder="اكتب نصًا يوضح الفحص ودعوة تواصل واحدة…"/><div className="text-meta"><span>راجع المعلومات الطبية مع المركز.</span><span dir="ltr">{body.length} / 1,500</span></div>
        <label className="upload-zone" htmlFor="post-image"><ImagePlus size={27}/><strong>{imageName || "اختيار صورة للمعاينة"}</strong><span>JPG أو PNG حتى 4 ميجابايت</span></label><input id="post-image" type="file" accept="image/jpeg,image/png" className="sr-only" onChange={e=>selectImage(e.target.files?.[0])}/>
        <div className="editor-actions"><button className="button primary" disabled={!body.trim()||targets.length===0} onClick={()=>setDistribution(true)}><Send size={16}/> معاينة النشر إلى {targets.length} قنوات</button><button className="button outline" disabled={!body.trim()} onClick={()=>void copyPost()}>{copied ? "تم النسخ" : "نسخ النص"}</button></div></section>
        <aside className="post-preview-wrap"><div className="preview-heading"><Eye size={17}/> معاينة المحتوى</div><article className="post-preview"><div className="post-author"><Image src="/sama-scan-icon.png" width={42} height={42} alt=""/><div><strong>مركز سما سكان للأشعة</strong><span>شكل المنشور قبل الإرسال</span></div></div><p className="post-copy">{body || "نص المنشور سيظهر هنا أثناء الكتابة."}</p>{image ? <Image unoptimized width={1200} height={900} className="post-image" src={image} alt="معاينة صورة المنشور"/> : <div className="preview-empty"><ImagePlus size={40}/><span>مساحة الصورة</span></div>}</article><div className="preview-guidance"><ShieldCheck size={20}/><p>يمكن معاينة شكل التوزيع هنا. النسخ اليدوي متاح للنص.</p></div></aside></div>}
      {view === "channels" && <><div className="connections-grid"><article className="connection-card"><div className="connection-card-top"><Globe2 size={26}/><span className="badge neutral">بيانات تقرير</span></div><h3>ملف Google التجاري</h3><p>المقاييس المعروضة من تقرير محفوظ بتاريخ 29 سبتمبر.</p><button className="text-button" onClick={()=>setView("google")}>عرض الأرقام ←</button></article><article className="connection-card"><div className="connection-card-top"><Eye size={26}/><span className="badge neutral">بيانات تقرير</span></div><h3>بحث الموقع</h3><p>الظهور والنقرات من Google Search Console كما وثقها التقرير.</p><button className="text-button" onClick={()=>setView("website")}>عرض الأرقام ←</button></article><article className="connection-card"><div className="connection-card-top"><Send size={26}/><span className="badge neutral">غير متصل للنشر</span></div><h3>الصفحات الاجتماعية</h3><p>النشر الجماعي غير مفعل. يمكن تجهيز المنشور هنا ثم نسخه للنشر اليدوي.</p><button className="text-button" onClick={()=>setView("publisher")}>تجهيز منشور ←</button></article></div><section className="panel"><h2>آخر المنشورات الموثقة</h2><p className="small-note">ظهر في الملف التجاري {snapshot.posts.count} منشورًا وقت استخراج التقرير؛ {snapshot.posts.callCta} بزر الاتصال و{snapshot.posts.learnMoreCta} بزر معرفة المزيد. العدد لا يعني أن كلها نُشرت خلال فترة المقارنة.</p></section></>}
      <footer className="workspace-footer studio-footer"><span className="footer-brand"><Image src="/sama-scan-icon.png" width={42} height={42} alt=""/><span><strong>سما سكان</strong><small>وضوح في الصورة، وعناية في كل خطوة.</small></span></span><div className="footer-meta"><button onClick={()=>setHelp(true)}>كيف نقرأ الأرقام؟ <Info size={14}/></button><a className="developer-signature" href="https://eslam-elshikh.com" target="_blank" rel="noopener noreferrer" aria-label="موقع المهندس إسلام الشيخ — تصميم وتطوير، يفتح في تبويب جديد"><span className="studio-code-mark" aria-hidden="true"><Image src="/eslam-elshikh-mark.png" width={32} height={32} alt=""/></span><span className="signature-copy">تصميم وتطوير <strong>المهندس إسلام الشيخ</strong></span><ExternalLink className="signature-link-icon" size={14} aria-hidden="true"/></a></div></footer></main></SidebarInset>
      <MobileDock view={view} role={user.role} onSelect={setView}/>
      {paletteOpen&&<RoutePalette role={user.role} onClose={()=>setPaletteOpen(false)} onSelect={setView}/>}
      <Dialog open={distribution} onOpenChange={setDistribution}><DialogContent dir="rtl" className="review-dialog"><DialogHeader><DialogTitle>معاينة النشر الجماعي</DialogTitle><DialogDescription>تصور طريقة توزيع المنشور على القنوات المختارة.</DialogDescription></DialogHeader><div className="review-text">{body}</div><div className="review-targets">{targets.map(t=><div key={t}><span className="platform-dot">{t.slice(0,1)}</span><span>{t}<small>معاينة الصفحة</small></span><span className="badge neutral">معاينة</span></div>)}</div><button className="button primary" onClick={()=>setDistribution(false)}>إغلاق المعاينة</button></DialogContent></Dialog>
      <Dialog open={help} onOpenChange={setHelp}><DialogContent dir="rtl" className="method-dialog"><DialogHeader><DialogTitle>قراءة الأرقام بدقة</DialogTitle><DialogDescription>{snapshot.source}</DialogDescription></DialogHeader><dl><dt>ضغطات الاتصال</dt><dd>ضغط على زر الهاتف في الملف التجاري، ولا يثبت الرد أو الحجز.</dd><dt>طلبات الاتجاهات</dt><dd>طلب إرشادات الوصول؛ لا يثبت زيارة المركز.</dd><dt>نقرات المحادثة</dt><dd>9 ضغطات في ملف Google خلال سبتمبر حتى 29 منه؛ ليست قياسًا لواتساب الموقع.</dd><dt>نسب التحسن</dt><dd>مقارنة فترتين مكتملتين من 32 يومًا: 25 يوليو إلى 25 أغسطس و26 أغسطس إلى 26 سبتمبر. النسبة هي الفرق ÷ القيمة السابقة × 100.</dd><dt>بحث الموقع</dt><dd>بيانات Search Console حتى 29 سبتمبر، وفترة مختلفة عن مقارنة الملف التجاري. لا نجمع النقرات كمستخدمين فريدين.</dd></dl></DialogContent></Dialog>
  </SidebarProvider>;
}

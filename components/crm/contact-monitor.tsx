"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, MessageCircle, Phone, RefreshCw, Plus, LoaderCircle, Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { crmRequest } from "@/lib/crm/client";
import { displayDate, riyadhDay, trafficLabels, type User } from "@/lib/crm/types";
import ContactDailyReport, { type ContactDailyData } from "./contact-daily-report";
import { BookingCostReportPanel } from "./booking-cost-report";
import { samaCampaignKey } from "@/lib/crm/booking-cost";

type Counts = { phone_clicks: number; whatsapp_clicks: number; phone_sessions: number; whatsapp_sessions: number;
  phone_initial_clicks: number; whatsapp_initial_clicks: number; initial_contact_sessions: number; followup_clicks: number;
  confirmed_calls: number; confirmed_whatsapp: number; booking_requests: number; booked: number; attended: number };
export type MeasurementScope = "sama_campaign" | "all";
export type ContactData = { from: string; to: string; scope: MeasurementScope; measurementVersion: number; updatedAt: string; metrics: Counts;
  daily: { day: string; phone_clicks: number; whatsapp_clicks: number; followup_clicks: number; contact_sessions: number;
    booking_requests: number; ad_spend: number | null; spend_updated_at: string | null;
    received_calls?: number; received_whatsapp?: number; undated_received?: number }[];
  quality: { latest_received_at: string | null; latest_occurred_at: string | null; client_timed_events: number;
    server_timed_events: number; delayed_events: number; unassigned_paid_clicks: number };
  sources: (Counts & { channel: string })[];
  recent: { created_at: string; occurred_at: string; purpose: string; kind: "phone" | "whatsapp"; reference: string; page_path: string; channel: string; campaign: string; confirmed: boolean }[] };
const labels: Record<string, string> = { ...trafficLabels, unknown: "غير معروف" };
const cards = [
  { key: "phone_initial_clicks", label: "ضغطات اتصال أولي", icon: Phone, note: "ضغطات محفوظة من الموقع؛ لا تثبت الرد على المكالمة" },
  { key: "whatsapp_initial_clicks", label: "ضغطات واتساب أولي", icon: MessageCircle, note: "ضغطات محفوظة من الموقع؛ لا تثبت إرسال الرسالة" },
  { key: "initial_contact_sessions", label: "جلسات بدأت التواصل", icon: Phone, note: "الجلسة التي تضغط الوسيلتين تُحسب مرة واحدة هنا" },
  { key: "booking_requests", label: "طلبات حجز محفوظة", icon: CalendarCheck, note: "نجح حفظ الطلب في الخادم؛ الموعد ينتظر التأكيد" },
  { key: "followup_clicks", label: "ضغطات متابعة حجز", icon: MessageCircle, note: "مستقلة عن نقرات التواصل الأولي أعلاه" },
  { key: "booked", label: "مواعيد مؤكدة مسجلة", icon: CalendarCheck, note: "حسب سجل المواعيد؛ لا تمثل كل الوارد الهاتفي" },
] as const;

function ReceivedContactForm({ reference, kind, onClose, onSaved }: {
  reference: string; kind: "phone" | "whatsapp"; onClose: () => void; onSaved: () => void;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState({ name: "", phone: "", exam: "", kind, channel: "unknown", campaign: "", reference });
  const [receivedOn, setReceivedOn] = useState(riyadhDay);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (key: keyof typeof form, value: string) => setForm(current => ({ ...current, [key]: value }));
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await crmRequest("contact_record", {
        request_id: requestId, ...form, received_on: receivedOn || null,
        campaign: form.channel === "google_ads" && !form.reference ? form.campaign : "",
      });
      onSaved();
    }
    catch (error) { setError(error instanceof Error ? error.message : "تعذّر الحفظ"); }
    finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent dir="rtl" className="crm-dialog"><DialogHeader>
      <DialogTitle>سجّل تواصلًا وصل فعلًا</DialogTitle>
      <DialogDescription>بعد استلام المكالمة أو الرسالة: يُنشأ طلب في CRM ومهمة متابعة لتأكيد الموعد. استخدم النموذج مرة واحدة لكل طلب جديد.</DialogDescription>
    </DialogHeader><form className="crm-form" onSubmit={submit}>
      <label className="crm-field"><span>اسم العميل *</span><input required minLength={2} maxLength={100} autoComplete="off" value={form.name} onChange={event => update("name", event.target.value)}/></label>
      <label className="crm-field"><span>رقم الجوال *</span><input required type="tel" inputMode="tel" dir="ltr" placeholder="05xxxxxxxx" maxLength={25} autoComplete="off" value={form.phone} onChange={event => update("phone", event.target.value)}/></label>
      <label className="crm-field"><span>وسيلة التواصل الفعلية *</span><select value={form.kind} onChange={event => update("kind", event.target.value)}><option value="phone">اتصال وارد</option><option value="whatsapp">رسالة واتساب واردة</option></select></label>
      <label className="crm-field"><span>يوم أول تواصل · الرياض</span><input type="date" aria-label="يوم أول تواصل" max={riyadhDay()} value={receivedOn} onChange={event => setReceivedOn(event.target.value)} /><small>اختر يوم وصول المكالمة أو الرسالة. اتركه فارغًا إذا كان غير معلوم.</small></label>
      <label className="crm-field"><span>الفحص المطلوب *</span><select required value={form.exam} onChange={event => update("exam", event.target.value)}><option value="">اختر الفحص</option>{["رنين مغناطيسي", "سونار", "دوبلر", "سونار 3D / 4D"].map(exam => <option key={exam}>{exam}</option>)}</select></label>
      <label className="crm-field"><span>مرجع التواصل · اختياري</span><input dir="ltr" maxLength={15} pattern="SC-[a-fA-F0-9]{12}" placeholder="SC-XXXXXXXXXXXX" value={form.reference} onChange={event => update("reference", event.target.value.toUpperCase())}/></label>
      <label className="crm-field"><span>كيف عرف المركز؟</span><select disabled={Boolean(form.reference)} value={form.channel} onChange={event => update("channel", event.target.value)}>{["unknown", "google_ads", "google_business_profile", "google_organic", "social", "referral", "direct"].map(channel => <option key={channel} value={channel}>{labels[channel]}</option>)}</select></label>
      {form.channel === "google_ads" && !form.reference && <label className="crm-field crm-full"><span>الحملة التي وصل منها التواصل</span><select value={form.campaign} onChange={event => update("campaign", event.target.value)}><option value="">غير محددة · لا تُنسب لحملة بالتخمين</option><option value={samaCampaignKey}>حملة سما سكان الحالية · 24332875672</option></select><small>حددها فقط بعد التأكد من مصدر الإعلان. مرجع الموقع يربط الحملة تلقائيًا عند توفره.</small></label>}
      <p className="crm-muted crm-full">انسخ المرجع من رسالة واتساب لربطه بالصفحة ومصدر الوصول تلقائيًا. دون مرجع، اختر المصدر حسب إفادة العميل واتركه غير معروف إن لم يؤكده.</p>
      {error && <p className="crm-error crm-full" role="alert">{error}</p>}
      <div className="crm-dialog-actions crm-full"><button className="button primary" type="submit" disabled={busy}>{busy ? <LoaderCircle size={17} className="crm-spin"/> : <Check size={17}/>} {busy ? "جارٍ الحفظ…" : "حفظ التواصل وإنشاء المتابعة"}</button><button className="button outline" type="button" disabled={busy} onClick={onClose}>إلغاء</button></div>
    </form></DialogContent>
  </Dialog>;
}

export default function ContactMonitor({ user, onNavigate }: { user: User; onNavigate: (view: "inquiries"|"livecomms") => void }) {
  const [from, setFrom] = useState(riyadhDay);
  const [to, setTo] = useState(riyadhDay);
  const [scope, setScope] = useState<MeasurementScope>("sama_campaign");
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<ContactData | null>(null);
  const [daily, setDaily] = useState<ContactDailyData | null>(null);
  const [dailyError, setDailyError] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [editor, setEditor] = useState<{ reference: string; kind: "phone" | "whatsapp" } | null>(null);
  const canRecord = user.role !== "marketing";
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>; let running = false;
    async function update() {
      if (document.hidden || running || controller.signal.aborted) return;
      running = true;
      try {
        const [metrics, report] = await Promise.allSettled([
          crmRequest<{ data: ContactData }>("contact_metrics", { from, to, scope }, controller.signal),
          crmRequest<{ data: ContactDailyData }>("contact_daily_report", { from, to }, controller.signal),
        ]);
        if (!controller.signal.aborted) {
          if (metrics.status === "fulfilled") {
            if (metrics.value.data.measurementVersion !== 2) setError("إصدار القياس في الخادم لم يكتمل تحديثه بعد");
            else { setData(metrics.value.data); setError(""); }
          }
          else setError(metrics.reason instanceof Error ? metrics.reason.message : "تعذّر تحديث القياس");
          if (report.status === "fulfilled") { setDaily(report.value.data); setDailyError(""); }
          else setDailyError(report.reason instanceof Error ? report.reason.message : "تعذّر تحديث المطابقة");
        }
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "تعذّر تحديث البيانات");
      } finally {
        running = false;
        if (!controller.signal.aborted) timer = setTimeout(update, 15000);
      }
    }
    const visible = () => { clearTimeout(timer); void update(); };
    void update(); document.addEventListener("visibilitychange", visible);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener("visibilitychange", visible); };
  }, [from, to, scope, refresh]);
  const current = data?.from === from && data.to === to && data.scope === scope && data.measurementVersion === 2 ? data : null;
  const currentDaily = daily?.from === from && daily.to === to ? daily : null;
  const selectDay = (offset: number) => { const day = riyadhDay(new Date(Date.now() - offset * 86400000)); setFrom(day); setTo(day); };
  return <div className="contact-monitor">
    <section className="panel contact-campaign"><div><h3>قياس التواصل الحقيقي من الجوال</h3><p>شاهد المكالمات الفعلية وأحداث واتساب منفصلة عن ضغطات الإعلان.</p></div><button className="button outline" type="button" onClick={()=>onNavigate("livecomms")}><Phone size={17}/> سجل التواصل الفعلي</button></section>
    <section className="panel contact-campaign">
      <div><span className="eyebrow">قياس سما سكان · بتوقيت الرياض</span><h2>التواصل من الموقع يومًا بيوم</h2><p>{scope === "sama_campaign" ? "حملة بحث سما سكان · 24332875672" : "كل مصادر الموقع"} · الاتصال والواتساب: <b dir="ltr">0559617558</b></p></div>
      <div className="contact-channel-status"><span>تسجيل آلي للضغطات وطلبات النموذج</span><span>المكالمات المباشرة من الإعلان تُقاس في Google Ads</span></div>
    </section>
    <div className="contact-monitor-toolbar">
      <label>نطاق القياس <select aria-label="نطاق قياس التواصل" value={scope} onChange={event => setScope(event.target.value as MeasurementScope)}><option value="sama_campaign">حملة سما سكان فقط</option><option value="all">كل مصادر الموقع</option></select></label>
      <label>من <input aria-label="بداية فترة القياس" type="date" value={from} max={to} onChange={event => setFrom(event.target.value)}/></label>
      <label>إلى <input aria-label="نهاية فترة القياس" type="date" value={to} min={from} max={riyadhDay()} onChange={event => setTo(event.target.value)}/></label>
      <button className="button outline" onClick={() => selectDay(0)}>اليوم</button>
      <button className="button outline" onClick={() => selectDay(1)}>أمس</button>
      <button className="button outline" onClick={() => selectDay(2)}>أول أمس</button>
      <button className="button outline" onClick={() => { setFrom(riyadhDay(new Date(Date.now() - 3 * 86400000))); setTo(riyadhDay(new Date(Date.now() - 86400000))); }}>آخر ٣ أيام مكتملة</button>
      <button className="button outline" aria-label="تحديث القياس" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16}/> تحديث</button>
      {canRecord && <button className="button primary" onClick={() => { setSaved(false); setEditor({ reference: "", kind: "phone" }); }}><Plus size={17}/> سجّل تواصلًا واردًا</button>}
    </div>
    <p className="contact-monitor-status" role="status">{error ? `تعذّر التحديث: ${error}. الأرقام الظاهرة هي آخر بيانات محفوظة.` : current ? `آخر تحديث ${displayDate(current.updatedAt)} · تحديث تلقائي كل ١٥ ثانية أثناء فتح الصفحة` : "جارٍ تحميل القياس الفعلي…"}</p>
    {saved && <div className="contact-saved" role="status"><Check size={18}/> حُفظ التواصل وأنشئت مهمة متابعة في CRM. <button onClick={() => onNavigate("inquiries")}>افتح الطلبات لإتمام الحجز</button></div>}
    {current ? <>
      <div className="contact-metrics-grid">{cards.map(card => <article className="metric" key={card.key}><div className="metric-top"><span>{card.label}</span><card.icon size={19}/></div><strong className="metric-value" dir="ltr">{current.metrics[card.key]}</strong><p>{card.note}</p></article>)}</div>
      <section className="panel"><div className="panel-title"><div><h2>القياس اليومي المحفوظ</h2><p>الاتصال والواتساب للتواصل الأولي، والمتابعة مستقلة. أعداد الجلسات لا تعني أشخاصًا مختلفين، ولا تُجمع مع الضغطات.</p></div></div>
        <div className="contact-table-wrap"><table className="contact-results-table"><thead><tr><th>اليوم · الرياض</th><th>ضغطة اتصال</th><th>ضغطة واتساب</th><th>جلسات التواصل</th><th>متابعة</th><th>نماذج حجز</th><th>اتصال وارد مسجّل</th><th>واتساب وارد مسجّل</th>{scope === "sama_campaign" && <th>إنفاق Ads · ر.س</th>}</tr></thead><tbody>
          {current.daily.map(day => <tr key={day.day}>
            <th dir="ltr">{day.day}{Boolean(day.undated_received) && <small dir="rtl">{day.undated_received} من الوارد بتاريخ الإدخال</small>}</th>
            <td>{day.phone_clicks}</td><td>{day.whatsapp_clicks}</td><td>{day.contact_sessions}</td><td>{day.followup_clicks}</td><td>{day.booking_requests}</td>
            <td>{day.received_calls ?? "—"}</td><td>{day.received_whatsapp ?? "—"}</td>
            {scope === "sama_campaign" && <td>{day.ad_spend === null ? "غير متاح" : day.ad_spend.toLocaleString("ar-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{day.spend_updated_at && <small>تحديث {displayDate(day.spend_updated_at)}</small>}</td>}
          </tr>)}
        </tbody></table></div><p className="crm-muted">الوارد المسجّل يُحسب بيوم أول تواصل. الطلبات التي لم يُوثّق يوم وصولها تظهر بتاريخ إدخالها. «—» تعني أن القياس غير متاح.</p>
      </section>
      <details className="panel"><summary>فحص دقة التسجيل وتوقيته</summary><p>آخر حدث وصل للخادم: {current.quality.latest_received_at ? displayDate(current.quality.latest_received_at) : "لا توجد أحداث محفوظة في الفترة"}. وصل متأخرًا أكثر من دقيقة: {current.quality.delayed_events}. يُنسب الحدث لوقت الضغط المقبول، وتبقى إعادة إرساله بنفس المعرّف حدثًا واحدًا.</p><p>أحداث بوقت ضغط مسجل: {current.quality.client_timed_events}؛ بوقت استلام الخادم: {current.quality.server_timed_events}. التاريخ القديم يحتفظ بوقت استلامه؛ لا يُعاد اختراع وقت ضغط له.</p>{current.quality.unassigned_paid_clicks > 0 && <p>هناك {current.quality.unassigned_paid_clicks} ضغطة إعلانية بلا وسم حملة محدد؛ تظهر في «كل مصادر الموقع» ولا تُنسب لحملة سما بالتخمين.</p>}<p className="crm-muted">القياس يعتمد على تشغيل المتصفح للتسجيل واتصاله بالخادم؛ لا يقيس الضغطات التي لم تصل مطلقًا. حفظ الحدث يؤكد الضغطة، وطلب الحجز المحفوظ يؤكد وصول الطلب فقط.</p></details>
      <section className="panel"><div className="panel-title"><div><h2>مصدر الوصول ونتيجته</h2><p>الضغطات من الموقع فقط. التواصل والحجز من السجلات الفعلية للطلبات الواردة خلال الفترة، بتوقيت الرياض.</p></div></div>
        <div className="contact-table-wrap"><table className="contact-results-table"><thead><tr><th>المصدر</th><th>ضغطات اتصال</th><th>فتح واتساب</th><th>اتصالات مسجلة</th><th>واتساب مسجل</th><th>طلبات النموذج</th><th>مواعيد مؤكدة</th><th>حضور / فحص</th></tr></thead><tbody>
          {current.sources.length ? current.sources.map(row => <tr key={row.channel}><th>{labels[row.channel] ?? "غير معروف"}</th>{[row.phone_initial_clicks, row.whatsapp_initial_clicks, row.confirmed_calls, row.confirmed_whatsapp, row.booking_requests, row.booked, row.attended].map((count, index) => <td key={index}>{count}</td>)}</tr>) : <tr><td colSpan={8}>لا توجد أحداث أو طلبات مسجلة في هذه الفترة.</td></tr>}
        </tbody></table></div>
      </section>
      <section className="panel"><div className="panel-title"><div><h2>آخر ضغطات التواصل</h2><p>قد يضغط نفس الزائر أكثر من مرة؛ عدد الجلسات التي ضغطت الاتصال: {current.metrics.phone_sessions}، وواتساب: {current.metrics.whatsapp_sessions}.</p></div></div>
        <div className="contact-table-wrap"><table className="contact-results-table"><thead><tr><th>وقت الضغطة</th><th>الوسيلة</th><th>المصدر والصفحة</th><th>المرجع</th><th>التواصل الفعلي</th></tr></thead><tbody>
          {current.recent.length ? current.recent.map(event => <tr key={event.reference}><td>{displayDate(event.occurred_at)}</td><td>{event.kind === "phone" ? "فتح اتصال" : "فتح واتساب"}{event.purpose === "booking_followup" && <small>متابعة حجز</small>}</td><td>{labels[event.channel]}<small dir="ltr">{event.page_path}</small></td><td><code>{event.reference}</code></td><td>{event.confirmed ? "أكدّه الاستقبال" : canRecord ? <button className="contact-link-button" onClick={() => { setSaved(false); setEditor({ reference: event.reference, kind: event.kind }); }}>سجّل فقط إن وصل التواصل</button> : "لم يؤكَّد وصوله"}</td></tr>) : <tr><td colSpan={5}>تظهر الضغطات الجديدة هنا بعد تشغيل الربط.</td></tr>}
        </tbody></table></div>
      </section>
    </> : !error && <div className="crm-loading"><LoaderCircle className="crm-spin"/> جارٍ تحميل البيانات…</div>}
    <details className="panel"><summary>سجل الاستقبال الاختياري · جميع المصادر</summary><p>هذا السجل منفصل عن العد الآلي للضغطات؛ يُستخدم فقط لتوثيق الوارد الذي تم التأكد منه.</p><ContactDailyReport data={currentDaily} error={dailyError} user={user} onSaved={() => setRefresh(value => value + 1)} /></details>
    <BookingCostReportPanel user={user} revision={refresh} />
    <details className="panel contact-audit-snapshot"><summary>نتائج Google Ads الموثقة ليوم ٧ أكتوبر ٢٠٢٦</summary><p>١٢ نقرة · ١٢١ ظهورًا · صرف ٦٣٫٦٥ ريال. منها ضغطتان على زر الاتصال بالإعلان، و٣ تحويلات فتح واتساب من الموقع، وصفر تحويلات اتصال بالموقع. هذه لقطة موثقة وليست عدّادًا مباشرًا؛ لم تؤكد وصول مكالمات أو رسائل.</p></details>
    <p className="contact-monitor-footnote">الربط الجديد يسجل ضغطات الموقع من وقت تشغيله. ضغطات الاتصال داخل الإعلان تحتاج بيانات Google Ads؛ لا تُضاف تلقائيًا إلى عدّاد الموقع. تسجيل الرسائل والمكالمات الواردة تلقائيًا يتطلب WhatsApp Business Platform ونظام اتصالات يدعم الربط. إلى حين ذلك، يسجل الاستقبال التواصل الذي وصل فعلًا من الزر أعلاه.</p>
    {editor && <ReceivedContactForm key={`${editor.reference}:${editor.kind}`} {...editor} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); setSaved(true); setRefresh(value => value + 1); }}/>} 
  </div>;
}


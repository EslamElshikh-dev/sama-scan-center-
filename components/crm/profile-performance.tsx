"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, ClipboardList, Eye, MapPin, MessageCircle, MousePointer2, Phone, RefreshCw, UsersRound } from "lucide-react";
import { crmRequest } from "@/lib/crm/client";
import { displayDate } from "@/lib/crm/types";

type GoogleMonth = {
  complete: boolean;
  captured_at: string;
  calls: number;
  chat_clicks: number;
  website_clicks: number;
  directions: number;
  views: number;
  google_bookings: number;
};

type RequestMonth = {
  all_requests: number;
  profile_requests: number;
  profile_web_requests: number;
  profile_confirmed: number;
  profile_attended: number;
};

type ProfilePeriod = {
  from: string;
  to: string;
  google: GoogleMonth | null;
  crm: RequestMonth | null;
};

type ProfileReport = { periods: ProfilePeriod[]; updatedAt: string };

type DailyGoogleMetrics = {
  call_clicks: number | null;
  messaging_clicks: number | null;
  direction_requests: number | null;
};

type DailyProfileRequests = {
  phone_requests: number;
  whatsapp_requests: number;
  requests: number;
  confirmed: number;
};

type ProfileDay = { day: string; google: DailyGoogleMetrics | null; crm: DailyProfileRequests | null };
type DailyProfileReport = { days: ProfileDay[]; latestCapturedAt: string | null; updatedAt: string };

const googleMetrics = [
  { key: "calls", name: "ضغطات الاتصال", icon: Phone },
  { key: "chat_clicks", name: "ضغطات زر المحادثة", icon: MessageCircle },
  { key: "directions", name: "طلبات الاتجاهات", icon: MapPin },
  { key: "website_clicks", name: "نقرات الموقع من الملف", icon: MousePointer2 },
  { key: "views", name: "مشاهدات الملف", icon: Eye },
  { key: "google_bookings", name: "حجوزات مكتملة عبر Google", icon: CalendarCheck },
] as const;

const requestMetrics = [
  { key: "all_requests", name: "طلبات CRM من كل المصادر", icon: ClipboardList },
  { key: "profile_requests", name: "طلبات من الملف التجاري", icon: MapPin },
  { key: "profile_web_requests", name: "منها عبر نموذج الموقع", icon: MousePointer2 },
  { key: "profile_confirmed", name: "طلبات من الملف لها موعد مؤكّد", icon: CalendarCheck },
  { key: "profile_attended", name: "طلبات من الملف انتهت بحضور", icon: UsersRound },
] as const;

const number = new Intl.NumberFormat("ar-SA");
const month = new Intl.DateTimeFormat("ar-SA", { calendar: "gregory", month: "long", year: "numeric", timeZone: "Asia/Riyadh" });
const fromDay = (day: string) => `${day}T12:00:00+03:00`;
const monthLabel = (day: string) => month.format(new Date(fromDay(day)));
const rangeLabel = (period: ProfilePeriod) => `${displayDate(fromDay(period.from), false)} – ${displayDate(fromDay(period.to), false)}`;
const dailyCount = (value?: number | null) => value == null ? <span aria-label="بانتظار البيانات">—</span> : number.format(value);

export default function ProfilePerformance() {
  const [view, setView] = useState<"daily" | "monthly">("daily");

  return <>
    <div className="contact-monitor-toolbar" role="group" aria-label="فترة أداء الملف التجاري">
      <button type="button" className={view === "daily" ? "button" : "button outline"} aria-pressed={view === "daily"} onClick={() => setView("daily")}>يومي</button>
      <button type="button" className={view === "monthly" ? "button" : "button outline"} aria-pressed={view === "monthly"} onClick={() => setView("monthly")}>شهري</button>
    </div>
    {view === "daily" ? <DailyProfilePerformance/> : <MonthlyProfilePerformance/>}
  </>;
}

function DailyProfilePerformance() {
  const [report, setReport] = useState<DailyProfileReport | null>(null);
  const [days, setDays] = useState(14);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    crmRequest<{ data: DailyProfileReport }>("profile_daily_performance", { days }, controller.signal)
      .then(response => {
        if (controller.signal.aborted) return;
        setReport(response.data);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [days, revision]);

  const visible = report?.days.length === days ? report : null;
  const showRequests = Boolean(visible?.days[0]?.crm);

  return <section className="panel contact-overview" aria-labelledby="profile-daily-title">
    <div className="panel-title">
      <div><h2 id="profile-daily-title">أداء الملف التجاري يوميًا</h2><p>بتوقيت الرياض</p></div>
      <div className="contact-monitor-toolbar">
        <label>عدد الأيام
          <select value={days} onChange={event => { setDays(Number(event.target.value)); setError(false); }}>
            {[7, 14, 30].map(count => <option key={count} value={count}>{number.format(count)} يومًا</option>)}
          </select>
        </label>
        <button type="button" className="button outline" onClick={() => { setRevision(value => value + 1); setError(false); }}><RefreshCw size={16}/> تحديث القياس</button>
      </div>
    </div>
    {error && <p className="contact-monitor-status" role="alert">تعذّر تحديث القياس.{visible && " تظهر القراءة السابقة."}</p>}
    {!visible && !error && <p className="contact-monitor-status" role="status">جارٍ تحميل القياس اليومي…</p>}
    {visible && <>
      <p className="contact-monitor-status">
        {visible.latestCapturedAt ? `آخر استيراد من Google ${displayDate(visible.latestCapturedAt)}` : "بانتظار بيانات Google لهذه الفترة."}
        {showRequests && ` · آخر قراءة للطلبات ${displayDate(visible.updatedAt)}`}
      </p>
      <div className="crm-table-wrap" tabIndex={0} role="region" aria-label="المؤشرات اليومية للملف التجاري">
        <table className="crm-table">
          <colgroup span={1}/><colgroup span={3}/>{showRequests && <colgroup span={4}/>}
          <thead>
            <tr><th scope="col" rowSpan={2}>اليوم</th><th scope="colgroup" colSpan={3}>ملف Google التجاري</th>
              {showRequests && <th scope="colgroup" colSpan={4}>الطلبات المنسوبة للملف في CRM</th>}
            </tr>
            <tr>
              <th scope="col">ضغطات الاتصال</th><th scope="col">ضغطات المحادثة</th><th scope="col">طلبات الاتجاهات</th>
              {showRequests && <><th scope="col">طلبات اتصال</th><th scope="col">طلبات واتساب</th><th scope="col">إجمالي الطلبات</th><th scope="col">لها موعد مؤكّد</th></>}
            </tr>
          </thead>
          <tbody>{visible.days.map(({ day, google, crm }) => <tr key={day}>
            <th scope="row"><time dateTime={day}>{displayDate(fromDay(day), false)}</time></th>
            <td>{dailyCount(google?.call_clicks)}</td><td>{dailyCount(google?.messaging_clicks)}</td><td>{dailyCount(google?.direction_requests)}</td>
            {crm && <><td>{dailyCount(crm.phone_requests)}</td><td>{dailyCount(crm.whatsapp_requests)}</td><td>{dailyCount(crm.requests)}</td><td>{dailyCount(crm.confirmed)}</td></>}
          </tr>)}</tbody>
        </table>
      </div>
      <p className="contact-monitor-status">Google يحسب ضغطات زر الاتصال والمحادثة وطلبات الاتجاهات. تظهر علامة «—» عندما لا تتوفر قراءة من Google.
        {showRequests && " تظهر طلبات CRM حسب يوم تسجيلها وطريقة التواصل المسجّلة."}
      </p>
    </>}
  </section>;
}

function MonthlyProfilePerformance() {
  const [report, setReport] = useState<ProfileReport | null>(null);
  const [selection, setSelection] = useState("");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    crmRequest<{ data: ProfileReport }>("profile_performance", {}, controller.signal)
      .then(response => {
        if (controller.signal.aborted) return;
        setReport(response.data);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [revision]);

  const selected = report?.periods.find(period => period.from === selection) ?? report?.periods[0];
  const google = selected?.google;
  const requests = selected?.crm;
  const completed = report?.periods.flatMap(period =>
    period.google?.complete ? [{ from: period.from, metrics: period.google }] : []) ?? [];

  return <>
    <section className="panel contact-overview" aria-labelledby="profile-performance-title">
      <div className="panel-title">
        <h2 id="profile-performance-title">أداء الملف التجاري على Google</h2>
        <div className="contact-monitor-toolbar">
          {selected && <label>الشهر
            <select value={selected.from} onChange={event => setSelection(event.target.value)}>
              {report?.periods.map(period => <option key={period.from} value={period.from}>{monthLabel(period.from)}</option>)}
            </select>
          </label>}
          <button type="button" className="button outline" onClick={() => setRevision(value => value + 1)}><RefreshCw size={16}/> تحديث القياس</button>
        </div>
      </div>
      {error && <p className="contact-monitor-status" role="alert">تعذّر تحديث القياس.{report && " تظهر القراءة السابقة."}</p>}
      {!selected && !error && <p className="contact-monitor-status" role="status">جارٍ تحميل قياس الملف…</p>}
      {selected && google ? <>
        <p className="contact-monitor-status">
          {google.complete ? rangeLabel(selected) : `${monthLabel(selected.from)} · قراءة شهرية جزئية`}
          {" · حُفظت قراءة Google في "}{displayDate(google.captured_at)}
        </p>
        <div className="contact-metrics-grid">
          {googleMetrics.map(({ key, name, icon: Icon }) => <article className="metric" key={key}>
            <div className="metric-top"><span>{name}</span><span className="metric-icon"><Icon size={18} aria-hidden="true"/></span></div>
            <strong className="metric-value">{number.format(google[key])}</strong>
          </article>)}
        </div>
      </> : selected && <p className="contact-monitor-status">بيانات Google لهذا الشهر بانتظار الاستيراد.</p>}
    </section>

    {selected && requests && <section className="panel contact-overview" aria-labelledby="profile-requests-title">
      <div className="panel-title">
        <div><h2 id="profile-requests-title">الطلبات في CRM</h2>
          <p>{rangeLabel(selected)} · بتوقيت الرياض · آخر قراءة {displayDate(report?.updatedAt)}</p></div>
      </div>
      <div className="contact-metrics-grid">
        {requestMetrics.map(({ key, name, icon: Icon }) => <article className="metric" key={key}>
          <div className="metric-top"><span>{name}</span><span className="metric-icon"><Icon size={18} aria-hidden="true"/></span></div>
          <strong className="metric-value">{number.format(requests[key])}</strong>
        </article>)}
      </div>
      <p className="contact-monitor-status">يُحسب الطلب مرة واحدة حسب تاريخ تسجيله. تُنسب الطلبات للملف من مصدرها المسجّل في CRM.</p>
    </section>}

    {completed.length > 1 && <section className="panel" aria-labelledby="profile-comparison-title">
      <div className="panel-title"><h2 id="profile-comparison-title">مقارنة الأشهر المكتملة</h2></div>
      <div className="crm-table-wrap">
        <table className="crm-table">
          <thead><tr><th scope="col">المقياس</th>{completed.map(period => <th key={period.from} scope="col">{monthLabel(period.from)}</th>)}</tr></thead>
          <tbody>{googleMetrics.map(({ key, name }) => <tr key={key}>
            <th scope="row">{name}</th>{completed.map(period => <td key={period.from}>{number.format(period.metrics[key])}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>}
  </>;
}

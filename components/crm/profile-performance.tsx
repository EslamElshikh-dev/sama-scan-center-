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

export default function ProfilePerformance() {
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

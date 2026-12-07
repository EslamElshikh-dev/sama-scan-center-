"use client";

import { useEffect, useState } from "react";
import { CalendarCheck, ClipboardCheck, MessageCircle, Phone, RefreshCw } from "lucide-react";
import { recentClosedDays } from "@/lib/crm/booking-cost";
import { crmRequest } from "@/lib/crm/client";
import { displayDate, riyadhDay } from "@/lib/crm/types";
import type { ContactDailyData } from "./contact-daily-report";
import type { ContactData, MeasurementScope } from "./contact-monitor";

type Period = "today" | "yesterday" | "last_week";
type DateRange = { from: string; to: string };
type Reading = {
  key: string;
  range: DateRange;
  site: ContactData | null;
  inbound: ContactDailyData | null;
  siteError: boolean;
  inboundError: boolean;
};

const kpis = [
  { name: "ضغطات اتصال أولي", field: "phone_initial_clicks", icon: Phone, detail: "من أزرار الاتصال على الموقع" },
  { name: "ضغطات واتساب أولي", field: "whatsapp_initial_clicks", icon: MessageCircle, detail: "من أزرار واتساب على الموقع" },
  { name: "طلبات حجز إلكترونية", field: "booking_requests", icon: ClipboardCheck, detail: "طلبات وصل تسجيلها من نموذج الموقع" },
  { name: "طلبات لها موعد مؤكّد", field: "booked", icon: CalendarCheck, detail: "طلبات الفترة التي تأكّد موعدها أو حضر أصحابها" },
] as const;

const number = new Intl.NumberFormat("en-US");
const amount = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayLabel = (day: string) => displayDate(`${day}T12:00:00+03:00`, false);

function rangeFor(period: Period): DateRange {
  if (period === "last_week") return recentClosedDays(7);
  if (period === "yesterday") return recentClosedDays(1);
  const today = riyadhDay();
  return { from: today, to: today };
}

export default function ContactOverview({ onOpenDetails }: { onOpenDetails: () => void }) {
  const [period, setPeriod] = useState<Period>("today");
  const [scope, setScope] = useState<MeasurementScope>("all");
  const [revision, setRevision] = useState(0);
  const [reading, setReading] = useState<Reading | null>(null);
  const key = `${period}:${scope}`;

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    let running = false;

    async function refresh() {
      if (document.hidden || running || controller.signal.aborted) return;
      running = true;
      const range = rangeFor(period);
      const [metrics, receipts] = await Promise.allSettled([
        crmRequest<{ data: ContactData }>("contact_metrics", { ...range, scope }, controller.signal),
        crmRequest<{ data: ContactDailyData }>("contact_daily_report", range, controller.signal),
      ]);
      running = false;
      if (controller.signal.aborted) return;

      const site = metrics.status === "fulfilled" ? metrics.value.data : null;
      const inbound = receipts.status === "fulfilled" ? receipts.value.data : null;
      const validSite = site?.measurementVersion === 2 && site.scope === scope
        && site.from === range.from && site.to === range.to;
      const validInbound = inbound?.from === range.from && inbound.to === range.to;
      setReading(previous => {
        const sameRange = previous?.key === key && previous.range.from === range.from && previous.range.to === range.to;
        return {
          key, range,
          site: validSite ? site : sameRange ? previous.site : null,
          inbound: validInbound ? inbound : sameRange ? previous.inbound : null,
          siteError: !validSite,
          inboundError: !validInbound,
        };
      });
      timer = window.setTimeout(refresh, 30000);
    }

    function onVisibilityChange() {
      window.clearTimeout(timer);
      if (!document.hidden) void refresh();
    }

    void refresh();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [key, period, revision, scope]);

  const current = reading?.key === key ? reading : null;
  const documented = current?.inbound?.days.filter(day => day.reported_calls !== null && day.reported_whatsapp !== null) ?? [];
  const receivedCalls = documented.reduce((total, day) => total + (day.reported_calls ?? 0), 0);
  const receivedWhatsApp = documented.reduce((total, day) => total + (day.reported_whatsapp ?? 0), 0);
  const spendDays = current?.site?.daily.filter(day => day.ad_spend !== null) ?? [];
  const spend = spendDays.reduce((total, day) => total + (day.ad_spend ?? 0), 0);
  const rangeLabel = current && (current.range.from === current.range.to
    ? dayLabel(current.range.from)
    : `${dayLabel(current.range.from)} – ${dayLabel(current.range.to)}`);

  return <section className="panel contact-overview" aria-labelledby="contact-overview-title">
    <div className="panel-title">
      <div><h2 id="contact-overview-title">قياس التواصل والحجز</h2><p>بيانات الموقع وCRM بتوقيت الرياض</p></div>
      <button type="button" className="button outline" onClick={onOpenDetails}>عرض القياس التفصيلي</button>
    </div>
    <div className="contact-monitor-toolbar">
      <label>الفترة
        <select value={period} onChange={event => setPeriod(event.target.value as Period)}>
          <option value="today">اليوم</option><option value="yesterday">أمس</option><option value="last_week">آخر ٧ أيام مكتملة</option>
        </select>
      </label>
      <label>نطاق القياس
        <select value={scope} onChange={event => setScope(event.target.value as MeasurementScope)}>
          <option value="all">كل المصادر</option><option value="sama_campaign">حملة بحث سما سكان</option>
        </select>
      </label>
      <button type="button" className="button outline" onClick={() => setRevision(value => value + 1)}><RefreshCw size={16}/> تحديث القياس</button>
    </div>
    <p className="contact-monitor-status" role="status">
      {rangeLabel && <span>{rangeLabel} · </span>}
      {!current ? "جارٍ تحميل القياس…" : current.siteError
        ? current.site ? `تعذّر التحديث. آخر قراءة ${displayDate(current.site.updatedAt)}` : "تعذّر تحميل قياس الموقع لهذه الفترة."
        : current.site && `آخر قراءة ${displayDate(current.site.updatedAt)}`}
    </p>
    <div className="contact-overview-kpis">
      {kpis.map(({ name, field, icon: Icon, detail }) => <article className="metric" key={field}>
        <div className="metric-top"><span>{name}</span><Icon size={18} aria-hidden="true"/></div>
        <strong className="metric-value" dir="ltr">{current?.site ? number.format(current.site.metrics[field]) : "—"}</strong>
        <p>{detail}</p>
      </article>)}
    </div>
    <div className="contact-overview-reconciliation">
      <article>
        <h3>الوارد الموثّق من الاستقبال · كل المصادر</h3>
        <p className="contact-overview-values">
          <span><strong>{documented.length ? number.format(receivedCalls) : "—"}</strong> مكالمة واردة</span>
          <span><strong>{documented.length ? number.format(receivedWhatsApp) : "—"}</strong> تواصل واتساب وارد</span>
        </p>
        <small>{current?.inboundError && "تعذّر تحديث الوارد. "}{current?.inbound
          ? `أيام موثّقة ${documented.length} من ${current.inbound.days.length}`
          : current?.inboundError ? "لا تتوفر قراءة لهذه الفترة." : "جارٍ تحميل سجل الاستقبال…"}</small>
      </article>
      {scope === "sama_campaign" && <article>
        <h3>إنفاق الحملة المحفوظ من Google Ads</h3>
        <p className="contact-overview-values"><span><strong>{spendDays.length ? amount.format(spend) : "—"}</strong> ر.س</span></p>
        <small>{current?.site ? `أيام لها إنفاق موثّق ${spendDays.length} من ${current.site.daily.length}` : "الإنفاق للفترة غير متاح الآن."}</small>
      </article>}
    </div>
  </section>;
}

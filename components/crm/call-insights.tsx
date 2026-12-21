import { PhoneIncoming, PhoneCall, PhoneMissed, PhoneOutgoing, UsersRound, Repeat2, PhoneForwarded, Percent } from "lucide-react";

type Snapshot = {
  from: string; until: string; covered: boolean;
  incoming: number; answered: number; missed: number; outgoing: number;
  uniqueCallers: number; repeatCalls: number; answerRate: number | null;
  unreturnedMissed: number; unknownIncoming: number; unknownMissed: number;
};
export type CallInsightsData = { current: Snapshot | null; previous: Snapshot | null };

const measures = [
  ["incoming", "واردة", PhoneIncoming],
  ["answered", "مجابة", PhoneCall],
  ["missed", "فائتة", PhoneMissed],
  ["outgoing", "صادرة", PhoneOutgoing],
  ["uniqueCallers", "متصلون مختلفون", UsersRound],
  ["repeatCalls", "مكالمات متكررة", Repeat2],
  ["answerRate", "نسبة الرد", Percent],
  ["unreturnedMissed", "فائتة بلا معاودة", PhoneForwarded],
] as const;

const clock = new Intl.DateTimeFormat("en-GB", { timeZone:"Asia/Riyadh", hour:"2-digit", minute:"2-digit", hourCycle:"h23" });
const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone:"Asia/Riyadh", day:"numeric", month:"short" });
function period(s: Snapshot) {
  const start=date.format(new Date(s.from));
  const end=date.format(new Date(Date.parse(s.until)-1));
  return start===end ? start : start+" – "+end;
}

export default function CallInsights({ stats, single }: { stats: CallInsightsData; single: boolean }) {
  const { current, previous } = stats;
  const compare = current?.covered && previous?.covered ? previous : null;
  const end = current && clock.format(new Date(current.until));
  return <section className="sama-insights" aria-labelledby="sama-calls-heading">
    <header>
      <h2 id="sama-calls-heading">مكالمات الجوال</h2>
      {current ? <p>{period(current)}
        {compare && <> مقارنةً بـ {period(compare)}</>}
        {end !== "00:00" && <> · حتى <bdi>{end}</bdi> بتوقيت الرياض</>}
        {!compare && <> · التغطية غير كافية للمقارنة مع {single ? "اليوم السابق" : "الفترة السابقة"}</>}
      </p> : <p>لا توجد مزامنة للفترة المختارة. جرّب اختيار «أمس» أو آخر 7 أيام.</p>}
    </header>
    <div className="sama-call-grid">
      {measures.filter(([key])=>current || !["incoming","answered","missed"].includes(key)).map(([key, label, Icon])=>{
        const value=current?.[key] ?? null;
        const before=compare?.[key] ?? null;
        const rate=key==="answerRate";
        const diff=value!==null && before!==null ? Number((value-before).toFixed(1)) : null;
        const attention=key==="missed" || key==="unreturnedMissed";
        return <article key={key} className="sama-call-stat" data-measure={key}>
          <div><Icon size={17} aria-hidden="true"/>{label}</div>
          <strong dir="ltr">{value===null ? "—" : String(value)+(rate?"%":"")}</strong>
          {before!==null && diff!==null ? <small>
            <span>{single ? "اليوم السابق" : "السابق"} <bdi dir="ltr">{before}{rate?"%":""}</bdi></span>
            <b data-tone={diff===0?"flat":attention ? (diff>0?"down":"up") : rate||key==="answered" ? (diff>0?"up":"down") : "flat"}>
              {diff===0 ? "ثابت" : <><bdi dir="ltr">{diff>0?"+":""}{diff}</bdi>{rate?" نقطة":""}</>}
            </b>
          </small> : <small>{rate && current && !current.incoming ? "لا توجد مكالمات واردة" : "المقارنة غير متاحة"}</small>}
        </article>;
      })}
    </div>
    {current && <details>
      <summary>طريقة الحساب{current.unknownIncoming>0 && <> · وارد برقم غير ظاهر <bdi>{current.unknownIncoming}</bdi></>}</summary>
      <p>نحسب كل رقم وارد مرة واحدة خلال الفترة. كل مكالمة إضافية من نفس الرقم تُحسب تكرارًا. نستبعد الأرقام غير الظاهرة من عدد المتصلين والتكرار.</p>
      <p>نسبة الرد هي المجابة من إجمالي الوارد، والفرق بالنقاط المئوية. الوارد يشمل المرفوضة ويستبعد المحظورة.</p>
      <p>الفائتة بلا معاودة هي كل مكالمة فائتة برقم معروف لم تصدر إليه محاولة اتصال لاحقة حتى نهاية الفترة المقاسة، حتى لو عاود صاحب الرقم الاتصال بنفسه. نحسب المحاولة ولو لم يُجب. الفائتة بلا رقم ظاهر <bdi>{current.unknownMissed}</bdi>.</p>
    </details>}
  </section>;
}

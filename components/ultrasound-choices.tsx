import Link from "next/link";
import { Icon } from "@/components/icons";
import { getServicePrice } from "@/lib/service-prices";
import styles from "./ultrasound-choices.module.css";

const choices = [
  {
    slug: "ultrasound-riyadh",
    title: "السونار والأشعة التلفزيونية",
    description: "إذا كان طلبك يذكر سونارًا أو موجات فوق صوتية، اذكر المنطقة المطلوب فحصها للاستقبال.",
  },
  {
    slug: "3d-4d-ultrasound-riyadh",
    title: "سونار ثلاثي ورباعي الأبعاد",
    description: "إذا كان طلبك يذكر 3D أو 4D، أكد ملاءمة الفحص والتوقيت وما يشمله من صور وتقرير.",
  },
  {
    slug: "doppler-duplex-riyadh",
    title: "الدوبلر والدوبلكس",
    description: "إذا كان طلبك يذكر دوبلر أو دوبلكس، اذكر اسم الفحص والمنطقة لتأكيد التوفر والتحضير.",
  },
] as const;

export function UltrasoundChoices({ currentSlug }: { currentSlug: string }) {
  return <section className={styles.section} aria-labelledby="ultrasound-choice-title" data-ultrasound-choices>
    <div className="container">
      <div className={styles.heading}>
        <h2 id="ultrasound-choice-title">ما نوع السونار المكتوب في طلبك؟</h2>
        <p>تختلف أسماء الفحوص. اختر الصفحة المطابقة لطلب طبيبك، وأكد مع الاستقبال تفاصيل الفحص وما يشمله السعر قبل الحجز.</p>
      </div>
      <div className={styles.cards}>
        {choices.map(choice => <article key={choice.slug} className={choice.slug === currentSlug ? styles.current : undefined}>
          <div className={styles.top}>
            <h3>{choice.title}</h3>
            {choice.slug === currentSlug && <span className={styles.badge}>الفحص في هذه الصفحة</span>}
          </div>
          <p>{choice.description}</p>
          <div className={styles.bottom}>
            <strong><bdi>{getServicePrice(choice.slug)}</bdi> <small>ريال</small></strong>
            <Link href={choice.slug === currentSlug ? `/contact?service=${choice.slug}#booking-form` : `/services/${choice.slug}`} data-cta={`service_choice_${choice.slug}`}>
              {choice.slug === currentSlug ? "طلب حجز الفحص" : "تفاصيل الفحص"} <Icon name="arrow" width="16" height="16" />
            </Link>
          </div>
        </article>)}
      </div>
    </div>
  </section>;
}

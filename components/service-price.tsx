import Image from "next/image";
import { getServicePrice, tabbyDetails } from "@/lib/service-prices";
import styles from "./service-price.module.css";

type ServicePriceProps = {
  slug: string;
  label?: string;
  english?: boolean;
  compact?: boolean;
};

export function ServicePrice({ slug, label, english = false, compact = false }: ServicePriceProps) {
  const amount = getServicePrice(slug);
  if (!amount) return null;

  const priceLabel = label ?? (english ? "Exam price" : "السعر المعلن للفحص");
  return (
    <div className={compact ? styles.compact : styles.price} data-service-price={slug} data-price-amount={amount}>
      <details className={styles.payment}>
        <summary>
          <span className={styles.exam}>
            {!compact && <span className={styles.label}>{priceLabel}</span>}
            <strong><bdi>{amount}</bdi> <span>{english ? "SAR" : "ريال"}</span></strong>
          </span>
          <svg className={styles.wave} aria-hidden="true" viewBox="0 0 120 48" fill="none" preserveAspectRatio="none">
            {[-3, -2, -1, 0, 1, 2, 3].map(offset => (
              <path key={offset} d={`M0 24 Q26 ${24 + offset * 3} 37 24 T65 24 Q79 ${24 - offset * 13} 92 24 T120 24`} />
            ))}
          </svg>
          <span className={styles.tabby}>
            <Image src="/tabby-badge.svg" alt="" width={76} height={30} unoptimized />
            <span>
              {english ? "Tabby accepted" : "نقبل تابي"}
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="m3.5 6 4.5 4.5L12.5 6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </span>
        </summary>
        <div className={styles.explanation}>
          {english
            ? "Ask reception if you can use Tabby for your exam and review your options before paying. Approval is subject to Tabby’s terms."
            : tabbyDetails}
        </div>
      </details>
      {!compact && <small>{english
        ? "Confirm your exam and what the price includes with reception before booking."
        : "أكّد تفاصيل فحصك وما يشمله السعر مع الاستقبال قبل الحجز."}</small>}
    </div>
  );
}

import { getServicePrice } from "@/lib/service-prices";
import styles from "./service-price.module.css";

export function ServicePrice({ slug }: { slug: string }) {
  const amount = getServicePrice(slug);
  if (!amount) return null;

  return <div className={styles.price} data-service-price={slug} data-price-amount={amount}>
    <span className={styles.label}>السعر المعلن للفحص</span>
    <strong><bdi>{amount}</bdi> <span>ريال</span></strong>
    <small>أكد تفاصيل فحصك وما يشمله السعر مع الاستقبال قبل الحجز.</small>
  </div>;
}

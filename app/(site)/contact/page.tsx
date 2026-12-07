import Link from "next/link";
import { Icon } from "@/components/icons";
import { LocationContactForm } from "@/components/location-contact-form";
import { PageHero } from "@/components/page-hero";
import { ContactFirstActions } from "@/components/contact-first-actions";
import { ServicePrice } from "@/components/service-price";
import { serviceWhatsappUrl } from "@/lib/service-prices";
import { createPageMetadata } from "@/lib/metadata";
import { openingHours, services, site } from "@/lib/site";

export const metadata = createPageMetadata({
  title: "تواصل وحجز موعد أشعة في الرياض",
  description:
    "أرسل طلب حجز فحصك إلى استقبال مركز سما سكان للأشعة في حي المربع بالرياض. اطلب أقرب موعد أو حدّد اليوم والفترة المفضلين، ويتواصل معك الاستقبال للتأكيد.",
  path: "/contact",
});

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ service?: string | string[] }> }) {
  const { service } = await searchParams;
  const selectedService = typeof service === "string" ? services.find(item => item.slug === service) : undefined;
  const whatsapp = selectedService ? serviceWhatsappUrl(selectedService.slug, selectedService.shortTitle, site.phoneE164) : site.whatsapp;
  return (
    <main id="main-content">
      <PageHero
        eyebrow="حجز فحص · الرياض، حي المربع"
        title="اطلب موعدك في سما سكان"
        description="اتصل أو اسأل عبر واتساب عن سعر الفحص وأقرب موعد متاح. ويمكنك إرسال طلب حجز ليؤكده الاستقبال."
        breadcrumbs={[{ label: "تواصل وحجز", href: "/contact" }]}
      >
        {selectedService ? <ServicePrice slug={selectedService.slug} /> : null}
        <ContactFirstActions service={selectedService?.shortTitle} slug={selectedService?.slug} trackingSlug="center" />
      </PageHero>

      <section className="section booking-guide" aria-label="نموذج طلب الحجز">
        <div className="container article-layout">
          <LocationContactForm key={selectedService?.slug ?? "all"} initialService={selectedService?.slug} />
          <aside className="appointment-card simple-card">
            <span className="eyebrow">ماذا يحدث بعد الإرسال؟</span>
            <h2>خطوات موعدك</h2>
            <ol className="booking-steps">
              <li><strong>نستلم طلبك</strong><p>يظهر لك رقم مرجعي لمتابعته.</p></li>
              <li><strong>يؤكد الاستقبال الموعد</strong><p>نراجع توفر الفحص والوقت وتعليمات التحضير قبل الزيارة.</p></li>
              <li><strong>تصل إلى المركز</strong><p>أحضر طلب الفحص والوثائق التي يحددها لك الاستقبال.</p></li>
            </ol>
            <p>{openingHours.weekdaysLabel}، {openingHours.display}. الجمعة مغلق.</p>
            <Link className="button button-secondary" href="/location">موقع المركز والاتجاهات</Link>
          </aside>
        </div>
      </section>

      <section className="section contact-section">
        <div className="container contact-grid">
          <article className="contact-card whatsapp-card">
            <span className="contact-icon"><Icon name="whatsapp" width="34" height="34" /></span>
            <span className="eyebrow eyebrow-light">محادثة مباشرة</span>
            <h2>استفسر عبر واتساب</h2>
            <p>
              أرسل اسم الفحص والمنطقة المطلوبة فقط لتأكيد التوفر والتعليمات.
              تجنب إرسال بيانات صحية حساسة غير ضرورية.
            </p>
            <a className="button button-light" href={whatsapp} target="_blank" rel="noopener noreferrer" data-cta="contact_whatsapp">
              فتح واتساب <Icon name="arrow" width="18" height="18" />
            </a>
          </article>
          <article className="contact-card call-card">
            <span className="contact-icon"><Icon name="call" width="34" height="34" /></span>
            <span className="eyebrow">تواصل صوتي</span>
            <h2>الاتصال بالمركز</h2>
            <p>
              اتصل للاستفسار عن الفحص والموعد أو للحصول على
              تعليمات التحضير الملائمة لطلب الطبيب.
            </p>
            <a className="button" href={site.phoneDial} data-cta="contact_call">
              <span dir="ltr">{site.phoneDisplay}</span> <Icon name="call" width="18" height="18" />
            </a>
          </article>
        </div>
      </section>

      <section className="section contact-hours-section" aria-labelledby="contact-hours-title">
        <div className="container contact-hours-card">
          <span className="contact-hours-icon"><Icon name="clock" width="30" height="30" /></span>
          <div>
            <span className="eyebrow">مواعيد استقبال المركز</span>
            <h2 id="contact-hours-title">{openingHours.weekdaysLabel}</h2>
            <p>{openingHours.display}، و{openingHours.closedDay} مغلق. يُفضّل تأكيد موعد الفحص قبل الحضور.</p>
          </div>
          <a className="button button-secondary" href={site.phoneDial} data-cta="contact_hours_call">
            تأكيد الموعد <Icon name="call" width="18" height="18" />
          </a>
        </div>
      </section>


    </main>
  );
}

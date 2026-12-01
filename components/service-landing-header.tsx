import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Icon } from "@/components/icons";
import { ServicePrice } from "@/components/service-price";
import { servicePriceMessage } from "@/lib/service-prices";
import { openingHours, site, type Service } from "@/lib/site";
import styles from "./service-landing.module.css";

function enquiryUrl(service: Service) {
  return `https://wa.me/${site.phoneE164.replace(/\D/g, "")}?text=${encodeURIComponent(servicePriceMessage(service.slug, service.shortTitle))}`;
}

export function ServiceLandingHeader({ service, intro, title = service.title }: { service: Service; intro: string; title?: string }) {
  const booking = `/contact?service=${service.slug}#booking-form`;
  const whatsapp = enquiryUrl(service);

  return (
    <section className={styles.hero} aria-labelledby="service-title">
      <div className="container">
        <Breadcrumbs items={[
          { label: "خدمات الأشعة", href: "/services" },
          { label: service.shortTitle, href: `/services/${service.slug}` },
        ]} />
        <div className={styles.grid}>
          <div>
            <span className={styles.location}><Icon name="map" width="17" height="17" /> سما سكان · حي المربع، الرياض</span>
            <p className={styles.eyebrow} lang="en" dir="ltr">{service.english}</p>
            <h1 id="service-title">{title}</h1>
            <p className={styles.intro}>{intro}</p>
            <ServicePrice slug={service.slug} />
            <div className={styles.actions}>
              <a className={styles.call} href={site.phoneDial} data-cta={`hero_${service.slug}_call`}>
                <Icon name="call" width="22" height="22" /><span>اتصل لتأكيد الموعد <b dir="ltr">0559617558</b></span>
              </a>
              <a className={styles.whatsapp} href={whatsapp} target="_blank" rel="noopener noreferrer" data-cta={`hero_${service.slug}_whatsapp`}>
                <Icon name="whatsapp" width="23" height="23" /><span>اسأل عبر واتساب <b>السعر وأقرب موعد</b></span>
              </a>
            </div>
            <Link className={styles.booking} href={booking} data-cta={`hero_${service.slug}_booking`}>أرسل طلب حجز {service.shortTitle} <Icon name="arrow" width="17" height="17" /></Link>
            <p className={styles.hours}><Icon name="clock" width="17" height="17" /> {openingHours.weekdaysLabel} · {openingHours.display} · الجمعة مغلق</p>
          </div>
          <figure className={styles.photo}>
            <div className={styles.frame}>
              <Image src={service.image} alt={service.imageAlt} fill loading="eager" fetchPriority="high" sizes="(max-width: 760px) calc(100vw - 40px), (max-width: 1200px) 42vw, 470px" />
              <span><Icon name={service.icon} width="20" height="20" /> من داخل سما سكان</span>
            </div>
            <figcaption>{service.imageCaption}</figcaption>
          </figure>
        </div>
        <nav className={styles.navigation} aria-label={`محتويات صفحة ${service.shortTitle}`}>
          <a href="#service-price">السعر وما يشمله <Icon name="arrow" width="15" height="15" /></a>
          <a href="#service-faq">أسئلة قبل الحجز <Icon name="arrow" width="15" height="15" /></a>
          <a href="#service-preparation">تعليمات التحضير <Icon name="arrow" width="15" height="15" /></a>
          <a href="#service-location">الموقع والاتجاهات <Icon name="arrow" width="15" height="15" /></a>
        </nav>
      </div>
    </section>
  );
}

export function ServiceMobileActions({ service }: { service: Service }) {
  return <nav className={styles.mobileBar} aria-label={`تواصل لحجز ${service.shortTitle}`}>
    <a className={styles.call} href={site.phoneDial} data-cta={`service_${service.slug}_mobile_call`}>
      <Icon name="call" width="21" height="21" /><span>اتصال <small dir="ltr">0559617558</small></span>
    </a>
    <a className={styles.whatsapp} href={enquiryUrl(service)} target="_blank" rel="noopener noreferrer" data-cta={`service_${service.slug}_mobile_whatsapp`}>
      <Icon name="whatsapp" width="22" height="22" /><span>واتساب <small>السعر والموعد</small></span>
    </a>
  </nav>;
}

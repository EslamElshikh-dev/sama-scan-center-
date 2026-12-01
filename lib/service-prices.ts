// Current advertised amounts confirmed by the business owner on 2026-11-30.
// No unconfirmed discount, tax treatment, inclusions or expiry is implied.
const servicePrices: Record<string, number> = {
  "mri-riyadh": 600,
  "ultrasound-riyadh": 190,
  "3d-4d-ultrasound-riyadh": 250,
  "doppler-duplex-riyadh": 250,
};

export function getServicePrice(slug: string): number | undefined {
  return Object.hasOwn(servicePrices, slug) ? servicePrices[slug] : undefined;
}

export function servicePriceAnswer(slug: string, title: string): string {
  const amount = getServicePrice(slug);
  const introduction = amount ? `السعر المعلن لفحص ${title} هو ${amount} ريال.` : "تواصل مع الاستقبال لمعرفة سعر الفحص.";
  return `${introduction} أكد اسم الفحص والمنطقة المطلوبة كما وردا في طلب الطبيب، وما يشمله السعر، وأي تفاصيل خاصة بطلبك قبل تثبيت الموعد.`;
}

export function servicePriceMessage(slug: string, title: string): string {
  const amount = getServicePrice(slug);
  const price = amount ? ` بسعر ${amount} ريال` : "";
  return `مرحبًا سما سكان، أريد حجز ${title}${price}. أرجو تأكيد تفاصيل الفحص وما يشمله السعر وأقرب موعد متاح.`;
}

export function serviceWhatsappUrl(slug: string, title: string, phoneE164: string): string {
  return `https://wa.me/${phoneE164.replace(/\D/g, "")}?text=${encodeURIComponent(servicePriceMessage(slug, title))}`;
}

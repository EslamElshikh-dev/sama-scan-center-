// Advertised prices confirmed on 2026-11-30. The MRI price was updated on 2026-12-24.
// No unconfirmed discount, tax treatment, inclusions or expiry is implied.
const servicePrices: Record<string, number> = {
  "mri-riyadh": 599,
  "ultrasound-riyadh": 190,
  "3d-4d-ultrasound-riyadh": 250,
  "doppler-duplex-riyadh": 250,
};

export const tabbyDetails = "اسأل الاستقبال قبل الحجز عن توفّر تابي لفحصك، وراجع خيارات الدفع قبل التأكيد. تخضع الموافقة لشروط تابي.";

export function getServicePrice(slug: string): number | undefined {
  return Object.hasOwn(servicePrices, slug) ? servicePrices[slug] : undefined;
}

export function servicePriceAnswer(slug: string, title: string): string {
  const amount = getServicePrice(slug);
  if (!amount) return "تواصل مع الاستقبال لمعرفة سعر الفحص.";
  return `السعر المعلن لفحص ${title} هو ${amount} ريال. الدفع بتابي متاح في المركز ويخضع لموافقة تابي. أكّد مع الاستقبال اسم الفحص والمنطقة كما وردا في طلب الطبيب، وما يشمله السعر وخيارات الدفع قبل الحجز.`;
}

export function servicePriceMessage(slug: string, title: string): string {
  const amount = getServicePrice(slug);
  const price = amount ? ` بسعر ${amount} ريال` : "";
  return `مرحبًا سما سكان، أريد حجز ${title}${price}. أرجو تأكيد تفاصيل الفحص وما يشمله السعر وأقرب موعد متاح.`;
}

export function serviceWhatsappUrl(slug: string, title: string, phoneE164: string, intent: "booking" | "price" = "booking"): string {
  const amount = getServicePrice(slug);
  const advertisedPrice = amount ? ` (${amount} ريال)` : "";
  const message = intent === "price"
    ? `مرحبًا سما سكان، أستفسر عن سعر فحص ${title}${advertisedPrice}. ما الذي يشمله السعر؟`
    : servicePriceMessage(slug, title);
  return `https://wa.me/${phoneE164.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

const enquiryServices = [
  { slug: "mri-riyadh", title: "الرنين المغناطيسي", pattern: /رنين|مغناطيس|\bmri\b/i },
  { slug: "3d-4d-ultrasound-riyadh", title: "سونار 3D و4D", pattern: /ثلاثي|رباعي|[34]\s*d\b/i },
  { slug: "doppler-duplex-riyadh", title: "الدوبلر والدوبلكس", pattern: /دوبلر|دوبلكس|\bdoppler\b|\bduplex\b/i },
  { slug: "ultrasound-riyadh", title: "السونار والموجات فوق الصوتية", pattern: /سونار|موجات|تلفزيون|تليفزيون|\bultrasound\b/i },
] as const;

function normalizeEnquiry(message: string): string {
  return message.normalize("NFKC").replace(/[\u064b-\u065f\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/٣/g, "3").replace(/٤/g, "4");
}

export function enquiryServiceSlug(message: string, fallbackSlug?: string): string | undefined {
  const normalized = normalizeEnquiry(message);
  if (/مقطعي|سيني|اسنان|ماموجرام|كثاف|\bct\b|x[ -]?ray/i.test(normalized)) return undefined;
  const specific = enquiryServices.slice(0, 3).filter(service => service.pattern.test(normalized));
  if (specific.length > 1) return undefined;
  if (specific.length === 1) {
    if (specific[0].slug === "mri-riyadh" && enquiryServices[3].pattern.test(normalized)) return undefined;
    return specific[0].slug;
  }
  if (enquiryServices[3].pattern.test(normalized)) return enquiryServices[3].slug;
  return fallbackSlug && getServicePrice(fallbackSlug) ? fallbackSlug : undefined;
}

export function priceEnquiryAnswer(message: string, fallbackSlug?: string): string | undefined {
  const normalized = normalizeEnquiry(message);
  const asksPrice = /سعر|اسعار|تكلف|بكم|كام|\bprice\b|\bcost\b|how much/i.test(normalized);
  const asksTabby = /(?:^|[^\p{L}])(?:[وف]?ب?تاب[يى]|tabby)(?!\p{L})/iu.test(normalized);
  if (!asksPrice && !asksTabby) return undefined;
  if (/مقطعي|سيني|اسنان|ماموجرام|كثاف|\bct\b|x[ -]?ray/i.test(normalized)) return "لا أملك سعرًا مؤكدًا لهذا الفحص. تواصل مع الاستقبال باسم الفحص المكتوب في طلب الطبيب لتأكيد توفره وسعره قبل الحجز.";
  if (!asksPrice) return `نقبل تابي في سما سكان. ${tabbyDetails}`;
  const slug = enquiryServiceSlug(message, fallbackSlug);
  const service = enquiryServices.find(item => item.slug === slug);
  if (service) return servicePriceAnswer(service.slug, service.title);
  return `الأسعار المعلنة في سما سكان: ${enquiryServices.map(item => `${item.title}: ${getServicePrice(item.slug)} ريال`).join("؛ ")}. الدفع بتابي متاح في المركز ويخضع لموافقة تابي. أكّد نوع الفحص والمنطقة وما يشمله السعر وخيارات الدفع مع الاستقبال قبل الحجز.`;
}

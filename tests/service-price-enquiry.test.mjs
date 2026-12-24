import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enquiryServiceSlug, priceEnquiryAnswer, serviceWhatsappUrl } from '../lib/service-prices.ts';

test('price questions use the announced amount before general preparation advice', () => {
  for (const [question, price] of [['كم سعر الرنين؟', 600], ['تكلفة الأشعة التلفزيونية', 190], ['بكم سونار ٤D؟', 250], ['سعر دوبلكس', 250], ['MRI price', 600], ['سعر التليفزيونية', 190]]) {
    assert.ok(priceEnquiryAnswer(question).includes(`${price} ريال`), question);
  }
  assert.equal(priceEnquiryAnswer('كم يستغرق الرنين؟'), undefined);
});

test('Tabby enquiries explain approval without quoting instalments or unrelated exam prices', () => {
  for (const question of ['عندكم تابي؟', 'أقدر أدفع بتابي؟', 'Tabby?']) {
    const answer = priceEnquiryAnswer(question, 'mri-riyadh');
    assert.match(answer, /نقبل تابي/);
    assert.match(answer, /الموافقة لشروط تابي/);
    assert.doesNotMatch(answer, /ريال|[0-9٠-٩]/);
  }
  assert.match(priceEnquiryAnswer('سعر الرنين وهل تقبلون تابي؟'), /600 ريال.*لموافقة تابي/);
  assert.match(priceEnquiryAnswer('ما الأسعار؟'), /190 ريال.*تابي/);
  assert.doesNotMatch(priceEnquiryAnswer('سعر الأشعة المقطعية بتابي؟', 'mri-riyadh'), /ريال|نقبل تابي/);
  assert.equal(priceEnquiryAnswer('هل التقرير كتابي؟'), undefined);
});

test('an explicit examination overrides the page context and special sonars stay distinct', () => {
  assert.equal(enquiryServiceSlug('سعر سونار 4d', 'ultrasound-riyadh'), '3d-4d-ultrasound-riyadh');
  assert.equal(enquiryServiceSlug('سعر سونار دوبلر', 'ultrasound-riyadh'), 'doppler-duplex-riyadh');
  assert.ok(priceEnquiryAnswer('السعر؟', 'mri-riyadh').includes('600 ريال'));
  assert.ok(priceEnquiryAnswer('سعر الدوبلر؟', 'mri-riyadh').includes('250 ريال'));
});

test('ambiguous or unknown contexts never silently choose a price', () => {
  const answer = priceEnquiryAnswer('أسعار الرنين والدوبلر', 'mri-riyadh');
  assert.equal(enquiryServiceSlug('أسعار الرنين والدوبلر', 'mri-riyadh'), undefined);
  assert.ok(answer.includes('600 ريال') && answer.includes('190 ريال') && answer.includes('250 ريال'));
  assert.equal(enquiryServiceSlug('السعر؟', 'unknown'), undefined);
  assert.equal(enquiryServiceSlug('سعر الرنين والسونار', 'mri-riyadh'), undefined);
  assert.ok(!priceEnquiryAnswer('سعر الأشعة المقطعية؟', 'mri-riyadh').includes('600'));
});

test('booking and price enquiries retain the service, advertised amount and reception number', () => {
  for (const [slug, title, amount] of [['mri-riyadh', 'الرنين المغناطيسي', 600], ['ultrasound-riyadh', 'السونار', 190]]) {
    const booking = new URL(serviceWhatsappUrl(slug, title, '+966559617558'));
    const price = new URL(serviceWhatsappUrl(slug, title, '+966559617558', 'price'));
    for (const url of [booking, price]) {
      assert.equal(url.origin + url.pathname, 'https://wa.me/966559617558');
      assert.ok(url.searchParams.get('text').includes(title));
      assert.ok(url.searchParams.get('text').includes(`${amount} ريال`));
    }
    assert.match(booking.searchParams.get('text'), /أريد حجز/);
    assert.doesNotMatch(price.searchParams.get('text'), /حجز/);
  }
});

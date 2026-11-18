export const BOT_TEXT = {
  tr: {
    start: '<b>Giriş kodun</b>\n<code>{code}</code>\n10 dakika geçerli. Amon sitesinde bu kodu yaz.',
    startUnavailable: 'Giriş şu anda kullanılamıyor. Biraz sonra tekrar dene.',
    needStart: 'Önce /start yazıp siteye giriş yap.',
    unavailable: 'Bu özellik şu anda kullanılamıyor.',
    help: '<b>Komutlar</b>\n/start — giriş kodu\n/bugun — bugünün kârı\n/zarar — son 30 günde zarar eden ürünler\n/durdur — bildirimleri sustur\n/baslat — bildirimleri aç\n/test — deneme bildirimi\n/yardim — bu liste',
    todayTitle: 'Bugün',
    todayLine: 'Tahmini net kâr: {amount}',
    todayOrders: 'Sipariş: {count}',
    missingLine: 'Maliyet eksik: {count} satır (toplama katılmadı)',
    lossTitle: 'Son {days} günde zarar eden ürünler',
    lossNone: 'Son {days} günde zarar eden ürün yok.',
    lossLine: '• {name} — {amount} ({units} adet)',
    muted: 'Bildirimler kapalı. Açmak için /baslat yaz.',
    unmuted: 'Bildirimler açık.',
    test: '<b>TEST bildirimi</b>\nBu bir deneme mesajıdır. Bildirimler çalışıyor.',
    newOrders: '{count} yeni sipariş',
    newOrderHeader: 'Yeni sipariş',
    orderLine: '• {qty}× {name} — {amount}',
    orderMissing: '• {qty}× {name} — maliyet eksik',
    orderLoss: 'Bu sipariş zarar ediyor.',
    credentials: 'API bilgileri geçersiz. Mağazayı yeniden bağla.',
    dailyTitle: 'Günlük özet',
    monthLine: 'Bu ay: {amount}',
    unknown: 'Bilmediğim bir komut. /yardim yaz.',
    rateLimited: 'Çok fazla komut. Bir dakika sonra dene.',
    storeNotFound: 'Bağlı mağaza yok. Amon sitesinden mağaza bağla.',
    disclaimer: 'Tahmini net kâr; sipariş verisine dayanır, kesin pazar yeri ödemesi farklı olabilir.',
  },
  en: {
    start: '<b>Your login code</b>\n<code>{code}</code>\nValid for 10 minutes. Enter it on the Amon site.',
    startUnavailable: 'Login is unavailable right now. Please try again shortly.',
    needStart: 'Write /start and log in on the site first.',
    unavailable: 'This feature is unavailable right now.',
    help: '<b>Commands</b>\n/start — login code\n/bugun — today\'s profit\n/zarar — loss-making products in the last 30 days\n/durdur — mute alerts\n/baslat — unmute alerts\n/test — test alert\n/yardim — this list',
    todayTitle: 'Today',
    todayLine: 'Estimated net profit: {amount}',
    todayOrders: 'Orders: {count}',
    missingLine: 'Cost missing: {count} lines (excluded from totals)',
    lossTitle: 'Loss-making products in the last {days} days',
    lossNone: 'No loss-making products in the last {days} days.',
    lossLine: '• {name} — {amount} ({units} units)',
    muted: 'Alerts are off. Write /baslat to turn them on.',
    unmuted: 'Alerts are on.',
    test: '<b>TEST alert</b>\nThis is a test message. Alerts are working.',
    newOrders: '{count} new orders',
    newOrderHeader: 'New order',
    orderLine: '• {qty}× {name} — {amount}',
    orderMissing: '• {qty}× {name} — cost missing',
    orderLoss: 'This order is losing money.',
    credentials: 'API credentials are invalid. Reconnect the store.',
    dailyTitle: 'Daily summary',
    monthLine: 'This month: {amount}',
    unknown: 'I do not know that command. Write /yardim.',
    rateLimited: 'Too many commands. Try again in a minute.',
    storeNotFound: 'No store connected. Connect one on the Amon site.',
    disclaimer: 'Estimated net profit, based on order data; final marketplace settlement may differ.',
  },
};

export function botLocale(value) {
  return String(value || '').toLowerCase().startsWith('en') ? 'en' : 'tr';
}

export function bt(locale, key, vars = {}) {
  const language = locale === 'en' ? 'en' : 'tr';
  const template = BOT_TEXT[language][key] ?? BOT_TEXT.tr[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  ));
}

export const BOT_KEYS = Object.keys(BOT_TEXT.tr);

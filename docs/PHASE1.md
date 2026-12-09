# Aşama 1 — Test kontrol listesi

Uygulama: `app-release.apk` (arm64). Cihaz: Redmi 15, 4 GB RAM.

## 1. Kurulum

- [ ] APK telefona kuruldu, simge ve "Amon" adı görünüyor.
- [ ] İlk açılışta karanlık, altın detaylı kurulum ekranı açılıyor.
- [ ] Cihaz bilgisi doğru görünüyor (model + RAM).
- [ ] 4 GB cihazda **Qwen3.5 0.8B** seçili geliyor; 2B de seçilebiliyor.

## 2. Model indirme

- [ ] İndirme otomatik başlıyor; yüzde, MB ve hız güncelleniyor.
- [ ] **Duraklat** çalışıyor, **Devam et** kaldığı yerden sürüyor.
- [ ] Uygulamayı tamamen kapatıp aç: ilerleme korunuyor, indirme devam ediyor.
- [ ] İndirme bitince "Sohbete başla" etkinleşiyor.
- [ ] Whisper base modeli de indirilebiliyor (sohbeti bekletmeden).
- [ ] Uçak modunda indirme anlaşılır bir hata veriyor, uygulama çökmüyor.

## 3. Sohbet

- [ ] Küre beklerken yavaş, düşünürken daha canlı hareket ediyor.
- [ ] "Kendini kısaca tanıt." → Türkçe, akıcı yanıt geliyor.
- [ ] Yanıt yazarken akıyor; ■ düğmesi üretimi durduruyor.
- [ ] Uzun yanıtta kaydırma ve klavye davranışı düzgün.
- [ ] Uygulamayı kapatıp aç: son sohbet geri geliyor.
- [ ] **Uçak modu + yeniden açılış:** model yüklüyken sohbet çalışıyor
  (ilk mesajda model yüklenmesi 5–20 sn sürebilir).
- [ ] Cevap içinde ` thinking` etiketi veya ham şablon metni görünmüyor.

## 4. Ayarlar

- [ ] 0.8B ↔ 2B geçişi yapılabiliyor; seçim uygulama yeniden açılınca korunuyor.
- [ ] Seçilen model indirilmemişse indirme başlıyor.
- [ ] "Düşünme modu: Kapalı" görünüyor.
- [ ] Model silme onay istiyor.
- [ ] Sohbeti temizleme onay istiyor ve geçmişi siliyor.
- [ ] Mahremiyet metni okunabiliyor.

## 5. Kararlılık

- [ ] 10–15 mesajlık sohbetten sonra çökme yok.
- [ ] Model değiştirdikten sonra ilk yanıt geliyor (eski model bellekten bırakılıyor).
- [ ] Ana ekrana dönüp tekrar açınca sohbet bozulmuyor.
- [ ] 2B modelde bellek yetersizse uygulama çökmek yerine anlaşılır hata veriyor.

## Bilinen sınırlar (aşama 1)

- Sesli giriş/çıkış henüz yok (aşama 2).
- Dosya, uygulama, alarm, kişi erişimi henüz yok (aşama 3+).
- APK hata ayıklama anahtarıyla imzalı.
- Yalnızca `arm64-v8a` derlenir.

## Geri bildirim

Hangi adım geçti/geçmedi, ekran görüntüsü ve varsa hata metnini ilet.
Aşama 2'ye ancak bu liste onaylandıktan sonra geçilecek.

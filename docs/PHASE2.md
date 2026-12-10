# Aşama 2 — Sesli sohbet test kontrol listesi

Uygulama: `amon-0.2.0-phase2-arm64.apk` (arm64). Cihaz: Redmi 15, 4 GB RAM.

## 1. Arayüz

- [ ] Altta üç sekme var: **Amon**, **Sohbet**, **Ayarlar**. Hepsi koyu.
- [ ] Amon sekmesi tam ekran: ortada derin, yumuşak küre; altta mikrofon ve durum.
- [ ] Kürede halka yığını, yörünge noktaları veya gereksiz çizgiler yok.
- [ ] Küre beklerken yavaş, dinlerken sesle birlikte, düşünürken ve konuşurken farklı nefes alıyor.
- [ ] Sohbet sekmesi tam ekran mesajları ve yazı kutusunu gösteriyor.
- [ ] Asistan cevabında **kalın**, *italik*, `kod`, başlık, liste ve kod bloğu düzgün görünüyor.
- [ ] Sistem gezinme çubuğu ve sekme çubuğu koyu; parlak/neon renk yok.

## 2. Mikrofon izni

- [ ] İlk mikrofon dokunuşunda Android izin penceresi açılıyor ve gerekçeyi açıklıyor.
- [ ] İzin verilince dinleme başlıyor.
- [ ] İzin reddedilince uygulama çökmüyor; "Ayarları aç" seçeneği çıkıyor.
- [ ] "Ayarları aç" uygulamanın Android ayar sayfasını açıyor.
- [ ] İzin ayarlardan verilip uygulamaya dönünce Ayarlar > İzinler bölümü **Açık** gösteriyor.

## 3. Sesli sohbet

- [ ] Whisper base modeli indirilmişse Amon sekmesinde "Ses modeli hazır değil" uyarısı yok.
- [ ] Mikrofona dokun → durum **Dinliyorum** oluyor, küre sesle hareket ediyor.
- [ ] Konuşmayı bırakınca ~1–1,5 saniye içinde kayıt kendiliğinden bitiyor.
- [ ] Durum sırasıyla **Çeviriyorum → Düşünüyorum → Konuşuyorum → Hazır** ilerliyor.
- [ ] Duyduğu metin ekranda "DUYDUĞUM" olarak görünüyor ve doğru Türkçe.
- [ ] Cevap kısa, akıcı ve düzgün Türkçe; `think`, `<|im_end|>` gibi ham metin yok.
- [ ] Cevap Android'in Türkçe sesiyle okunuyor.
- [ ] Konuşurken büyük düğme **Sesi durdur** oluyor ve sesi hemen kesiyor.
- [ ] Dinlerken düğme **Kaydı bitir** olarak kaydı erken bitiriyor.
- [ ] Cevap üretilirken **Durdur** üretimi kesiyor; yarım cevap sohbette kalıyor.
- [ ] Cevap Sohbet sekmesinde de aynı mesaj olarak görünüyor.

## 4. Bellek ve kararlılık

- [ ] Sesli soru → sesli cevap → hemen Sohbet'te yazılı soru: çökme yok.
- [ ] Yazılı sohbetten Amon sekmesine geçip mikrofona basınca çökme yok.
- [ ] Whisper ve beyin aynı anda yüklenmiyor; 4 GB cihazda bellek hatası görülmüyor.
- [ ] 10–15 sesli/yazılı mesajdan sonra uygulama akıcı kalıyor.
- [ ] Uygulamayı kapatıp açınca sohbet ve ayarlar korunuyor.

## 5. Ayarlar

- [ ] **Zihin:** 0.8B ↔ 2B geçişi çalışıyor; seçim yeniden açılışta korunuyor.
- [ ] **Düşünme modu** açılıp kapatılabiliyor; kapatınca cevap doğrudan geliyor.
- [ ] **Bağlam penceresi** 1024 / 2048 / 3072 / 4096 arasında değişiyor.
- [ ] **Temperature** ve **Maksimum cevap** −/+ ile değişiyor, yeniden açılışta korunuyor.
- [ ] **Sistem talimatı** düzenlenebiliyor; "Varsayılan talimata dön" çalışıyor.
- [ ] **Sesli cevap** kapatılınca Amon yalnızca yazıyor, ses çıkarmıyor.
- [ ] **Konuşma hızı** değişiyor; "Sesi dene" yeni hızda okuyor.
- [ ] **İzinler** bölümü mikrofon durumunu doğru gösteriyor.
- [ ] **Ayarları varsayılana döndür** onay istiyor; sohbet ve modeller silinmiyor.
- [ ] Model silme ve sohbet temizleme onay istiyor.

## 6. Kalite

- [ ] Cevaplar çoğunlukla 2–3 cümle; gereksiz giriş ve tekrar yok.
- [ ] Aynı cümle arka arkaya tekrarlanmıyor (repeat penalty).
- [ ] Türkçe ekler ve noktalama doğal.
- [ ] Bilmediği soruda uydurmuyor, açıkça söylüyor.
- [ ] Uçak modunda sesli sohbet tamamen çalışıyor (modeller önceden indirilmişse).

## Bilinen sınırlar (aşama 2)

- Dosya, uygulama, alarm, kişi, bildirim erişimi henüz yok (aşama 3+).
- "Amon" ile uyandırma henüz yok (aşama 5); mikrofon düğmesine dokunmak gerekir.
- Türkçe TTS cihazın konuşma motoruna bağlıdır; motor yoksa yazılı cevap görünür.
- APK hata ayıklama anahtarıyla imzalı; yalnızca `arm64-v8a`.

## Geri bildirim

Hangi adım geçti/geçmedi, ekran görüntüsü ve varsa hata metnini ilet.
Aşama 3'e ancak bu liste onaylandıktan sonra geçilecek.

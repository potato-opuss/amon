# Amon

Telefonunda yaşayan, çevrimdışı, Türkçe sesli kişisel asistan.

Amon; sesini duyan, tamamen cihazında düşünen ve seninle Türkçe konuşan bir
asistandır. Zihni ve kulağı telefonunda çalışır: yazdıkların, sesin, dosyaların ve
kişilerin hiçbir sunucuya gönderilmez. İnternet yalnızca model dosyalarını indirmek
için kullanılır.

- **Lisans:** MIT
- **Platform:** Android (Redmi 15 / 4 GB RAM hedefi)
- **Teknoloji:** React Native + TypeScript, Kotlin yerel modülleri,
  [llama.rn](https://github.com/mybigday/llama.rn) (Qwen3.5), whisper.rn (Whisper base)
- **APK:** GitHub Actions ile derlenir

---

## Durum

| Aşama | Kapsam | Durum |
| --- | --- | --- |
| 1 | Arayüz + model indirme + yazılı sohbet | **Tamamlandı** |
| 2 | Sekmeli arayüz + sesli sohbet (Whisper + Türkçe TTS) | **Tamamlandı — test bekliyor** |
| 3 | Alarm, uygulama açma, dosya arama | Planlandı |
| 4 | Alttan açılan asistan paneli | Planlandı |
| 5 | "Amon" ile uyandırma (Vosk) | Planlandı |
| 6 | Diğer erişimler + Erişilebilirlik ile ekran kontrolü | Planlandı |

Her aşama, derleme başarılı olana kadar düzeltilir; kullanıcı test edip onaylamadan
sonraki aşamaya geçilmez.

### Aşama 1'de olanlar

- Karanlık, sinematik arayüz: gece mavisi, mat altın, hafif Antik Mısır dokunuşu.
- Ortada nefes alan küre: beklerken, düşünürken ve yazarken farklı hareket eder.
- İlk açılışta model indirme: ilerleme çubuğu, hız, **duraklat/devam** ve
  kaldığı yerden sürdürme.
- Qwen3.5 2B Q4_K_M (varsayılan) ve Qwen3.5 0.8B Q4_K_M (az RAM) seçimi.
  4 GB'lı cihazlarda ilk açılışta 0.8B önerilir; ayarlardan değiştirilebilir.
- Düşünme kapalı (`enable_thinking: false`).
- Tamamen çevrimdışı yazılı sohbet, akış halinde yanıt, durdurma.
- Sohbet ve ayarlar cihazda saklanır.
- Whisper base modeli indirilebilir (aşama 2 için hazır bekler).
- GitHub Actions ile `arm64-v8a` APK üretimi.

### Aşama 2'de olanlar

- Üç sekme: **Amon** (tam ekran küre + mikrofon), **Sohbet**, **Ayarlar**.
- Tek parça, derinlikli küre; halka/yörünge yığını ve neon yok. Ses seviyesine tepki verir.
- Sesli sohbet: Whisper base (Türkçe) → Qwen → Android Türkçe TTS.
- Sessizlikte kayıt kendiliğinden biter; duyulan metin ekranda görünür.
- Durumlar: **Hazır / Dinliyorum / Çeviriyorum / Düşünüyorum / Konuşuyorum**.
- Konuşmayı ve üretimi durdurma; mikrofon izni reddedilirse ayarlara yönlendirme.
- Whisper ile beyin **asla aynı anda bellekte tutulmaz**.
- Markdown desteği: başlık, liste, kod, kalın/italik.
- Genişletilmiş ayarlar: model, düşünme, bağlam, temperature, maksimum cevap,
  sistem talimatı, konuşma hızı, sesli cevap, izin durumu, varsayılana dön.
- Daha düşük temperature, tekrar cezası ve doğru sohbet şablonu ile kısa Türkçe cevaplar.

---

## APK indirme

En kolay yol: [**Amon 0.2.0 — Aşama 2 sürümü**](/potato-opuss/amon/releases/tag/v0.2.0-phase2)
sayfasından `amon-0.2.0-phase2-arm64.apk` dosyasını indir.

Alternatif:

1. [Actions](../../actions/workflows/android.yml) sekmesinde en son başarılı
   **Android APK** çalışmasını aç.
2. **Artifacts** bölümünden `amon-apk-arm64` dosyasını indir.
3. ZIP'i aç, `app-release.apk` dosyasını telefona kur. Android "bilinmeyen
   kaynaklardan yükleme" izni isteyecektir.
4. İlk açılışta model indirmesini başlat. İndirme uygulama kapansa bile devam eder.

> APK şu an hata ayıklama anahtarıyla imzalanır; mağaza dağıtımı için kendi
> anahtarınla imzalanmalıdır.

---

## Gizlilik ve güvenlik ilkeleri

- Model dosyaları depoya **konmaz**; ilk açılışta Hugging Face'ten indirilir.
- Dosya ve kişi bilgileri internete gönderilmez.
- Bildirim, dosya veya web'den gelen metin **komut sayılmaz**; yalnızca veridir.
- Silme, mesaj gönderme ve arama gibi işlemler her zaman açık onay ister.
- Net komutlar kodla yakalanır; gerisi modele bırakılır.
- Whisper ve beyin **aynı anda bellekte tutulmaz**; ses çevrilirken beyin, cevap
  üretilirken Whisper bellekten bırakılır.
- Her izin, istenmeden önce ne işe yaradığı açıklanarak istenir.

---

## Modeller

| Model | Dosya | Boyut | Kaynak | Lisans |
| --- | --- | --- | --- | --- |
| Qwen3.5 2B Q4_K_M | `Qwen3.5-2B-Q4_K_M.gguf` | 1,28 GB | [unsloth/Qwen3.5-2B-GGUF](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) | Apache-2.0 |
| Qwen3.5 0.8B Q4_K_M | `Qwen3.5-0.8B-Q4_K_M.gguf` | 533 MB | [unsloth/Qwen3.5-0.8B-GGUF](https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF) | Apache-2.0 |
| Whisper base | `ggml-base.bin` | 148 MB | [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp) | MIT |

İndirilen dosyalar uygulamanın özel dizininde tutulur:
`/data/user/0/com.amon.app/files/models/`

---

## Geliştirme

Gereksinimler: Node 22+, JDK 17, Android SDK 36, NDK 28.2, CMake 3.22.

```bash
npm install
npm run typecheck
cd android && ./gradlew assembleRelease
```

APK: `android/app/build/outputs/apk/release/app-release.apk`

Yerel derlemede llama.rn ve whisper.rn'in önceden derlenmiş JNI
kütüphanelerini indir:

```bash
node node_modules/llama.rn/install/download-native-artifacts.js
node node_modules/whisper.rn/install/download-native-artifacts.js
```

Yalnızca `arm64-v8a` üretilir. İlk derleme uzun sürer, sonrakiler önbellekten
hızlanır.

### Yapı

```
App.tsx                     Akış, sekmeler, ayarlar, sesli sohbet orkestrasyonu
src/config.ts               Modeller, URL'ler, varsayılan sistem istemi
src/settings.ts             Ayarlar tipi, varsayılanlar, doğrulama
src/native.ts               Kotlin köprüsü (indirme, ayarlar, cihaz, ses)
src/useDownloads.ts         Duraklatılabilir indirme durumu
src/useVoice.ts             Dinle → çevir → düşün → konuş akışı
src/llm.ts                  llama.rn oturumu, sohbet şablonu, üretim
src/speech.ts               whisper.rn çeviri, TTS, mikrofon izni
src/components/Orb.tsx      Derinlikli, nefes alan küre
src/components/Markdown.tsx Hafif Markdown görüntüleyici
src/components/TabBar.tsx   Koyu alt gezinme çubuğu
src/screens/                Home (Amon), Chat, Settings, Setup
android/.../AmonModule.kt   OkHttp ile Range destekli indirici
android/.../AmonVoiceModule.kt  16 kHz kayıt, sessizlikte otomatik bitiş, TTS
```

### İzin yol haritası

Aşama 3+ için istenecek izinler ve gerekçeleri:

| İzin | Neden |
| --- | --- |
| `READ_MEDIA_*` / tüm dosyalar | Ada, türe, tarihe göre dosya arama; açma/paylaşma |
| `QUERY_ALL_PACKAGES` | Yüklü uygulamaları adıyla açma |
| `SET_ALARM`, `SCHEDULE_EXACT_ALARM` | Alarm ve zamanlayıcı |
| `CAMERA` | Fener |
| `MODIFY_AUDIO_SETTINGS` | Ses seviyesi |
| `WRITE_SETTINGS` | Parlaklık |
| `READ_CONTACTS`, `CALL_PHONE` | Kişi arama (onaylı) |
| `SEND_SMS` | Mesaj gönderme (onaylı) |
| `READ_CALENDAR` | Takvim |
| `POST_NOTIFICATIONS`, NotificationListener | Bildirim okuma |
| `BIND_ACCESSIBILITY_SERVICE` | Ekran kontrolü (aşama 6, açık rıza) |

---

## Test

Aşama 2 test adımları: [docs/PHASE2.md](docs/PHASE2.md)  
Aşama 1 test adımları: [docs/PHASE1.md](docs/PHASE1.md)

## Katkı

MIT lisansı altında katkıya açıktır. Güvenlik ve mahremiyet ilkeleri tartışmasız
kabul edilir: onaysız işlem yok, dış veri komut değildir.

## Eski proje

Deponun eski web uygulaması `legacy-web` dalında korunmaktadır.

# Amon

Telefonunda yaşayan, çevrimdışı, Türkçe sesli kişisel asistan.

Amon; sesini duyan, düşünen ve seninle konuşan bir asistan olmak üzere tasarlandı.
Zihni ve kulağı cihazında çalışır: yazdıkların, dosyaların ve kişilerin hiçbir
sunucuya gönderilmez. İnternet yalnızca model dosyalarını indirmek için kullanılır.

- **Lisans:** MIT
- **Platform:** Android (Redmi 15 / 4 GB RAM hedefi)
- **Teknoloji:** React Native + TypeScript, Kotlin yerel modülleri,
  [llama.rn](https://github.com/mybigday/llama.rn) (Qwen3.5), whisper.rn (Whisper base)
- **APK:** GitHub Actions ile derlenir

---

## Durum

| Aşama | Kapsam | Durum |
| --- | --- | --- |
| 1 | Arayüz + model indirme + yazılı sohbet | **Tamamlandı — test bekliyor** |
| 2 | Sesli sohbet (Whisper + Türkçe TTS) | Planlandı |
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
- Whisper base modeli indirilebilir (sesli sohbet aşama 2'de bağlanacak).
- GitHub Actions ile `arm64-v8a` APK üretimi.

---

## APK indirme

En kolay yol: [**Amon 0.1.0 — Aşama 1 sürümü**](../../releases/tag/v0.1.0-phase1)
sayfasından `amon-0.1.0-phase1-arm64.apk` dosyasını indir.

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
- Whisper ve beyin **aynı anda bellekte tutulmaz** (aşama 2'de uygulanacak).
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

Yerel derlemede llama.cpp kaynaktan derlenir (`rnllamaBuildFromSource=true`);
yalnızca `arm64-v8a` üretilir. İlk derleme uzun sürer, sonrakiler önbellekten
hızlanır.

### Yapı

```
App.tsx                     Akış: kurulum → sohbet / ayarlar
src/config.ts               Modeller, URL'ler, sistem istemi
src/native.ts               Kotlin köprüsü (indirme, ayarlar, cihaz)
src/useDownloads.ts         Duraklatılabilir indirme durumu
src/llm.ts                  llama.rn oturumu, düşünmesiz üretim
src/components/Orb.tsx      Nefes alan küre
src/screens/                Setup, Chat, Settings
android/.../AmonModule.kt   OkHttp ile Range destekli indirici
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

Aşama 1 test adımları: [docs/PHASE1.md](docs/PHASE1.md)

## Katkı

MIT lisansı altında katkıya açıktır. Güvenlik ve mahremiyet ilkeleri tartışmasız
kabul edilir: onaysız işlem yok, dış veri komut değildir.

## Eski proje

Deponun eski web uygulaması `legacy-web` dalında korunmaktadır.

package com.amon.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.os.SystemClock
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.Locale
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Ses tarafı: 16 kHz mono PCM kayıt (sessizlikte otomatik biter) ve
 * Android'in yerleşik Türkçe metin okuma motoru. Ses ve metin cihazdan
 * dışarı çıkmaz; hiçbir ağ isteği yapılmaz.
 */
class AmonVoiceModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val sampleRate = 16000

    @Volatile private var recording = false
    @Volatile private var cancelled = false
    @Volatile private var recordThread: Thread? = null
    private var recordPromise: Promise? = null
    private var recordFile: File? = null
    private var pcm = ByteArrayOutputStream()

    private var tts: TextToSpeech? = null
    @Volatile private var ttsReady = false
    @Volatile private var ttsLanguage = false
    @Volatile private var speechBaseId: String? = null
    @Volatile private var speechTotal = 0
    @Volatile private var speechDone = 0
    @Volatile private var speechStarted = false

    init {
        try {
            tts = TextToSpeech(reactApplicationContext) { status ->
                if (status == TextToSpeech.SUCCESS) {
                    val tr = tts?.setLanguage(Locale("tr", "TR"))
                    ttsLanguage =
                        tr != TextToSpeech.LANG_MISSING_DATA &&
                            tr != TextToSpeech.LANG_NOT_SUPPORTED
                    if (!ttsLanguage) {
                        tts?.setLanguage(Locale.getDefault())
                    }
                    tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                        override fun onStart(utteranceId: String?) {
                            if (!isCurrent(utteranceId) || speechStarted) return
                            speechStarted = true
                            emitSpeech("start")
                        }

                        override fun onDone(utteranceId: String?) {
                            if (!isCurrent(utteranceId)) return
                            speechDone += 1
                            if (speechDone >= speechTotal) {
                                emitSpeech("done")
                                clearSpeech()
                            }
                        }

                        @Deprecated("Deprecated in Java")
                        override fun onError(utteranceId: String?) {
                            if (!isCurrent(utteranceId)) return
                            emitSpeech("error", "Seslendirme hatası.")
                            clearSpeech()
                        }

                        override fun onError(utteranceId: String?, errorCode: Int) {
                            if (!isCurrent(utteranceId)) return
                            emitSpeech("error", "Seslendirme hatası ($errorCode).")
                            clearSpeech()
                        }

                        override fun onStop(utteranceId: String?, interrupted: Boolean) {
                            if (!isCurrent(utteranceId)) return
                            emitSpeech("done")
                            clearSpeech()
                        }
                    })
                    ttsReady = true
                }
            }
        } catch (e: Exception) {
            ttsReady = false
        }
    }

    override fun getName(): String = "AmonVoice"

    private fun emit(name: String, payload: com.facebook.react.bridge.WritableMap) {
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(name, payload)
    }

    private fun emitSpeech(type: String, error: String? = null) {
        val id = speechBaseId ?: return
        val map = Arguments.createMap()
        map.putString("id", id)
        map.putString("type", type)
        if (error != null) map.putString("error", error)
        emit("AmonSpeech", map)
    }

    private fun isCurrent(utteranceId: String?): Boolean {
        val base = speechBaseId ?: return false
        return utteranceId != null && utteranceId.startsWith("$base#")
    }

    private fun emitAmplitude(level: Double, isRecording: Boolean) {
        val map = Arguments.createMap()
        map.putDouble("level", level)
        map.putBoolean("recording", isRecording)
        emit("AmonAmplitude", map)
    }

    private fun clearSpeech() {
        speechBaseId = null
        speechTotal = 0
        speechDone = 0
        speechStarted = false
    }

    // ---------------------------------------------------------------- kayıt

    @ReactMethod
    fun startRecording(promise: Promise) {
        if (recording) {
            promise.reject("E_RECORDING", "Kayıt zaten sürüyor.")
            return
        }
        val granted = reactApplicationContext.checkSelfPermission(
            Manifest.permission.RECORD_AUDIO,
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            promise.reject("E_PERMISSION", "Mikrofon izni verilmedi.")
            return
        }

        val minBuffer = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        )
        if (minBuffer <= 0) {
            promise.reject("E_AUDIO", "Mikrofon başlatılamadı.")
            return
        }

        val recorder = try {
            AudioRecord.Builder()
                .setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
                        .build(),
                )
                .setBufferSizeInBytes(maxOf(minBuffer * 2, sampleRate))
                .build()
        } catch (e: Exception) {
            promise.reject("E_AUDIO", e.message ?: "Mikrofon açılamadı.")
            return
        }

        if (recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder.release()
            promise.reject("E_AUDIO", "Mikrofon hazır değil.")
            return
        }

        val dir = File(reactApplicationContext.cacheDir, "voice")
        if (!dir.exists()) dir.mkdirs()
        val file = File(dir, "amon-${System.currentTimeMillis()}.wav")

        recordFile = file
        recordPromise = promise
        cancelled = false
        pcm = ByteArrayOutputStream()
        recording = true

        val thread = Thread {
            runRecording(recorder, file)
        }
        recordThread = thread
        thread.start()
    }

    private fun runRecording(recorder: AudioRecord, file: File) {
        val buffer = ShortArray(sampleRate / 10) // 100 ms
        val startedAt = SystemClock.elapsedRealtime()
        var lastSpeechAt = startedAt
        var hasSpeech = false
        var lastEmit = 0L
        var smoothed = 0.0
        var restarted = 0

        try {
            recorder.startRecording()
            while (recording) {
                val read = recorder.read(buffer, 0, buffer.size)
                if (read <= 0) {
                    restarted += 1
                    if (restarted > 25) break
                    continue
                }
                restarted = 0

                var sum = 0.0
                val bytes = ByteArray(read * 2)
                for (i in 0 until read) {
                    val value = buffer[i].toInt()
                    bytes[i * 2] = (value and 0xFF).toByte()
                    bytes[i * 2 + 1] = ((value shr 8) and 0xFF).toByte()
                    sum += (value.toDouble() * value.toDouble())
                }
                pcm.write(bytes, 0, bytes.size)

                val rms = sqrt(sum / read)
                val level = min(1.0, rms / 6000.0)
                smoothed = smoothed * 0.55 + level * 0.45

                val now = SystemClock.elapsedRealtime()
                if (now - lastEmit > 90) {
                    lastEmit = now
                    emitAmplitude(smoothed, true)
                }

                if (smoothed > 0.07) {
                    hasSpeech = true
                    lastSpeechAt = now
                }

                val elapsed = now - startedAt
                if (elapsed > 20000) break
                if (hasSpeech && elapsed > 1600 && now - lastSpeechAt > 1200) break
                if (!hasSpeech && elapsed > 12000) break
            }
        } catch (e: Exception) {
            // Aşağıdaki finally sonucu bildirir.
        } finally {
            recording = false
            try {
                if (recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
                    recorder.stop()
                }
            } catch (_: Exception) {
            }
            recorder.release()
            emitAmplitude(0.0, false)

            val duration = pcm.size().toLong() * 1000L / (sampleRate * 2L)
            val promise = recordPromise
            recordPromise = null

            if (cancelled) {
                file.delete()
                promise?.reject("E_CANCELLED", "Kayıt iptal edildi.")
            } else if (pcm.size() == 0) {
                file.delete()
                promise?.reject("E_AUDIO", "Ses kaydedilemedi.")
            } else {
                try {
                    writeWav(file, pcm.toByteArray(), sampleRate)
                    val map = Arguments.createMap()
                    map.putString("path", file.absolutePath)
                    map.putDouble("durationMs", duration.toDouble())
                    map.putBoolean("hadSpeech", hasSpeech)
                    promise?.resolve(map)
                } catch (e: Exception) {
                    file.delete()
                    promise?.reject("E_AUDIO", e.message ?: "Kayıt yazılamadı.")
                }
            }
            pcm = ByteArrayOutputStream()
            recordThread = null
        }
    }

    private fun writeWav(file: File, data: ByteArray, rate: Int) {
        val channels = 1
        val bits = 16
        val byteRate = rate * channels * bits / 8
        DataOutputStream(BufferedOutputStream(FileOutputStream(file))).use { out ->
            out.writeBytes("RIFF")
            out.writeInt(Integer.reverseBytes(36 + data.size))
            out.writeBytes("WAVE")
            out.writeBytes("fmt ")
            out.writeInt(Integer.reverseBytes(16))
            out.writeShort(java.lang.Short.reverseBytes(1.toShort()).toInt())
            out.writeShort(java.lang.Short.reverseBytes(channels.toShort()).toInt())
            out.writeInt(Integer.reverseBytes(rate))
            out.writeInt(Integer.reverseBytes(byteRate))
            out.writeShort(java.lang.Short.reverseBytes((channels * bits / 8).toShort()).toInt())
            out.writeShort(java.lang.Short.reverseBytes(bits.toShort()).toInt())
            out.writeBytes("data")
            out.writeInt(Integer.reverseBytes(data.size))
            out.write(data)
            out.flush()
        }
    }

    @ReactMethod
    fun stopRecording() {
        recording = false
    }

    @ReactMethod
    fun cancelRecording() {
        cancelled = true
        recording = false
    }

    @ReactMethod
    fun deleteRecording(path: String, promise: Promise) {
        try {
            val file = File(Uri.parse(path).path ?: path)
            val ok = !file.exists() || file.delete()
            promise.resolve(ok)
        } catch (e: Exception) {
            promise.reject("E_DELETE", e.message, e)
        }
    }

    // ------------------------------------------------------------ konuşma

    @ReactMethod
    fun speak(id: String, text: String, rate: Double, promise: Promise) {
        val engine = tts
        if (!ttsReady || engine == null) {
            promise.reject("E_TTS", "Türkçe konuşma motoru hazır değil.")
            return
        }
        val clean = text.trim()
        if (clean.isEmpty()) {
            promise.resolve(true)
            return
        }

        try {
            if (speechBaseId != null) {
                engine.stop()
            }
            speechBaseId = id
            speechStarted = false
            speechDone = 0
            engine.setSpeechRate(rate.toFloat().coerceIn(0.5f, 2.0f))

            val chunks = splitText(clean, TextToSpeech.getMaxSpeechInputLength() - 200)
            speechTotal = chunks.size
            var error = false
            chunks.forEachIndexed { index, chunk ->
                val queued = engine.speak(
                    chunk,
                    if (index == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD,
                    null,
                    "$id#$index",
                )
                if (queued == TextToSpeech.ERROR) error = true
            }
            if (error) {
                emitSpeech("error", "Seslendirme başlatılamadı.")
                clearSpeech()
                promise.reject("E_TTS", "Seslendirme başlatılamadı.")
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            clearSpeech()
            promise.reject("E_TTS", e.message ?: "Seslendirme hatası.", e)
        }
    }

    private fun splitText(text: String, max: Int): List<String> {
        if (text.length <= max) return listOf(text)
        val chunks = mutableListOf<String>()
        var rest = text
        while (rest.length > max) {
            var cut = rest.lastIndexOfAny(charArrayOf('.', '!', '?', '…', '\n'), max)
            if (cut < max / 2) {
                cut = rest.lastIndexOf(' ', max)
            }
            if (cut < max / 2) cut = max
            chunks.add(rest.substring(0, cut + 1).trim())
            rest = rest.substring(cut + 1).trim()
        }
        if (rest.isNotEmpty()) chunks.add(rest)
        return chunks
    }

    @ReactMethod
    fun stopSpeaking() {
        try {
            tts?.stop()
        } catch (_: Exception) {
        }
        if (speechBaseId != null) {
            emitSpeech("done")
        }
        clearSpeech()
    }

    @ReactMethod
    fun isSpeaking(promise: Promise) {
        try {
            promise.resolve(tts?.isSpeaking == true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openAppSettings() {
        try {
            val intent = Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:${reactApplicationContext.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            reactApplicationContext.startActivity(intent)
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // RN'nin yerel olay dinleyicisi uyumluluğu için.
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // RN'nin yerel olay dinleyicisi uyumluluğu için.
    }

    override fun invalidate() {
        recording = false
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) {
        }
        tts = null
        super.invalidate()
    }
}

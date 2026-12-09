package com.amon.app

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request

/**
 * Amon'un cihaz tarafı: yeniden başlatılabilir model indirme ve ayar saklama.
 * Hiçbir dosya veya kişi bilgisi dışarı gönderilmez; indirme yalnızca
 * kullanıcının başlattığı model dosyaları içindir.
 */
class AmonModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private data class Job(val call: Call, val file: File)

    private val jobs = ConcurrentHashMap<String, Job>()
    private val cancelled = ConcurrentHashMap.newKeySet<String>()

    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    override fun getName(): String = "AmonNative"

    private fun modelsDir(): File {
        val dir = File(reactApplicationContext.filesDir, "models")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun safeFile(fileName: String): File = File(modelsDir(), File(fileName).name)

    private fun emit(name: String, payload: com.facebook.react.bridge.WritableMap) {
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(name, payload)
    }

    private fun emitProgress(id: String, file: File, bytes: Long, total: Long) {
        val map = Arguments.createMap()
        map.putString("id", id)
        map.putString("path", file.absolutePath)
        map.putDouble("bytes", bytes.toDouble())
        map.putDouble("total", total.toDouble())
        emit("AmonDownloadProgress", map)
    }

    @ReactMethod
    fun modelPath(fileName: String, promise: Promise) {
        try {
            val file = safeFile(fileName)
            val map = Arguments.createMap()
            map.putString("path", file.absolutePath)
            map.putDouble("bytes", if (file.exists()) file.length().toDouble() else 0.0)
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("E_MODEL_PATH", e.message, e)
        }
    }

    @ReactMethod
    fun downloadModel(id: String, url: String, fileName: String, promise: Promise) {
        if (jobs.containsKey(id)) {
            promise.reject("E_ALREADY", "Bu indirme zaten çalışıyor.")
            return
        }
        cancelled.remove(id)
        val file = safeFile(fileName)
        val existing = if (file.exists()) file.length() else 0L

        val builder = Request.Builder()
            .url(url)
            .header("User-Agent", "Amon/0.1 (Android)")
        if (existing > 0L) builder.header("Range", "bytes=$existing-")
        val call = client.newCall(builder.build())
        jobs[id] = Job(call, file)

        call.enqueue(object : okhttp3.Callback {
            override fun onFailure(call: Call, e: IOException) {
                if (jobs[id]?.call === call) jobs.remove(id)
                if (cancelled.remove(id)) {
                    promise.reject("E_CANCELLED", "İndirme duraklatıldı.")
                } else {
                    promise.reject("E_DOWNLOAD", e.message ?: "Bağlantı hatası.", e)
                }
            }

            override fun onResponse(call: Call, response: okhttp3.Response) {
                response.use { res ->
                    try {
                        if (res.code == 416) {
                            jobs.remove(id)
                            emitProgress(id, file, file.length(), file.length())
                            promise.resolve(file.absolutePath)
                            return
                        }
                        if (!res.isSuccessful) {
                            jobs.remove(id)
                            promise.reject(
                                "E_HTTP",
                                "Sunucu ${res.code} döndürdü. Daha sonra yeniden deneyin."
                            )
                            return
                        }
                        val body = res.body ?: run {
                            jobs.remove(id)
                            promise.reject("E_BODY", "Boş yanıt.")
                            return
                        }
                        val resume = res.code == 206 && existing > 0L
                        if (!resume && file.exists()) file.delete()
                        val start = if (resume) existing else 0L
                        val contentLength = body.contentLength()
                        val total = if (resume) existing + contentLength else contentLength

                        val out = FileOutputStream(file, resume)
                        val buffer = ByteArray(64 * 1024)
                        var written = start
                        var lastEmit = 0L

                        body.byteStream().use { input ->
                            out.use { stream ->
                                while (true) {
                                    if (cancelled.contains(id)) {
                                        throw IOException("cancelled")
                                    }
                                    val read = input.read(buffer)
                                    if (read == -1) break
                                    stream.write(buffer, 0, read)
                                    written += read
                                    val now = System.currentTimeMillis()
                                    if (now - lastEmit > 200L) {
                                        lastEmit = now
                                        emitProgress(id, file, written, total)
                                    }
                                }
                                stream.flush()
                            }
                        }

                        jobs.remove(id)
                        emitProgress(id, file, written, if (total > 0) total else written)
                        promise.resolve(file.absolutePath)
                    } catch (e: Exception) {
                        jobs.remove(id)
                        if (cancelled.remove(id)) {
                            promise.reject("E_CANCELLED", "İndirme duraklatıldı.")
                        } else {
                            promise.reject("E_DOWNLOAD", e.message ?: "İndirme hatası.", e)
                        }
                    }
                }
            }
        })
    }

    @ReactMethod
    fun cancelDownload(id: String) {
        cancelled.add(id)
        jobs.remove(id)?.call?.cancel()
    }

    @ReactMethod
    fun deleteModel(fileName: String, promise: Promise) {
        try {
            val file = safeFile(fileName)
            val deleted = !file.exists() || file.delete()
            promise.resolve(deleted)
        } catch (e: Exception) {
            promise.reject("E_DELETE", e.message, e)
        }
    }

    @ReactMethod
    fun setPref(key: String, value: String, promise: Promise) {
        try {
            reactApplicationContext
                .getSharedPreferences("amon", Context.MODE_PRIVATE)
                .edit()
                .putString(key, value)
                .apply()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("E_PREF", e.message, e)
        }
    }

    @ReactMethod
    fun getPref(key: String, promise: Promise) {
        try {
            val prefs = reactApplicationContext.getSharedPreferences("amon", Context.MODE_PRIVATE)
            promise.resolve(prefs.getString(key, null))
        } catch (e: Exception) {
            promise.reject("E_PREF", e.message, e)
        }
    }

    @ReactMethod
    fun deviceInfo(promise: Promise) {
        try {
            val activityManager =
                reactApplicationContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val memoryInfo = ActivityManager.MemoryInfo()
            activityManager.getMemoryInfo(memoryInfo)
            val map = Arguments.createMap()
            map.putString("model", Build.MODEL)
            map.putString("manufacturer", Build.MANUFACTURER)
            map.putInt("sdk", Build.VERSION.SDK_INT)
            map.putDouble("totalMemoryBytes", memoryInfo.totalMem.toDouble())
            map.putDouble("availableMemoryBytes", memoryInfo.availMem.toDouble())
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("E_DEVICE", e.message, e)
        }
    }
}

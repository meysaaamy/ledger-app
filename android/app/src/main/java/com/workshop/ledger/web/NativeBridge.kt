package com.workshop.ledger.web

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.annotation.Keep
import com.workshop.ledger.data.LedgerRepository
import com.workshop.ledger.data.SettingsRepository
import org.json.JSONArray
import org.json.JSONObject

/** Operations the bridge delegates to the hosting activity (always executed on the UI thread). */
interface NativeHost {
    val hostContext: Context
    fun requestSaveFile(fileName: String, mimeType: String, bytes: ByteArray)
    fun requestShareFile(fileName: String, mimeType: String, bytes: ByteArray)
    fun requestPickJson(fullDatabase: Boolean)
    fun setNativeTheme(dark: Boolean)
    fun showMessage(message: String)
}

/**
 * JavaScript bridge exposed to the WebView as `window.NativeBridge`.
 * Methods are invoked on the WebView's JavaBridge thread, so blocking calls are safe here.
 */
@Keep
class NativeBridge(
    private val host: NativeHost,
    private val repository: LedgerRepository,
    private val settings: SettingsRepository
) {

    // ------------------------------------------------------------------ state
    /** Returns the full multi-project state, "" when empty, or {"error":"..."} on failure. */
    @JavascriptInterface
    fun getState(): String = try {
        repository.readStoreBlocking().orEmpty()
    } catch (e: Exception) {
        JSONObject().put("error", e.message ?: e.javaClass.simpleName).toString()
    }

    /** Atomically persists the state. Returns {"ok":true} or {"ok":false,"error":"..."}. */
    @JavascriptInterface
    fun saveState(payload: String?): String {
        if (payload.isNullOrEmpty()) return result(false, "داده‌ای برای ذخیره ارسال نشد")
        if (payload.length > MAX_STATE_CHARS) return result(false, "حجم داده از ۸۰ مگابایت بیشتر است")
        return try {
            val validation = repository.replaceStoreBlocking(payload)
            if (validation.ok) result(true, null) else result(false, validation.errors.joinToString("؛ "))
        } catch (e: Exception) {
            result(false, e.message ?: e.javaClass.simpleName)
        }
    }

    // ------------------------------------------------------------------ haptics
    @JavascriptInterface
    fun vibrate(durationMs: Int) {
        val millis = durationMs.coerceIn(1, 500).toLong()
        val context = host.hostContext
        val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
        if (vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(VibrationEffect.createOneShot(millis, VibrationEffect.DEFAULT_AMPLITUDE))
        }
    }

    // ------------------------------------------------------------------ files
    /** Opens the system "create document" picker (SAF) and writes the decoded bytes. */
    @JavascriptInterface
    fun saveFile(fileName: String?, mimeType: String?, base64: String?) {
        val file = prepareFile(fileName, mimeType, base64) ?: return
        host.requestSaveFile(file.name, file.mime, file.bytes)
    }

    /** Writes into cacheDir/exports and opens the Android share sheet through FileProvider. */
    @JavascriptInterface
    fun shareFile(fileName: String?, mimeType: String?, base64: String?) {
        val file = prepareFile(fileName, mimeType, base64) ?: return
        host.requestShareFile(file.name, file.mime, file.bytes)
    }

    @JavascriptInterface
    fun pickJsonBackup(fullDatabase: Boolean) {
        host.requestPickJson(fullDatabase)
    }

    // ------------------------------------------------------------------ automatic backups
    @JavascriptInterface
    fun getAutoBackup(): String = try {
        settings.getAutoBackupEnvelopeBlocking().orEmpty()
    } catch (e: Exception) {
        ""
    }

    /** Stores the backup envelope, keeping only the newest three snapshots. */
    @JavascriptInterface
    fun saveAutoBackup(payload: String?): Boolean {
        if (payload.isNullOrEmpty() || payload.length > MAX_STATE_CHARS) return false
        return try {
            val envelope = JSONObject(payload)
            val snapshots = envelope.optJSONArray("snaps")
            if (snapshots != null && snapshots.length() > MAX_SNAPSHOTS) {
                val trimmed = JSONArray()
                for (i in snapshots.length() - MAX_SNAPSHOTS until snapshots.length()) trimmed.put(snapshots.get(i))
                envelope.put("snaps", trimmed)
            }
            settings.setAutoBackupEnvelopeBlocking(envelope.toString())
            true
        } catch (e: Exception) {
            false
        }
    }

    // ------------------------------------------------------------------ theme
    @JavascriptInterface
    fun setSystemTheme(dark: Boolean) {
        host.setNativeTheme(dark)
    }

    // ------------------------------------------------------------------ helpers
    private class PreparedFile(val name: String, val mime: String, val bytes: ByteArray)

    private fun prepareFile(fileName: String?, mimeType: String?, base64: String?): PreparedFile? {
        val mime = mimeType.orEmpty().lowercase().substringBefore(';').trim()
        val extension = ALLOWED_MIME_TYPES[mime]
        if (extension == null) {
            host.showMessage("نوع فایل مجاز نیست")
            return null
        }
        if (base64.isNullOrEmpty() || base64.length > MAX_BASE64_CHARS) {
            host.showMessage("حجم فایل نامعتبر است")
            return null
        }
        val bytes = try {
            Base64.decode(base64, Base64.DEFAULT)
        } catch (e: IllegalArgumentException) {
            host.showMessage("محتوای فایل نامعتبر است")
            return null
        }
        return PreparedFile(sanitizeFileName(fileName, extension), mime, bytes)
    }

    companion object {
        const val MAX_STATE_CHARS = 80 * 1024 * 1024
        private const val MAX_BASE64_CHARS = 90 * 1024 * 1024
        private const val MAX_SNAPSHOTS = 3
        private const val MAX_FILE_NAME = 80

        /** mime type -> mandatory file extension */
        private val ALLOWED_MIME_TYPES = mapOf(
            "application/json" to "json",
            "text/csv" to "csv",
            "application/pdf" to "pdf",
            "image/png" to "png",
            "image/svg+xml" to "svg",
            "text/html" to "html"
        )

        private val UNSAFE_CHARS = Regex("[^A-Za-z0-9._-]")

        /** Strips paths and unsafe characters and guarantees the extension that matches the MIME type. */
        internal fun sanitizeFileName(raw: String?, extension: String): String {
            var name = raw.orEmpty().substringAfterLast('/').substringAfterLast('\\')
            name = UNSAFE_CHARS.replace(name, "_").trimStart('.', '_')
            val base = name.substringBeforeLast('.', name)
            val cleanBase = base.take(MAX_FILE_NAME - extension.length - 1).ifBlank { "export" }
            return "$cleanBase.$extension"
        }

        private fun result(ok: Boolean, error: String?): String =
            JSONObject().put("ok", ok).apply { if (error != null) put("error", error) }.toString()
    }
}

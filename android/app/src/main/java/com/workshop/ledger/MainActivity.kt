package com.workshop.ledger

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.updatePadding
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import com.workshop.ledger.data.LedgerDatabase
import com.workshop.ledger.data.LedgerRepository
import com.workshop.ledger.data.SettingsRepository
import com.workshop.ledger.data.StateValidator
import com.workshop.ledger.databinding.ActivityMainBinding
import com.workshop.ledger.web.LedgerWebViewClient
import com.workshop.ledger.web.NativeBridge
import com.workshop.ledger.web.NativeHost
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.roundToInt

/**
 * Single-activity host of the "Stayar" (Workshop Ledger) WebView UI.
 * Implements [NativeHost] so the JavaScript bridge can reach system services (SAF, share sheet,
 * system-bar theming) without holding a reference to the Activity itself.
 */
class MainActivity : ComponentActivity(), NativeHost {

    private lateinit var binding: ActivityMainBinding
    private lateinit var settingsRepository: SettingsRepository
    private lateinit var ledgerRepository: LedgerRepository

    @Volatile
    private var pageReady = false
    private var insetTopCss = 0f
    private var insetBottomCss = 0f
    private var pendingSave: PendingFile? = null
    private var pendingPickFull = false

    private class PendingFile(val name: String, val mime: String, val bytes: ByteArray)

    private class BackupTooLargeException : Exception()

    override val hostContext: Context
        get() = applicationContext

    // ------------------------------------------------------------------ SAF launchers
    private val createDocumentLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val pending = pendingSave
            pendingSave = null
            val uri = result.data?.data
            if (result.resultCode == RESULT_OK && uri != null && pending != null) {
                writeDocument(uri, pending)
            }
        }

    private val openDocumentLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uri = result.data?.data
            if (result.resultCode == RESULT_OK && uri != null) {
                readBackupDocument(uri, pendingPickFull)
            }
        }

    // ------------------------------------------------------------------ lifecycle
    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)
        splashScreen.setKeepOnScreenCondition { !pageReady }

        WindowCompat.setDecorFitsSystemWindows(window, true)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        settingsRepository = SettingsRepository(applicationContext)
        ledgerRepository = LedgerRepository(LedgerDatabase.getInstance(applicationContext), settingsRepository)

        val systemDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        applyThemeChrome(systemDark)
        installInsetsListener()
        configureWebView()
        installBackHandler()

        // Safety net: the splash screen must never stay forever if the page fails to load.
        binding.root.postDelayed({ pageReady = true }, SPLASH_TIMEOUT_MS)
    }

    override fun onStart() {
        super.onStart()
        binding.webView.onResume()
    }

    /** Guarantees pending (debounced) edits are written before the app goes to the background. */
    override fun onPause() {
        binding.webView.evaluateJavascript("window.saveFlush&&window.saveFlush();", null)
        super.onPause()
    }

    override fun onStop() {
        binding.webView.onPause()
        super.onStop()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        binding.webView.settings.textZoom = computeTextZoom()
    }

    override fun onDestroy() {
        binding.webView.apply {
            stopLoading()
            removeJavascriptInterface(BRIDGE_NAME)
            webViewClient = WebViewClient()
            (parent as? ViewGroup)?.removeView(this)
            removeAllViews()
            destroy()
        }
        super.onDestroy()
    }

    // ------------------------------------------------------------------ WebView
    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    private fun configureWebView() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        val webView = binding.webView
        webView.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            allowFileAccessFromFileURLs = false
            allowUniversalAccessFromFileURLs = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            textZoom = computeTextZoom()
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
        }
        webView.overScrollMode = WebView.OVER_SCROLL_NEVER

        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(LedgerWebViewClient.ASSET_HOST)
            .addPathHandler(LedgerWebViewClient.ASSET_PATH, WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = LedgerWebViewClient(
            assetLoader = assetLoader,
            onPageLoaded = {
                pageReady = true
                pushInsetsToWeb()
            },
            onRenderProcessGone = { recreate() }
        )
        webView.addJavascriptInterface(
            NativeBridge(this, ledgerRepository, settingsRepository),
            BRIDGE_NAME
        )
        webView.loadUrl(LedgerWebViewClient.START_URL)
    }

    /** Follows the user's system font scale (100%..200%) so text stays accessible. */
    private fun computeTextZoom(): Int =
        (resources.configuration.fontScale * 100f).roundToInt().coerceIn(100, 200)

    // ------------------------------------------------------------------ window insets
    private fun installInsetsListener() {
        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { _, insets ->
            val density = resources.displayMetrics.density
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val keyboardOpen = ime.bottom > 0 && ime.bottom > bars.bottom

            insetTopCss = bars.top / density
            insetBottomCss = if (keyboardOpen) 0f else bars.bottom / density

            // Android 15+ enforces edge-to-edge and ignores adjustResize: resize the WebView ourselves.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                binding.webView.updatePadding(bottom = if (keyboardOpen) ime.bottom else 0)
            }
            pushInsetsToWeb()
            insets
        }
        ViewCompat.requestApplyInsets(binding.root)
    }

    /** Exposes the exact system-bar sizes to the front-end as CSS custom properties. */
    private fun pushInsetsToWeb() {
        val script = "(function(){var s=document.documentElement.style;" +
            "s.setProperty('--native-inset-top','${insetTopCss}px');" +
            "s.setProperty('--native-inset-bottom','${insetBottomCss}px');})();"
        binding.webView.evaluateJavascript(script, null)
    }

    // ------------------------------------------------------------------ back navigation
    private fun installBackHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // The page closes sheets/modals first, then goes back in its history; 'exit' means root.
                binding.webView.evaluateJavascript(BACK_SCRIPT) { result ->
                    if (result == null || result.contains("exit")) finish()
                }
            }
        })
    }

    // ------------------------------------------------------------------ NativeHost
    override fun setNativeTheme(dark: Boolean) {
        runOnUiThread { applyThemeChrome(dark) }
    }

    /**
     * Colours the system bars and switches the icon appearance. WindowInsetsControllerCompat maps
     * to SYSTEM_UI_FLAG_LIGHT_STATUS_BAR / LIGHT_NAVIGATION_BAR on older releases.
     */
    @Suppress("DEPRECATION")
    private fun applyThemeChrome(dark: Boolean) {
        val background = if (dark) COLOR_BG_DARK else COLOR_BG_LIGHT
        binding.root.setBackgroundColor(background)
        binding.webView.setBackgroundColor(background)
        window.statusBarColor = background
        window.navigationBarColor = background
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
    }

    override fun showMessage(message: String) {
        runOnUiThread { Toast.makeText(this, message, Toast.LENGTH_SHORT).show() }
    }

    override fun requestSaveFile(fileName: String, mimeType: String, bytes: ByteArray) {
        runOnUiThread {
            pendingSave = PendingFile(fileName, mimeType, bytes)
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = mimeType
                putExtra(Intent.EXTRA_TITLE, fileName)
            }
            try {
                createDocumentLauncher.launch(intent)
            } catch (e: ActivityNotFoundException) {
                pendingSave = null
                showMessage(getString(R.string.msg_file_failed))
            }
        }
    }

    override fun requestPickJson(fullDatabase: Boolean) {
        runOnUiThread {
            pendingPickFull = fullDatabase
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "*/*"
                putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf("application/json", "text/plain", "application/octet-stream")
                )
            }
            try {
                openDocumentLauncher.launch(intent)
            } catch (e: ActivityNotFoundException) {
                showMessage(getString(R.string.msg_backup_read_failed))
            }
        }
    }

    /** Copies the bytes to cacheDir/exports and opens the standard ACTION_SEND share sheet. */
    override fun requestShareFile(fileName: String, mimeType: String, bytes: ByteArray) {
        runOnUiThread {
            lifecycleScope.launch {
                val uri = withContext(Dispatchers.IO) {
                    runCatching { writeShareFile(fileName, bytes) }.getOrNull()
                }
                if (uri == null) {
                    showMessage(getString(R.string.msg_share_failed))
                    return@launch
                }
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = mimeType
                    putExtra(Intent.EXTRA_STREAM, uri)
                    clipData = ClipData.newRawUri(fileName, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                try {
                    startActivity(Intent.createChooser(send, getString(R.string.share_title)))
                } catch (e: ActivityNotFoundException) {
                    showMessage(getString(R.string.msg_share_failed))
                }
            }
        }
    }

    // ------------------------------------------------------------------ file helpers
    private fun writeShareFile(fileName: String, bytes: ByteArray): Uri {
        val directory = File(cacheDir, "exports").apply { mkdirs() }
        directory.listFiles()?.forEach { it.delete() }
        val target = File(directory, fileName)
        target.writeBytes(bytes)
        return FileProvider.getUriForFile(this, "$packageName.fileprovider", target)
    }

    private fun writeDocument(uri: Uri, file: PendingFile) {
        lifecycleScope.launch {
            val saved = withContext(Dispatchers.IO) {
                runCatching {
                    contentResolver.openOutputStream(uri, "wt")?.use { it.write(file.bytes) } != null
                }.getOrDefault(false)
            }
            showMessage(getString(if (saved) R.string.msg_file_saved else R.string.msg_file_failed))
            binding.webView.evaluateJavascript(
                "window.onNativeFileSaved&&window.onNativeFileSaved($saved,${JSONObject.quote(file.name)});",
                null
            )
        }
    }

    /** Reads a JSON backup (max 64 MB) and hands it to `window.onNativeBackup(text, fullDatabase)`. */
    private fun readBackupDocument(uri: Uri, fullDatabase: Boolean) {
        lifecycleScope.launch {
            val outcome = withContext(Dispatchers.IO) { runCatching { readBounded(uri) } }
            outcome.onSuccess { text ->
                val quoted = JSONObject.quote(text)
                    .replace("\u2028", "\\u2028")
                    .replace("\u2029", "\\u2029")
                binding.webView.evaluateJavascript(
                    "window.onNativeBackup&&window.onNativeBackup($quoted,$fullDatabase);",
                    null
                )
            }.onFailure { error ->
                showMessage(
                    getString(
                        if (error is BackupTooLargeException) R.string.msg_backup_too_large
                        else R.string.msg_backup_read_failed
                    )
                )
            }
        }
    }

    private fun readBounded(uri: Uri): String {
        val limit = StateValidator.MAX_IMPORT_BYTES.toInt()
        val input = contentResolver.openInputStream(uri) ?: throw IllegalStateException("cannot open $uri")
        return input.use { stream ->
            val output = ByteArrayOutputStream()
            val buffer = ByteArray(64 * 1024)
            var total = 0
            while (true) {
                val read = stream.read(buffer)
                if (read < 0) break
                total += read
                if (total > limit) throw BackupTooLargeException()
                output.write(buffer, 0, read)
            }
            String(output.toByteArray(), Charsets.UTF_8).removePrefix("\uFEFF")
        }
    }

    private companion object {
        const val BRIDGE_NAME = "NativeBridge"
        const val SPLASH_TIMEOUT_MS = 2500L
        const val COLOR_BG_LIGHT = 0xFFEFE6D3.toInt()
        const val COLOR_BG_DARK = 0xFF0A0A0F.toInt()
        const val BACK_SCRIPT =
            "(function(){try{return typeof window.nativeBack==='function'?window.nativeBack():'exit';}" +
                "catch(e){return 'exit';}})();"
    }
}

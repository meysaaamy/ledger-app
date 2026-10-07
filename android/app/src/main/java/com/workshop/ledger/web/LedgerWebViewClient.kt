package com.workshop.ledger.web

import android.graphics.Bitmap
import android.net.Uri
import android.net.http.SslError
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

/**
 * Serves the bundled front-end through [WebViewAssetLoader] and blocks every other request,
 * navigation and TLS exception. The app never talks to the network.
 */
class LedgerWebViewClient(
    private val assetLoader: WebViewAssetLoader,
    private val onPageLoaded: () -> Unit = {},
    private val onRenderProcessGone: () -> Unit = {}
) : WebViewClient() {

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
        val uri = request.url
        if (!isAllowed(uri)) return blockedResponse()
        return assetLoader.shouldInterceptRequest(uri) ?: blockedResponse()
    }

    /** Returning true cancels the navigation; only local https://appassets.../assets/ URLs may load. */
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
        !isAllowed(request.url)

    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
        if (url != null && !isAllowed(Uri.parse(url)) && url != "about:blank") {
            view.stopLoading()
        }
    }

    override fun onPageFinished(view: WebView, url: String?) {
        onPageLoaded()
    }

    /** Certificate problems are never bypassed. */
    override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
        handler.cancel()
    }

    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        onRenderProcessGone()
        return true
    }

    companion object {
        const val ASSET_HOST = "appassets.androidplatform.net"
        const val ASSET_PATH = "/assets/"
        const val START_URL = "https://$ASSET_HOST${ASSET_PATH}index.html"

        /** Only https, the virtual asset domain and the /assets/ path are permitted. */
        fun isAllowed(uri: Uri): Boolean =
            uri.scheme == "https" &&
                uri.host == ASSET_HOST &&
                (uri.path ?: "").startsWith(ASSET_PATH)

        private fun blockedResponse(): WebResourceResponse =
            WebResourceResponse(
                "text/plain",
                "UTF-8",
                403,
                "Blocked",
                emptyMap(),
                ByteArrayInputStream(ByteArray(0))
            )
    }
}

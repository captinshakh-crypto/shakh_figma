package com.shakh.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermission: PermissionRequest? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var pendingGeoOrigin: String? = null

    private val filePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val data = result.data
        val uris = if (result.resultCode == RESULT_OK && data != null) {
            data.clipData?.let { clip -> Array(clip.itemCount) { index -> clip.getItemAt(index).uri } }
                ?: data.data?.let { arrayOf(it) }
        } else null
        fileChooserCallback?.onReceiveValue(uris)
        fileChooserCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        setContentView(webView)
        configureWebView()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
        if (savedInstanceState != null) webView.restoreState(savedInstanceState)
        else webView.loadUrl(HOME_URL)
        requestNotificationPermission()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            setGeolocationEnabled(true)
            mediaPlaybackRequiresUserGesture = true
            allowFileAccess = false
            allowContentAccess = true
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(false)
            userAgentString = userAgentString + " ShakhNativeApp/1.0"
        }
        webView.addJavascriptInterface(ShakhBridge(), "ShakhNative")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                val host = uri.host?.lowercase()
                if (uri.scheme == "https" && (host == "daim-post.online" || host == "www.daim-post.online")) return false
                if (uri.scheme == "http" && (host == "daim-post.online" || host == "www.daim-post.online")) {
                    view.loadUrl("https://daim-post.online" + uri.path.orEmpty() + (uri.query?.let { "?" + it } ?: ""))
                    return true
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: ActivityNotFoundException) { true }
            }
            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                view.evaluateJavascript(
                    "(function(){if(!navigator.share&&window.ShakhNative){navigator.share=function(data){window.ShakhNative.share(String(data.title||'Shakh'),String(data.text||''),String(data.url||location.href));return Promise.resolve();};}})();",
                    null
                )
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = callback
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = params.acceptTypes.firstOrNull { it.isNotBlank() } ?: "*/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                }
                filePicker.launch(Intent.createChooser(intent, "Choose file"))
                return true
            }
            override fun onPermissionRequest(request: PermissionRequest) {
                val host = Uri.parse(request.origin.toString()).host
                if (host != "daim-post.online" && host != "www.daim-post.online") {
                    request.deny()
                    return
                }
                val needsCamera = request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                if (needsCamera && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    pendingWebPermission = request
                    requestPermissions(arrayOf(Manifest.permission.CAMERA), REQUEST_CAMERA)
                } else request.grant(request.resources)
            }
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                val host = Uri.parse(origin).host
                if (host != "daim-post.online" && host != "www.daim-post.online") {
                    callback.invoke(origin, false, false)
                    return
                }
                val fine = ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                val coarse = ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                if (fine || coarse) callback.invoke(origin, true, false)
                else {
                    pendingGeoCallback = callback
                    pendingGeoOrigin = origin
                    requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQUEST_LOCATION)
                }
            }
        }
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIFICATIONS)
        }
    }

    private fun isAllowedShareImage(uri: Uri): Boolean {
        if (uri.scheme != "https") return false
        val host = uri.host?.lowercase() ?: return false
        if (host == "daim-post.online" || host == "www.daim-post.online") return true
        return host.endsWith(".supabase.co") &&
            (uri.encodedPath ?: "").contains("/storage/v1/object/public/product-images/")
    }

    @Throws(IOException::class)
    private fun openShareImageConnection(url: URL, redirectsLeft: Int = 3): HttpURLConnection {
        val uri = Uri.parse(url.toString())
        if (!isAllowedShareImage(uri)) throw IOException("Image host is not approved for sharing")

        val connection = (url.openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = false
            connectTimeout = 15_000
            readTimeout = 20_000
            requestMethod = "GET"
            setRequestProperty("User-Agent", "ShakhAndroidShare/1.0")
        }
        val status = connection.responseCode
        if (status in 300..399) {
            val redirect = connection.getHeaderField("Location")
            connection.disconnect()
            if (redirectsLeft <= 0 || redirect.isNullOrBlank()) {
                throw IOException("Too many image redirects")
            }
            return openShareImageConnection(URL(url, redirect), redirectsLeft - 1)
        }
        if (status !in 200..299) {
            connection.disconnect()
            throw IOException("Image download failed with HTTP $status")
        }
        return connection
    }

    private fun shareTextWithAndroid(title: String, text: String, url: String) {
        runOnUiThread {
            val content = listOf(text, url).filter { it.isNotBlank() }.joinToString("\n")
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, title)
                putExtra(Intent.EXTRA_TEXT, content)
            }
            startActivity(Intent.createChooser(intent, "Share Shakh"))
        }
    }

    private fun shareImageWithAndroid(title: String, text: String, imageUrl: String) {
        var cachedImage: File? = null
        try {
            val connection = openShareImageConnection(URL(imageUrl))
            val mimeType = (connection.contentType ?: "").substringBefore(";").trim().lowercase()
            if (!mimeType.startsWith("image/")) {
                connection.disconnect()
                throw IOException("The shared resource is not an image")
            }
            val extension = when (mimeType) {
                "image/png" -> ".png"
                "image/webp" -> ".webp"
                "image/gif" -> ".gif"
                else -> ".jpg"
            }
            val shareDirectory = File(cacheDir, "share").apply { mkdirs() }
            val imageFile = File.createTempFile("shakh-share-", extension, shareDirectory)
            cachedImage = imageFile
            val maxBytes = 15L * 1024L * 1024L
            try {
                connection.inputStream.use { source ->
                    imageFile.outputStream().use { destination ->
                        val buffer = ByteArray(8 * 1024)
                        var totalBytes = 0L
                        while (true) {
                            val count = source.read(buffer)
                            if (count < 0) break
                            totalBytes += count
                            if (totalBytes > maxBytes) throw IOException("Shared image is too large")
                            destination.write(buffer, 0, count)
                        }
                    }
                }
            } finally {
                connection.disconnect()
            }

            val contentUri = FileProvider.getUriForFile(
                this,
                "$packageName.fileprovider",
                imageFile
            )
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "image/*"
                putExtra(Intent.EXTRA_STREAM, contentUri)
                putExtra(Intent.EXTRA_SUBJECT, title)
                if (text.isNotBlank()) putExtra(Intent.EXTRA_TEXT, text)
                clipData = ClipData.newUri(contentResolver, title, contentUri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            runOnUiThread {
                startActivity(Intent.createChooser(shareIntent, "Share Shakh image"))
            }
        } catch (_: Exception) {
            cachedImage?.delete()
            shareTextWithAndroid(title, text, imageUrl)
        }
    }

    @Deprecated("Deprecated in Android, retained for permission callback compatibility")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val granted = grantResults.any { it == PackageManager.PERMISSION_GRANTED }
        when (requestCode) {
            REQUEST_CAMERA -> {
                pendingWebPermission?.let { if (granted) it.grant(it.resources) else it.deny() }
                pendingWebPermission = null
            }
            REQUEST_LOCATION -> {
                pendingGeoCallback?.invoke(pendingGeoOrigin.orEmpty(), granted, false)
                pendingGeoCallback = null
                pendingGeoOrigin = null
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        webView.removeJavascriptInterface("ShakhNative")
        webView.destroy()
        super.onDestroy()
    }

    inner class ShakhBridge {
        @JavascriptInterface
        fun share(title: String, text: String, url: String) {
            shareTextWithAndroid(title, text, url)
        }

        @JavascriptInterface
        fun shareImage(title: String, text: String, imageUrl: String) {
            Thread {
                shareImageWithAndroid(title, text, imageUrl)
            }.start()
        }
    }

    companion object {
        private const val HOME_URL = "https://daim-post.online/"
        private const val REQUEST_CAMERA = 201
        private const val REQUEST_LOCATION = 202
        private const val REQUEST_NOTIFICATIONS = 203
    }
}

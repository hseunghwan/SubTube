package com.cycle1223.subtube

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.util.Log
import org.json.JSONObject
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebChromeClient
import android.webkit.ConsoleMessage
import android.webkit.WebView
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat

/**
 * 백그라운드 재생 정지의 원인을 가르는 독립 실험(개발 서버 없이 동작한다).
 *
 * 앱의 assets 를 https://appassets.androidplatform.net 으로 서빙하는 별도 WebView 를 띄운다.
 * 페이지(bgt.html)는 1초마다 media 요소의 상태와 document 의 생명주기 표시를 SubtubeBgt
 * 브리지로 알리고, 앱은 같은 로그로 찍는다. 실험 중에 액티비티는 [WebView.onPause] 를 부르지
 * 않으며(실험 표시가 켜진 동안), 화면 OFF 시 앱의 AudioFocus 요청 여부도 선택할 수 있다.
 *
 * 이 실험은 main 의 재생 흐름과 섞이지 않는다: MainActivity 는 [Bgt.maybeOpen] 으로 진입하고,
 * 나머지는 기존 동작 그대로다.
 */
object Bgt {

    /** 실행 중 실험 표시: true 면 실험 WebView 의 Activity 가 webView.onPause() 를 부르지 않는다. */
    @Volatile
    var noPause = true

    /** true 면 PlaybackService 가 AudioFocus 를 요청하지/놓지 않는다(LOSS 무시 실험과 구분).
     * adb shell setprop debug.subtube.bgt nofocus 로 실행 전에 켠다(정적 프로퍼티라 시스템이 유지한다). */
    @Volatile
    var noFocus = logcatNoFocus()

    private fun logcatNoFocus(): Boolean {
        val v = runCatching {
            val c = Class.forName("android.os.SystemProperties")
            c.getMethod("get", String::class.java).invoke(null, "debug.subtube.bgt") as? String
        }.getOrNull()
        return v == "nofocus"
    }

    fun log(msg: String) = Log.d("SubtubeBgt", msg)
}

class BgtActivity : android.app.Activity() {

    private lateinit var webView: WebView
    private val loader by lazy {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
    }

    private val screenOff = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            Bgt.log("app: screen-off")
        }
    }
    private val screenOn = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            Bgt.log("app: screen-on")
        }
    }

    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            addJavascriptInterface(Bridge(), "SubtubeBgt")
            webViewClient = object : WebViewClientCompat() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    loader.shouldInterceptRequest(request.url)
            }
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                    Bgt.log("console: " + m.message())
                    return true
                }
            }
        }
        setContentView(webView)
        val url = intent?.data?.toString() ?: "https://appassets.androidplatform.net/assets/bgt/index.html"
        webView.loadUrl(url)
        val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
        filter.addAction(Intent.ACTION_SCREEN_ON)
        ContextCompat.registerReceiver(this, screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED)
        ContextCompat.registerReceiver(this, screenOn, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    /** 페이지에 실험 표시를 알린다( noPause/noFocus 는 페이지가 로그에 적는다). */
    inner class Bridge {
        @android.webkit.JavascriptInterface
        fun post(msg: String) = Bgt.log("page: $msg")

        @android.webkit.JavascriptInterface
        fun flags(): String = "noPause=${Bgt.noPause} noFocus=${Bgt.noFocus}"

        /** 서비스를 붙이고 재생 중으로 알린다(메인 앱의 백그라운드 조건과 같게 한다). */
        @android.webkit.JavascriptInterface
        fun connect() {
            Bgt.log("app: connect requested")
            bindService(Intent(this@BgtActivity, PlaybackService::class.java), connection, Context.BIND_AUTO_CREATE)
            PlaybackService.start(this@BgtActivity, true)
        }

        /** 페이지에 요소를 추가시키고 재생한다(#all-audio 식 조건을 adb 로 고른다). */
        @android.webkit.JavascriptInterface
        fun add(kind: String, src: String) = runOnUiThread {
            webView.evaluateJavascript("bgtAdd(${JSONObject.quote(kind)}, ${JSONObject.quote(src)}, ${JSONObject.quote(kind)})", null)
        }

        @android.webkit.JavascriptInterface
        fun play() = runOnUiThread { webView.evaluateJavascript("bgtPlay()", null) }
    }

    private val connection = object : android.content.ServiceConnection {
        override fun onServiceConnected(name: android.content.ComponentName, binder: android.os.IBinder) {
            (binder as PlaybackService.LocalBinder).service.onBackground = { Bgt.log("app: onBackground (hand-off re-play)") }
            Bgt.log("app: service connected")
        }

        override fun onServiceDisconnected(name: android.content.ComponentName) = Unit
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        Bgt.log("activity: resume")
    }

    override fun onPause() {
        // 실험 표시(noPause)가 켜져 있으면 렌더러를 세우지 않는다. 화면 OFF 후의 JS 동작을 본다.
        if (!Bgt.noPause) webView.onPause()
        super.onPause()
        Bgt.log("activity: pause (webView.onPause=${!Bgt.noPause})")
    }

    override fun onStop() {
        super.onStop()
        // 조건 B: 백그라운드 신호(onPause/pauseTimers/trim)를 아무것도 주지 않는다.
        Bgt.log("activity: stop (no signals)")
    }

    override fun onStart() {
        super.onStart()
        Bgt.log("activity: start")
    }

    override fun onDestroy() {
        unregisterReceiver(screenOff)
        unregisterReceiver(screenOn)
        webView.destroy()
        super.onDestroy()
    }
}

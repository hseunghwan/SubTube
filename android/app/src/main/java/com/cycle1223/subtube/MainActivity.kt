package com.cycle1223.subtube

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.ComponentName
import android.content.ServiceConnection
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.util.Base64
import android.util.Rational
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.Manifest
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.updatePadding
import androidx.lifecycle.Lifecycle
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * subtube 웹을 WebView 로 감싸고, 영상 재생 중에 홈으로 나가면 PIP 로 이어 재생한다.
 *
 * - 재생 상태는 페이지가 알려 준다(웹 src/lib/androidApp.ts). 이 사이트 출처에만 SubtubeAndroid 브리지를 넣는다.
 * - Google 은 WebView 안 OAuth 를 막으므로 로그인은 Custom Tab 으로 하고, 일회용 코드로 WebView 세션을 받는다
 *   (웹 src/lib/appLogin.ts).
 */
class MainActivity : ComponentActivity() {

    private lateinit var root: FrameLayout
    private lateinit var webView: WebView
    private var customView: View? = null
    // 로그인 Custom Tab 을 열었고(loginInFlight) 앱이 가려진 적이 있으면(loginLeftApp), 돌아왔을 때 결과가 없으면 취소로 본다.
    private var loginInFlight = false
    private var loginLeftApp = false
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    /** 전체 화면에 들어가기 전 화면 방향(Configuration.ORIENTATION_*). 나올 때 이 방향으로 돌려 놓는다. */
    private var orientationBeforeFullscreen = Configuration.ORIENTATION_UNDEFINED

    /** 지금 앱에서 재생/일시정지할 수 있는 영상이 떠 있는지(시청 화면 또는 미니 플레이어). */
    private var playerActive = false
    /** 실제로 재생 중인지. PIP 진입 기준과 백그라운드 정지 기준으로 쓴다. */
    private var playing = false
    /** 지금 PIP 창인지. 백그라운드에 정지 기준(PIP 창이 닫혔는지)으로만 쓴다. */
    private var isPip = false
    /** 화면이 꺼졌을 때 백그라운드 재생으로 넘기는 리시버. onCreate 에서 등록하고 onDestroy 에서 해제한다. */
    private var screenOffReceiver: BroadcastReceiver? = null
    /**
     * 백그라운드에서 듣는 오디오를 가진 서비스(연결되면 잡는다). 백그라운드에서는 소리의 주인이
     * 화면(WebView)에서 서비스(네이티브)로 옮겨 간다.
     */
    private var service: PlaybackService? = null
    private var boundService = false
    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, binder: IBinder) {
            val service = (binder as PlaybackService.LocalBinder).service
            this@MainActivity.service = service
            // 백그라운드에서 WebView 의 오디오가 멈추면 웹을 다시 재생시켜 소리를 이어 간다.
            service.onBackground = ::resumeWebPlayback
        }

        override fun onServiceDisconnected(name: ComponentName) {
            service = null
        }
    }

    private val shares = ShareInbox()

    private val baseUri: Uri = Uri.parse(BuildConfig.BASE_URL)
    private val prefs by lazy { getSharedPreferences("login", MODE_PRIVATE) }

    private val pipReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.getStringExtra(EXTRA_CMD)) {
                CMD_PLAY -> sendCommand(CMD_PLAY)
                CMD_PAUSE -> sendCommand(CMD_PAUSE)
            }
        }
    }

    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        // 거절되면 알림 없이 이어 간다(백그라운드 정지만 피하면 된다). 다시 물지 않는다.
        if (!granted) prefs.edit().putBoolean(KEY_NOTIFICATIONS_DECLINED, true).apply()
        syncPlaybackService()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        // debug 빌드는 chrome://inspect 로 페이지를 볼 수 있게 한다.
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)

        webView = WebView(this).apply {
            setBackgroundColor(0xFF0F0F0F.toInt())
            // 끝에서 더 당길 때 Android 12+ 스트레치(이전 버전은 글로우)를 그리지 않는다. 당겨서 새로고침은 웹이 맡는다.
            overScrollMode = View.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.setSupportMultipleWindows(false)
            settings.userAgentString = "${settings.userAgentString} SubtubeAndroid/${BuildConfig.VERSION_NAME}"
            webViewClient = Client()
            webChromeClient = Chrome()
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            // YouTube iframe 이 자기 쿠키(로그인·Premium)를 쓰게 한다.
            setAcceptThirdPartyCookies(webView, true)
        }
        installBridge()

        root = FrameLayout(this).apply {
            setBackgroundColor(0xFF0F0F0F.toInt())
            addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        }
        setContentView(root)
        // 시스템 바 영역은 비워 둔다(전체 화면 영상과 PIP 에서는 0).
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            if (customView == null) v.updatePadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            else v.updatePadding(0, 0, 0, 0)
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    customView != null -> webView.webChromeClient?.onHideCustomView()
                    // 웹 기록을 따른다: 시청 화면에서 뒤로 가면 미니 플레이어로 접힌다.
                    webView.canGoBack() -> webView.goBack()
                    else -> {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })

        ContextCompat.registerReceiver(this, pipReceiver, IntentFilter(ACTION_PIP), ContextCompat.RECEIVER_NOT_EXPORTED)
        val screenOff = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                // 화면이 꺼지면 Chromium 이 10~20초 뒤 오디오를 스스로 멈추고, 꺼진 화면에서는
                // 되살아나지 않는다(android/MEASURE-background-playback.md). 서비스에게 백그라운드
                // 재생을 맡기고(audio.handOff), pause 는 보내지 않는다: 웹이 paused 로 바뀌면
                // 화면으로 돌아왔을 때 미니 플레이어가 멈춘 상태로 그려진다.
                service?.audio?.handOff()
            }
        }
        ContextCompat.registerReceiver(this, screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED)
        screenOffReceiver = screenOff
        updatePipParams()
        maybeAskNotifications()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
            // 다시 만들어질 때 오는 인텐트는 이미 받은 것이다. 끝내지 못한 공유만 되살린다.
            shares.restore(savedInstanceState)
        } else {
            shares.offer(intent)
        }
        if (!handleAuthIntent(intent) && savedInstanceState == null) webView.loadUrl(BuildConfig.BASE_URL)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (shares.offer(intent)) {
            // 전체 화면 영상에 가려 안내가 보이지 않으므로 나온다. 재생은 이어진다.
            if (customView != null) webView.webChromeClient?.onHideCustomView()
            // 페이지가 아직 열리는 중이면 듣는 곳이 없다. 그때는 페이지가 열리면서 가져간다.
            webView.evaluateJavascript("window.dispatchEvent(new Event('subtube:share'))", null)
            return
        }
        handleAuthIntent(intent)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
        shares.save(outState)
    }

    override fun onStart() {
        super.onStart()
        isPip = isInPictureInPictureMode
        // 화면으로 돌아왔다: 백그라운드 재시도를 끝낸다. 백그라운드에서 알림으로 정지했다면
        // 웹을 다시 재생시키지 않는다(정지는 사용자의 선택).
        service?.audio?.cancelHandOff()
        webView.onResume()
        if (!playing) sendCommand(CMD_PAUSE) else sendCommand(CMD_PLAY)
    }

    override fun onResume() {
        super.onResume()
        if (loginInFlight && loginLeftApp) {
            // 리디렉트로 돌아온 경우 onNewIntent 가 먼저 처리되도록 한 박자 미룬다.
            root.post {
                if (loginInFlight && prefs.getString(KEY_VERIFIER, null) != null) {
                    prefs.edit().remove(KEY_VERIFIER).remove(KEY_STARTED).apply()
                    Toast.makeText(this, R.string.login_cancelled, Toast.LENGTH_LONG).show()
                }
                loginInFlight = false
                loginLeftApp = false
            }
        }
    }

    override fun onStop() {
        super.onStop()
        if (loginInFlight) loginLeftApp = true
        // 재생이 백그라운드로 옮겨 간다. 알림(포그라운드 서비스)이 살아야 화면이 꺼진 뒤의 정지를
        // 사용자가 되돌릴 수 있으므로 정지 상태로 나가도 서비스를 붙인다.
        syncPlaybackService()
        // 화면이 켜진 채 백그라운드: pause 를 보내지 않는다. Chromium 이 가려진 창을 정지하지 않아
        // iframe 의 소리가 이어진다(S23U+WebView 159·에뮬레이터 실측). Android 12 이상은
        // setAutoEnterEnabled 가 재생 중에 홈을 누르면 알아서 PIP 로 넘긴다.
        if (playing && !isPip) {
        } else {
            // PIP 창을 닫았거나(아래 onPictureInPictureModeChanged) 정지 상태로 백그라운드에 갔다.
            // webView.onPause() 는 부르지 않는다: 렌더러가 서면 백그라운드에서 자바스크립트가
            // 돌지 않아 재재생 신호를 받을 수 없고, 화면 OFF 후 재시작 예약도 소용이 없다(실측).
        }
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        unbindPlaybackService()
        // 정지 상태로 액티비티가 끝나면 서비스도 끝낸다. 재생 중이면 액티비티보다 서비스가 늦게
        // 끝나 이 시점의 재생 여부는 믿을 수 없어서 재생 중일 때는 그대로 둔다.
        if (!playing) PlaybackService.stop(this)
        unregisterReceiver(pipReceiver)
        screenOffReceiver?.let { unregisterReceiver(it) }
        screenOffReceiver = null
        root.removeAllViews()
        webView.destroy()
        super.onDestroy()
    }

    // ---------- PIP ----------

    /** Android 11 이하는 자동 진입이 없어 홈을 누를 때 직접 들어간다. */
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S && shouldPip()) {
            try {
                enterPictureInPictureMode(pipParams())
            } catch (_: IllegalStateException) {
            }
        }
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        isPip = isInPictureInPictureMode
        webView.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('subtube:pip',{detail:$isInPictureInPictureMode}))",
            null,
        )
        if (!isInPictureInPictureMode && !lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) {
            // PIP 창을 닫았다(앱으로 돌아오지 않음).
            sendCommand(CMD_PAUSE)
        }
        if (!isInPictureInPictureMode) {
            // PIP 창(폭 약 210px)이 페이지 최소 폭보다 좁아 WebView 가 축소했다가, 돌아오면 그 역배율(약 1.13배)로
            // 확대된 채 남는다. 창이 원래 크기로 다시 그려진 뒤 배율을 1 로 돌린다.
            root.postDelayed(::resetZoom, 300)
        }
    }

    private fun resetZoom() {
        webView.evaluateJavascript("window.visualViewport ? visualViewport.scale : 1") { v ->
            val scale = v?.toFloatOrNull() ?: return@evaluateJavascript
            if (scale > 0f && kotlin.math.abs(scale - 1f) > 0.01f) webView.zoomBy(1f / scale)
        }
    }

    private fun shouldPip() = playing && (playerActive || customView != null)

    /**
     * 미니 플레이어가 떠 있는 동안 포그라운드 서비스를 유지한다. 정지 상태에서도 유지해서 알림으로
     * 다시 재생할 수 있게 한다.
     */
    private fun syncPlaybackService() {
        if (playerActive) {
            bindPlaybackService()
            PlaybackService.start(this, playing)
        } else {
            unbindPlaybackService()
            PlaybackService.stop(this)
        }
    }

    private fun bindPlaybackService() {
        // 미니 플레이어가 떠 있는 동안 바인딩해 둔다. 바인딩은 앱이 백그라운드에 있어도 서비스가
        // 즉시 죽지 않게 하고, 화면이 꺼진 채 재재생 신호를 보내는 데 필요하다.
        if (boundService) return
        boundService = true
        bindService(Intent(this, PlaybackService::class.java), serviceConnection, Context.BIND_AUTO_CREATE)
    }

    private fun unbindPlaybackService() {
        if (!boundService) return
        boundService = false
        service = null
        unbindService(serviceConnection)
    }

    /** 백그라운드에서 WebView 의 오디오가 멈추면(Chromium 이 스스로 멈춘다, 실측) 웹을 다시
     * 재생시켜 소리를 이어 간다. 앱의 playing 표시는 Chromium 이 멈춘 뒤에도 참으로 남아 있어서
     * 걸러 쓰지 않는다(정지는 알림·미니 플레이어의 pause 가 cancelHandOff 로 예약을 끝낸다). */
    private fun resumeWebPlayback() = sendCommand(CMD_PLAY)

    private fun maybeAskNotifications() {
        if (prefs.getBoolean(KEY_NOTIFICATIONS_DECLINED, false)) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun pipParams(): PictureInPictureParams {
        val b = PictureInPictureParams.Builder()
            .setAspectRatio(Rational(16, 9))
            .setActions(listOf(pipAction()))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            b.setAutoEnterEnabled(shouldPip())
            b.setSeamlessResizeEnabled(false)
        }
        return b.build()
    }

    private fun pipAction(): RemoteAction {
        val cmd = if (playing) CMD_PAUSE else CMD_PLAY
        val icon = Icon.createWithResource(this, if (playing) R.drawable.ic_pause else R.drawable.ic_play)
        val title = getString(if (playing) R.string.action_pause else R.string.action_play)
        val intent = Intent(ACTION_PIP).setPackage(packageName).putExtra(EXTRA_CMD, cmd)
        val pi = PendingIntent.getBroadcast(
            this,
            if (playing) 1 else 2,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return RemoteAction(icon, title, title, pi)
    }

    private fun updatePipParams() {
        try {
            setPictureInPictureParams(pipParams())
        } catch (_: IllegalStateException) {
        }
    }

    private fun sendCommand(cmd: String) {
        webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('subtube:cmd',{detail:'$cmd'}))", null)
    }

    /** 백그라운드 재시도 예약이 실제로 도는지 확인하는 로그. */
    private val mainThread = android.os.Handler(android.os.Looper.getMainLooper())

    private fun logApp(msg: String) = android.util.Log.d("SubtubeApp", msg)

    // ---------- 페이지 ↔ 앱 ----------

    private fun installBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        val origin = "${baseUri.scheme}://${baseUri.host}"
        WebViewCompat.addWebMessageListener(webView, "SubtubeAndroid", setOf(origin)) { _, message, _, isMainFrame, reply ->
            if (!isMainFrame) return@addWebMessageListener
            val json = try {
                JSONObject(message.data ?: return@addWebMessageListener)
            } catch (_: Exception) {
                return@addWebMessageListener
            }
            when (json.optString("type")) {
                "playback" -> {
                    playerActive = json.optBoolean("active")
                    playing = json.optBoolean("playing")
                    logApp("bridge: active=$playerActive playing=$playing")
                    updatePipParams()
                    syncPlaybackService()
                }
                "share-take" -> shares.message()?.let(reply::postMessage)
                "share-done" -> shares.done(json.optString("id"))
            }
        }
    }

    private fun isOurs(uri: Uri) = uri.scheme == "https" && uri.host == baseUri.host

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (!request.isForMainFrame) return false
            val uri = request.url
            if (isOurs(uri)) {
                if (uri.path == "/api/auth/login") {
                    startLogin()
                    return true
                }
                return false
            }
            // 서비스 알림의 재생/정지는 MainActivity 를 부른다(브로드캐스트로 받는다).
            if (uri.scheme == "about" || uri.scheme == "data" || uri.scheme == "blob") return false
            openExternal(uri)
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowCustomView(view: View, callback: CustomViewCallback) {
            if (customView != null) {
                callback.onCustomViewHidden()
                return
            }
            customView = view
            customViewCallback = callback
            root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            root.setBackgroundColor(Color.BLACK)
            // 전체 화면 영상은 가로로 (센서에 따라 양쪽 가로 모두).
            orientationBeforeFullscreen = resources.configuration.orientation
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            WindowCompat.getInsetsController(window, root).apply {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsetsCompat.Type.systemBars())
            }
            ViewCompat.requestApplyInsets(root)
            updatePipParams()
        }

        // 유튜브 임베드 플레이어가 시작할 때 마이크를 요청한다. 허용하지 않으면 재생기에 오류를 띄운다.
        override fun onPermissionRequest(request: PermissionRequest) {
            runOnUiThread {
                if (request.origin?.toString().orEmpty().contains("youtube.com")) {
                    request.grant(request.resources)
                } else {
                    request.deny()
                }
            }
        }

        override fun onHideCustomView() {
            val v = customView ?: return
            root.removeView(v)
            customView = null
            customViewCallback?.onCustomViewHidden()
            customViewCallback = null
            root.setBackgroundColor(0xFF0F0F0F.toInt())
            restoreOrientation()
            WindowCompat.getInsetsController(window, root).show(WindowInsetsCompat.Type.systemBars())
            ViewCompat.requestApplyInsets(root)
            updatePipParams()
        }
    }

    /**
     * 전체 화면에서 나오면 들어가기 전 방향으로 돌린다. UNSPECIFIED 로만 풀면 폰을 눕혀 둔 채로는 센서가 새 방향을
     * 알려 주지 않아 가로로 남는다. 세로로 돌린 뒤 잠시 후 센서에 맡긴다(가로로 들고 있으면 다시 가로가 된다).
     */
    private fun restoreOrientation() {
        if (orientationBeforeFullscreen == Configuration.ORIENTATION_PORTRAIT) {
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
            root.postDelayed({
                if (customView == null) requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            }, 1500)
        } else {
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_SHORT).show()
        }
    }

    // ---------- 로그인 (Custom Tab → 일회용 코드 → WebView 세션) ----------

    private fun startLogin() {
        val bytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val verifier = b64url(bytes)
        val challenge = b64url(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)))
        prefs.edit().putString(KEY_VERIFIER, verifier).putLong(KEY_STARTED, System.currentTimeMillis()).apply()
        val url = baseUri.buildUpon().path("/api/auth/login").appendQueryParameter("app", challenge).build()
        try {
            CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, url)
            loginInFlight = true
            loginLeftApp = false
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_SHORT).show()
        }
    }

    /** subtube://auth?code=… 또는 ?error=… 를 처리한다. 처리했으면 true. */
    private fun handleAuthIntent(intent: Intent?): Boolean {
        val data = intent?.data ?: return false
        if (data.scheme != "subtube" || data.host != "auth") return false
        intent.data = null
        loginInFlight = false
        val verifier = prefs.getString(KEY_VERIFIER, null)
        val started = prefs.getLong(KEY_STARTED, 0)
        prefs.edit().remove(KEY_VERIFIER).remove(KEY_STARTED).apply()
        val code = data.getQueryParameter("code")
        val fresh = System.currentTimeMillis() - started in 0..LOGIN_TTL_MS
        if (code == null || verifier == null || !fresh) {
            // 이 앱이 시작한 로그인이 아니거나 오래됐다: 코드를 쓰지 않는다. 오류 코드(?error=)는 화면에 보이지 않는다.
            Toast.makeText(this, R.string.login_failed, Toast.LENGTH_LONG).show()
            if (webView.url == null) webView.loadUrl(BuildConfig.BASE_URL)
            return true
        }
        webView.loadUrl(
            "${BuildConfig.BASE_URL}/api/auth/app-exchange",
            mapOf("X-Subtube-Code" to code, "X-Subtube-Verifier" to verifier),
        )
        return true
    }

    private fun b64url(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)

    companion object {
        // 미니 플레이어의 PIP 진입·해제와 알림의 재생/정지를 한 브로드캐스트로 함께 쓴다.
        const val ACTION_PIP = "com.cycle1223.subtube.PLAYBACK"
        const val EXTRA_CMD = "cmd"
        const val CMD_PLAY = "play"
        const val CMD_STATE = "state"
        const val CMD_PAUSE = "pause"
        private const val KEY_VERIFIER = "verifier"
        private const val KEY_NOTIFICATIONS_DECLINED = "notifications-declined"
        private const val KEY_STARTED = "started"
        private const val LOGIN_TTL_MS = 10 * 60 * 1000L
    }
}

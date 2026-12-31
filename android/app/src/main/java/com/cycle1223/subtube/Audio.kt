package com.cycle1223.subtube

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.PowerManager

/**
 * 백그라운드에서 듣는 오디오를 이어 가는 자리.
 *
 * WebView 의 오디오는 화면이 꺼지면 Chromium 이 10~20초 뒤 스스로 멈추고, 꺼진 화면에서는
 * 되살아나지 않는다(android/MEASURE-background-playback.md). 화면으로 돌아오기 전까지
 * [onBackground] 를 주기적으로 불러 앱이 웹을 다시 재생시켜 볼 수 있게 한다(들리는지는
 * 실측 중). 그 동안 CPU 가 잠들지 않게 부분 Wake Lock 을 든다.
 */
class Audio(private val context: Context) {

    private val mainThread = Handler(Looper.getMainLooper())
    private var handoff: Runnable? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var scheduled = false

    /** 백그라운드에서 WebView 의 오디오가 멈췄을 때 호출하는 콜백. 웹을 다시 재생시켜 백그라운드 재생을 이어 간다. */
    var onBackground: (() -> Unit)? = null

    /** 백그라운드에서 정지-재시작 주기를 지나쳐 다시 재생에 닿는 간격. */
    private val restartIntervalMs = 25_000L

    /** 재시작을 반복할지. 서비스는 true 로 쓴다(백그라운드에서 사용자가 정지하면 cancelHandOff 로 멈춘다). */
    var repeats = false

    /** 백그라운드로 넘어가면 호출한다(서비스가 호출). 백그라운드에서 오디오가 멈추면 [onBackground] 를 부른다. */
    fun handOff() {
        cancelHandOff()
        // 화면 OFF 로 CPU 가 suspend 되면 렌더러의 네트워크까지 서므로(버퍼 소진 가설) CPU 를 깨워 둔다.
        val lock = wakeLock ?: context.getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "subtube:playback")
            .apply { setReferenceCounted(false) }
            .also { wakeLock = it }
        lock.acquire(5 * 60 * 1000L)
        scheduled = true
        arm()
    }

    /** 백그라운드에 머무는 동안 주기적으로 [onBackground] 를 부른다(정지-재시작 주기를 지나쳐 다시 재생에 닿는다). */
    private fun arm() {
        if (!scheduled) return
        val r = Runnable {
            onBackground?.invoke()
            if (repeats) arm() else scheduled = false
        }
        handoff = r
        mainThread.postDelayed(r, restartIntervalMs)
    }

    /** 화면으로 돌아왔을 때 호출한다(백그라운드 재시도를 멈춘다). */
    fun cancelHandOff() {
        scheduled = false
        handoff?.let(mainThread::removeCallbacks)
        handoff = null
        wakeLock?.let { if (it.isHeld) it.release() }
    }

    fun release() = Unit
}

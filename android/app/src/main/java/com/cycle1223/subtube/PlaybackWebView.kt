package com.cycle1223.subtube

import android.content.Context
import android.view.View
import android.webkit.WebView

/**
 * 재생 중에는 창이 가려져도(화면 OFF·홈) 페이지를 "보이는" 상태로 둔다.
 *
 * Chromium 은 WebView 창의 가시성(BrowserViewRenderer::IsClientVisible 의 window_visible_)으로 페이지
 * 숨김을 정한다. 숨겨지면 YouTube 임베드 플레이어는 visibilitychange 를 받고 영상을 비우고(emptied),
 * Chromium 도 소리가 있는 `<video>` 를 멈춘다(android/MEASURE-bgt.md). [keepVisible] 동안은 창이 가려져도
 * VISIBLE 을 전달해서 둘 다 일어나지 않게 한다. 가려진 창은 그리지 않으므로 화면 합성은 서고,
 * 소리와 네트워크만 이어진다.
 */
class PlaybackWebView(context: Context) : WebView(context) {

    private var windowVisibilityFromSystem = View.VISIBLE

    var keepVisible = false
        set(value) {
            if (field == value) return
            field = value
            // 풀면 가려진 창의 실제 가시성을 돌려준다(숨김 정책이 다시 적용된다).
            super.onWindowVisibilityChanged(effective(windowVisibilityFromSystem))
        }

    override fun onWindowVisibilityChanged(visibility: Int) {
        windowVisibilityFromSystem = visibility
        super.onWindowVisibilityChanged(effective(visibility))
    }

    private fun effective(visibility: Int) = if (keepVisible) View.VISIBLE else visibility
}

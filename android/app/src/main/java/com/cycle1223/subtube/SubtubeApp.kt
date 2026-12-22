package com.cycle1223.subtube

import android.app.Application
import io.sentry.Breadcrumb
import io.sentry.SentryEvent
import io.sentry.android.core.SentryAndroid
import io.sentry.android.core.SentryAndroidOptions

/**
 * Sentry 로 비정상 종료·ANR 만 보낸다. 개인정보는 보내지 않는다.
 *
 * - DSN 은 빌드할 때 저장소 밖에서 읽는다(app/build.gradle.kts). 비어 있거나 debug 빌드면 켜지 않는다.
 * - 스크린샷·뷰 계층·Session Replay·성능 추적·기본 PII(IP 등)는 끈다.
 * - 설치할 때마다 만들어지는 설치 ID(contexts.device.id, user.id)를 지운다. 1.0.4 까지는 device.id 가 전송됐다.
 * - 메시지와 breadcrumb 에서 이메일, Google 토큰, 로그인 코드(subtube://auth?code=…) 를 지운다.
 */
class SubtubeApp : Application() {
    override fun onCreate() {
        super.onCreate()
        val dsn = BuildConfig.SENTRY_DSN
        if (dsn.isEmpty() || BuildConfig.DEBUG) return
        SentryAndroid.init(this) { o ->
            configure(o)
            o.dsn = dsn
            o.release = "${BuildConfig.APPLICATION_ID}@${BuildConfig.VERSION_NAME}+${BuildConfig.VERSION_CODE}"
        }
    }

    companion object {
        /** 무엇을 보내고 지울지. SentryEventTest 가 이 설정으로 실제 이벤트를 만들어 확인한다. */
        internal fun configure(o: SentryAndroidOptions) {
            o.environment = "production"
            o.isSendDefaultPii = false
            o.isAttachScreenshot = false
            o.isAttachViewHierarchy = false
            o.isAnrEnabled = true
            o.tracesSampleRate = null
            o.sessionReplay.sessionSampleRate = 0.0
            o.sessionReplay.onErrorSampleRate = 0.0
            o.isEnableUserInteractionBreadcrumbs = false
            o.isEnableUserInteractionTracing = false
            o.isEnableAutoSessionTracking = false
            o.setBeforeSend { event, _ -> scrub(event) }
            o.setBeforeBreadcrumb { b, _ -> scrub(b) }
        }

        private fun scrub(event: SentryEvent): SentryEvent {
            event.user = null
            event.contexts.device?.id = null
            event.request = null
            event.message?.let { m ->
                m.message = m.message?.let(::clean)
                m.formatted = m.formatted?.let(::clean)
            }
            event.exceptions?.forEach { e -> e.value = e.value?.let(::clean) }
            event.breadcrumbs?.forEach { scrub(it) }
            return event
        }

        private fun scrub(b: Breadcrumb): Breadcrumb {
            b.message = b.message?.let(::clean)
            for (key in b.data.keys.toList()) {
                val v = b.data[key]
                if (v is String) b.setData(key, clean(v))
            }
            return b
        }

        private val EMAIL = Regex("""[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}""")
        private val GOOGLE_TOKEN = Regex("""\b(?:ya29\.[\w.-]+|1//[\w.-]{20,})""")
        private val SECRET_PARAM = Regex(
            """\b(code|state|token|access_token|refresh_token|id_token|verifier|session)=([^&#\s"']+)""",
            RegexOption.IGNORE_CASE,
        )

        fun clean(s: String): String = s
            .replace(GOOGLE_TOKEN, "[token]")
            .replace(SECRET_PARAM, "$1=[filtered]")
            .replace(EMAIL, "[email]")
    }
}

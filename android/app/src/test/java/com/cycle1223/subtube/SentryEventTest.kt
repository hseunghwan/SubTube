package com.cycle1223.subtube

import android.app.Application
import io.sentry.Breadcrumb
import io.sentry.Hint
import io.sentry.ITransportFactory
import io.sentry.Sentry
import io.sentry.SentryEnvelope
import io.sentry.android.core.SentryAndroid
import io.sentry.android.core.SentryAndroidOptions
import io.sentry.transport.ITransport
import io.sentry.transport.RateLimiter
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** SDK 가 실제로 보내려는 봉투를 가로채 설치 ID 와 개인정보가 없는지 본다. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class)
class SentryEventTest {
    private val sent = mutableListOf<String>()

    private val transport = object : ITransport {
        override fun send(envelope: SentryEnvelope, hint: Hint) {
            envelope.items.forEach { sent += String(it.data) }
        }
        override fun flush(timeoutMillis: Long) = Unit
        override fun getRateLimiter(): RateLimiter? = null
        override fun close() = Unit
        override fun close(isRestarting: Boolean) = Unit
    }

    /** 오류 하나를 보내고 (이벤트 JSON, 이 설치의 ID)를 돌려준다. */
    private fun crash(configure: (SentryAndroidOptions) -> Unit): Pair<JSONObject, String> {
        lateinit var options: SentryAndroidOptions
        SentryAndroid.init(RuntimeEnvironment.getApplication()) { o ->
            configure(o)
            o.dsn = "https://abc@o1.ingest.us.sentry.io/1"
            o.isAnrEnabled = false
            o.setTransportFactory(ITransportFactory { _, _ -> transport })
            options = o
        }
        Sentry.addBreadcrumb(Breadcrumb("open subtube://auth?code=SECRET me@example.com"))
        Sentry.captureException(IllegalStateException("me@example.com code=SECRET"))
        val event = sent.map(::JSONObject).single { it.has("exception") }
        return event to options.distinctId!!
    }

    @After
    fun close() = Sentry.close()

    @Test
    fun `an event has no installation ID, account data or login code`() {
        val (event, id) = crash(SubtubeApp::configure)
        val raw = sent.joinToString("\n")
        for (s in listOf(id, "SECRET", "me@example.com")) assertFalse("$s 가 실렸다: $raw", raw.contains(s))
        val device = event.getJSONObject("contexts").getJSONObject("device")
        assertFalse(device.has("id"))
        assertFalse(event.has("user"))
        assertTrue("기기 모델은 남는다", device.has("model"))
        assertEquals(1, sent.size)
    }

    /** SDK 기본 설정에서는 설치 ID 가 실린다. 이 확인이 실패하면 위 테스트가 아무것도 지키지 못한다. */
    @Test
    fun `the SDK attaches the installation ID by default`() {
        val (event, id) = crash {}
        assertEquals(id, event.getJSONObject("contexts").getJSONObject("device").getString("id"))
    }
}

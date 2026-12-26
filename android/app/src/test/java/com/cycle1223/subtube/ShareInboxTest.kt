package com.cycle1223.subtube

import android.content.Intent
import android.os.Bundle
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = android.app.Application::class)
class ShareInboxTest {
    private var time = 1_000L
    private val inbox = ShareInbox { time }

    private fun send(text: String?) = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    private fun ShareInbox.json() = message()?.let(::JSONObject)

    @Test
    fun keepsTheShareUntilThePageIsDone() {
        assertNull(inbox.message())
        assertTrue(inbox.offer(send("https://youtu.be/dQw4w9WgXcQ?si=x")))
        val m = inbox.json()!!
        assertEquals("share", m.getString("type"))
        assertEquals("https://youtu.be/dQw4w9WgXcQ?si=x", m.getString("text"))
        // 로그인하느라 끝내지 못하면 다음 페이지가 같은 공유를 받는다.
        assertEquals(m.getString("id"), inbox.json()!!.getString("id"))
        inbox.done(m.getString("id"))
        assertNull(inbox.message())
    }

    @Test
    fun aNewShareReplacesTheOldOne() {
        inbox.offer(send("one"))
        val first = inbox.json()!!.getString("id")
        inbox.offer(send("two"))
        inbox.done(first)
        assertEquals("two", inbox.json()!!.getString("text"))
    }

    @Test
    fun ignoresOtherIntentsWebLinksAndRecents() {
        assertFalse(inbox.offer(null))
        assertFalse(inbox.offer(Intent(Intent.ACTION_MAIN)))
        assertFalse(inbox.offer(send("x").setType("image/png")))
        assertFalse(inbox.offer(send("x").addCategory(Intent.CATEGORY_BROWSABLE)))
        assertFalse(inbox.offer(send("x").addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)))
        assertNull(inbox.message())
    }

    @Test
    fun aShareWithoutTextStillReachesThePage() {
        assertTrue(inbox.offer(send(null)))
        assertEquals("", inbox.json()!!.getString("text"))
    }

    @Test
    fun survivesRecreationButNotForever() {
        inbox.offer(send("x"))
        val state = Bundle().also(inbox::save)
        val next = ShareInbox { time }.apply { restore(state) }
        assertNotNull(next.message())
        time += 31 * 60 * 1000L
        assertNull(next.message())
        // 끝난 공유는 저장하지 않는다.
        assertNull(ShareInbox { time }.apply { restore(Bundle().also(next::save)) }.message())
    }
}

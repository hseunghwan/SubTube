package com.cycle1223.subtube

import android.content.Intent
import android.os.Bundle
import org.json.JSONObject
import java.util.UUID

/**
 * 다른 앱에서 받은 공유 하나를 페이지가 처리할 때까지 들고 있는다(웹 src/lib/androidApp.ts 의 onAppShare).
 * 페이지가 끝났다고 알려야 지우므로, 로그인하느라 페이지가 바뀌거나 앱이 다시 만들어져도 이어진다.
 */
class ShareInbox(private val now: () -> Long = System::currentTimeMillis) {
    private var id: String? = null
    private var text = ""
    private var at = 0L

    /** 공유 인텐트면 담고 true. 새 공유는 처리하지 못한 이전 공유를 대신한다. */
    fun offer(intent: Intent?): Boolean {
        if (intent?.action != Intent.ACTION_SEND || intent.type != "text/plain") return false
        // 브라우저가 웹 링크(intent://)로 보낸 것은 받지 않는다. 최근 앱 목록에서 다시 열면 예전 공유가 그대로 온다.
        if (intent.hasCategory(Intent.CATEGORY_BROWSABLE)) return false
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return false
        id = UUID.randomUUID().toString()
        text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty().take(MAX_TEXT)
        at = now()
        return true
    }

    /** 페이지에 줄 메시지. 없거나 오래됐으면 null. */
    fun message(): String? {
        val id = id ?: return null
        if (now() - at !in 0..TTL_MS) {
            this.id = null
            return null
        }
        return JSONObject().put("type", "share").put("id", id).put("text", text).toString()
    }

    fun done(doneId: String) {
        if (doneId == id) id = null
    }

    fun save(out: Bundle) {
        out.putString(KEY_ID, id ?: return)
        out.putString(KEY_TEXT, text)
        out.putLong(KEY_AT, at)
    }

    fun restore(state: Bundle) {
        id = state.getString(KEY_ID)
        text = state.getString(KEY_TEXT).orEmpty()
        at = state.getLong(KEY_AT)
    }

    private companion object {
        const val MAX_TEXT = 4000
        /** 로그인을 마칠 시간은 넉넉하고, 잊어버린 공유가 한참 뒤에 추가되지는 않을 만큼. */
        const val TTL_MS = 30 * 60 * 1000L
        const val KEY_ID = "share_id"
        const val KEY_TEXT = "share_text"
        const val KEY_AT = "share_at"
    }
}

package com.cycle1223.subtube

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Binder
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.media.app.NotificationCompat as MediaNotificationCompat
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * 플레이어가 떠 있는 동안 도는 미디어 재생 포그라운드 서비스.
 *
 * 소리는 WebView(YouTube iframe)가 내고(PlaybackWebView 가 가려져도 페이지를 보이는 상태로 둔다),
 * 이 서비스는 앱 프로세스가 백그라운드에서 얼거나 정리되지 않게 하고, 재생 알림·잠금 화면·헤드셋 버튼을
 * 맡는다. 재생/정지/탐색은 MainActivity 가 듣는 ACTION_PIP 브로드캐스트로 넘긴다(웹 페이지의 "subtube:cmd").
 * 제목·채널·길이·위치는 페이지가 보내고([Media]), 썸네일은 YouTube 영상 ID 로 받아 온다.
 */
class PlaybackService : Service() {

    private val binder = LocalBinder()
    private lateinit var session: MediaSessionCompat
    private var playing = false
    private var media: Media? = null
    /** 마지막으로 안 재생 위치와 그때의 elapsedRealtime. 재생 중에는 여기서부터 이어 센다. */
    private var positionMs = 0L
    private var positionAt = 0L
    private var art: Pair<String, Bitmap?>? = null
    private val artLoader = Executors.newSingleThreadExecutor()
    private val mainThread = Handler(Looper.getMainLooper())

    /** 페이지가 알려 준 지금 영상. durationMs 가 0 이면 길이를 모른다(불러오는 중·라이브). */
    data class Media(val id: String, val title: String, val artist: String, val durationMs: Long, val positionMs: Long)

    inner class LocalBinder : Binder() {
        val service: PlaybackService
            get() = this@PlaybackService
    }

    override fun onCreate() {
        super.onCreate()
        session = MediaSessionCompat(this, "subtube").apply {
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() = sendCommand(MainActivity.CMD_PLAY)
                override fun onPause() = sendCommand(MainActivity.CMD_PAUSE)
                override fun onStop() = sendCommand(MainActivity.CMD_PAUSE)
                override fun onSeekTo(pos: Long) {
                    // 페이지가 탐색 뒤 새 위치를 보내기 전까지 막대가 제자리로 튀지 않게 먼저 옮겨 둔다.
                    setPosition(pos)
                    update(playing)
                    sendBroadcast(
                        Intent(MainActivity.ACTION_PIP).setPackage(packageName)
                            .putExtra(MainActivity.EXTRA_CMD, MainActivity.CMD_SEEK)
                            .putExtra(MainActivity.EXTRA_POSITION_MS, pos),
                    )
                }
            })
            isActive = true
        }
        applyMetadata()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        update(intent?.getBooleanExtra(EXTRA_PLAYING, playing) ?: playing)
        // 프로세스가 정리되면 WebView 도 없으므로 되살리지 않는다.
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onDestroy() {
        mainThread.removeCallbacksAndMessages(null)
        artLoader.shutdownNow()
        session.release()
        super.onDestroy()
    }

    /** 재생 상태를 알림·세션에 반영한다. 이미 포그라운드인 서비스라 앱이 백그라운드여도 부를 수 있다. */
    fun update(playing: Boolean) {
        // 재생 ↔ 멈춤이 바뀌는 순간까지 흐른 만큼을 위치에 반영한다.
        setPosition(currentPosition())
        this.playing = playing
        val seekable = (media?.durationMs ?: 0L) > 0L
        var actions = PlaybackStateCompat.ACTION_PLAY or PlaybackStateCompat.ACTION_PAUSE or PlaybackStateCompat.ACTION_PLAY_PAUSE
        if (seekable) actions = actions or PlaybackStateCompat.ACTION_SEEK_TO
        session.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(
                    if (playing) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
                    if (media == null) PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN else positionMs,
                    1f,
                    positionAt,
                )
                .build(),
        )
        val notification = buildNotification(playing)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    /** 영상 정보를 바꾼다. 같은 영상이면 위치만 맞춘다. */
    fun setMedia(media: Media) {
        val changed = media.copy(positionMs = 0) != this.media?.copy(positionMs = 0)
        this.media = media
        setPosition(media.positionMs)
        if (changed) applyMetadata()
        update(playing)
    }

    private fun setPosition(ms: Long) {
        val duration = media?.durationMs ?: 0L
        positionMs = if (duration > 0) ms.coerceIn(0, duration) else ms.coerceAtLeast(0)
        positionAt = SystemClock.elapsedRealtime()
    }

    private fun currentPosition(): Long =
        if (playing) positionMs + (SystemClock.elapsedRealtime() - positionAt) else positionMs

    private fun applyMetadata() {
        val m = media
        val bitmap = art?.takeIf { it.first == m?.id }?.second
        session.setMetadata(
            MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, m?.title?.ifBlank { null } ?: getString(R.string.app_name))
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, m?.artist?.ifBlank { null } ?: getString(R.string.app_name))
                .apply {
                    if (m != null && m.durationMs > 0) putLong(MediaMetadataCompat.METADATA_KEY_DURATION, m.durationMs)
                    if (bitmap != null) putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, bitmap)
                }
                .build(),
        )
        if (m != null && m.id.isNotBlank() && art?.first != m.id) loadArt(m.id)
    }

    /** YouTube 썸네일(hqdefault 480×360, 위아래 검은 띠)을 받아 가운데 16:9 만 남긴다. */
    private fun loadArt(id: String) {
        art = id to null
        artLoader.execute {
            val bitmap = try {
                val conn = URL("https://i.ytimg.com/vi/$id/hqdefault.jpg").openConnection() as HttpURLConnection
                conn.connectTimeout = 10_000
                conn.readTimeout = 10_000
                try {
                    conn.inputStream.use(BitmapFactory::decodeStream)?.let { src ->
                        val h = src.width * 9 / 16
                        if (h < src.height) Bitmap.createBitmap(src, 0, (src.height - h) / 2, src.width, h) else src
                    }
                } finally {
                    conn.disconnect()
                }
            } catch (_: Exception) {
                null
            }
            mainThread.post {
                if (art?.first != id || bitmap == null) return@post
                art = id to bitmap
                applyMetadata()
                update(playing)
            }
        }
    }

    private fun buildNotification(playing: Boolean): Notification {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL_ID, getString(R.string.notification_channel), NotificationManager.IMPORTANCE_LOW),
        )
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val cmd = if (playing) MainActivity.CMD_PAUSE else MainActivity.CMD_PLAY
        val toggle = PendingIntent.getBroadcast(
            this,
            if (playing) 1 else 2,
            Intent(MainActivity.ACTION_PIP).setPackage(packageName).putExtra(MainActivity.EXTRA_CMD, cmd),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val m = media
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_play)
            .setContentTitle(m?.title?.ifBlank { null } ?: getString(R.string.notification_listening))
            .setContentText(m?.artist?.ifBlank { null })
            .setLargeIcon(art?.takeIf { it.first == m?.id }?.second)
            .setContentIntent(open)
            .setOngoing(playing)
            .setOnlyAlertOnce(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setStyle(
                MediaNotificationCompat.MediaStyle()
                    .setMediaSession(session.sessionToken)
                    .setShowActionsInCompactView(0),
            )
            .addAction(
                if (playing) R.drawable.ic_pause else R.drawable.ic_play,
                getString(if (playing) R.string.action_pause else R.string.action_play),
                toggle,
            )
            .build()
    }

    private fun sendCommand(cmd: String) {
        sendBroadcast(Intent(MainActivity.ACTION_PIP).setPackage(packageName).putExtra(MainActivity.EXTRA_CMD, cmd))
    }

    companion object {
        private const val EXTRA_PLAYING = "playing"
        private const val CHANNEL_ID = "playback"
        private const val NOTIFICATION_ID = 1

        /** 앱이 화면에 있을 때만 부른다(Android 12+ 는 백그라운드에서 포그라운드 서비스를 시작할 수 없다). */
        fun start(context: Context, playing: Boolean) {
            ContextCompat.startForegroundService(context, Intent(context, PlaybackService::class.java).putExtra(EXTRA_PLAYING, playing))
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, PlaybackService::class.java))
        }
    }
}


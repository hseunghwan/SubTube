package com.cycle1223.subtube

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.media.app.NotificationCompat as MediaNotificationCompat

/**
 * 미니 플레이어가 떠 있는 동안 살아 있는 mediaPlayback 포그라운드 서비스.
 *
 * - MediaSessionCompat 을 소유한다: MediaStyle 알림·잠금 화면·헤드셋의 재생/정지가 여기로 온다
 *   (Android 12부터 유효한 세션만 미디어 포커스를 유지할 수 있다).
 * - 재생/정지는 MainActivity 가 듣는 ACTION_PIP 브로드캐스트로 넘긴다(웹 페이지의 "subtube:cmd" 로
 *   전달된다). 오디오 자체는 WebView 가 계속 소유한다.
 * - 실측(S23U·에뮬레이터, WebView 159): 화면이 꺼지면 Chromium 이 10~20초 뒤 오디오를 스스로
 *   멈춘다. 서비스·세션·앱 소유 포커스가 모두 살아 있어도 멈추고, 백그라운드 포커스 LOSS 는 무시해도
 *   같다. 화면이 꺼진 채 재생은 오디오 트랙을 앱이 직접 소유해야 가능하므로 여기서는 알림과 상태
 *   정합성(정지 후에도 알림으로 다시 재생)까지를 책임진다.
 */
class PlaybackService : Service() {

    private val mainThread = Handler(Looper.getMainLooper())
    private var session: MediaSessionCompat? = null
    private var playing = false

    /** 포커스 LOSS 는 무시한다: 오디오를 되돌리는 쪽은 사용자(알림·미니 플레이어)다. */
    private val focusListener = AudioManager.OnAudioFocusChangeListener { }
    private var hasFocus = false

    override fun onCreate() {
        super.onCreate()
        session = MediaSessionCompat(this, packageName).apply {
            setFlags(MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS or MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS)
            isActive = true
            setMetadata(
                MediaMetadataCompat.Builder()
                    .putString(MediaMetadataCompat.METADATA_KEY_TITLE, getString(R.string.notification_listening))
                    .build(),
            )
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() = sendCommand(MainActivity.CMD_PLAY)
                override fun onPause() = sendCommand(MainActivity.CMD_PAUSE)
            })
        }
        goForeground(playing)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        playing = intent?.getBooleanExtra(EXTRA_PLAYING, playing) ?: playing
        publish(playing)
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        abandonFocus()
        session?.release()
        super.onDestroy()
    }

    private fun publish(playing: Boolean) {
        if (playing) requestFocus() else abandonFocus()
        session?.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setActions(PlaybackStateCompat.ACTION_PLAY or PlaybackStateCompat.ACTION_PAUSE)
                .setState(
                    if (playing) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
                    PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN,
                    1f,
                )
                .build(),
        )
        goForeground(playing)
    }

    private fun requestFocus() {
        if (hasFocus) return
        val result = getSystemService(AudioManager::class.java).requestAudioFocus(
            focusListener,
            AudioManager.STREAM_MUSIC,
            AudioManager.AUDIOFOCUS_GAIN,
        )
        hasFocus = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    }

    private fun abandonFocus() {
        if (!hasFocus) return
        hasFocus = false
        getSystemService(AudioManager::class.java).abandonAudioFocus(focusListener)
    }

    private fun goForeground(playing: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, buildNotification(playing), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(NOTIFICATION_ID, buildNotification(playing))
        }
    }

    private fun buildNotification(playing: Boolean): Notification {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL_ID, getString(R.string.notification_channel), NotificationManager.IMPORTANCE_LOW),
        )
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val toggle = PendingIntent.getBroadcast(
            this,
            if (playing) 1 else 2,
            Intent(MainActivity.ACTION_PIP)
                .setPackage(packageName)
                .putExtra(MainActivity.EXTRA_CMD, if (playing) MainActivity.CMD_PAUSE else MainActivity.CMD_PLAY),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_play)
            .setContentTitle(getString(R.string.notification_listening))
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setStyle(
                MediaNotificationCompat.MediaStyle()
                    .setMediaSession(session?.sessionToken)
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
        mainThread.post {
            sendBroadcast(Intent(MainActivity.ACTION_PIP).setPackage(packageName).putExtra(MainActivity.EXTRA_CMD, cmd))
        }
    }

    companion object {
        const val ACTION_STOP = "com.cycle1223.subtube.STOP"
        const val EXTRA_PLAYING = "playing"
        private const val CHANNEL_ID = "playback"
        private const val NOTIFICATION_ID = 1

        fun start(context: Context, playing: Boolean) {
            context.startForegroundService(
                Intent(context, PlaybackService::class.java).putExtra(EXTRA_PLAYING, playing),
            )
        }

        fun stop(context: Context) {
            context.startService(
                Intent(context, PlaybackService::class.java).setAction(ACTION_STOP),
            )
        }
    }
}

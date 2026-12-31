package com.cycle1223.subtube

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Binder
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
 * 미니 플레이어·백그라운드에서 듣는 오디오를 책임지는 서비스.
 *
 * 화면이 꺼지면 Chromium 은 10~20초 뒤 WebView 의 오디오를 스스로 멈추고, 꺼진 화면에서는
 * 앱이 무엇을 보내도 되살아나지 않는다(android/MEASURE-background-playback.md).
 * 백그라운드에서 소리를 계속 내려면 오디오를 앱이 직접 재생해야 하고, 그 자리를 이 서비스가
 * 지킨다. 화면으로 돌아오면 웹이 자기 영상을 다시 재생하고, 여기가 멈춘다.
 *
 * - MediaSessionCompat 을 소유한다: MediaStyle 알림·잠금 화면·헤드셋의 재생/정지가 여기로 온다
 *   (Android 12부터 유효한 세션만 미디어 포커스를 유지할 수 있다).
 * - 백그라운드로 넘어가면 [audio]([Audio]) 가 소리의 자리가 된다: 부분 Wake Lock 을 들고,
 *   MainActivity 를 시켜 웹을 다시 재생시켜 본다(화면 OFF 의 Chromium 정지를 못 이긴다).
 * - 재생/정지는 MainActivity 가 듣는 ACTION_PIP 브로드캐스트로 넘긴다(웹 페이지의 "subtube:cmd" 로
 *   전달되어 화면의 영상에 반영된다).
 */
class PlaybackService : Service() {

    private val mainThread = Handler(Looper.getMainLooper())
    private val binder = LocalBinder()
    private var session: MediaSessionCompat? = null
    private var playing = false

    /** 백그라운드에서 듣는 오디오(네이티브 재생). */
    val audio = Audio(this).apply { repeats = true }

    inner class LocalBinder : Binder() {
        val service: PlaybackService
            get() = this@PlaybackService
    }

    /** 백그라운드에서 WebView 의 오디오를 되살려야 할 때 호출하는 콜백(MainActivity 가 설정한다). */
    var onBackground: (() -> Unit)? = null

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
        audio.onBackground = {
            mainThread.post {
                if (playing) onBackground?.invoke()
            }
        }
        goForeground(playing)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        playing = intent?.getBooleanExtra(EXTRA_PLAYING, playing) ?: playing
        // 백그라운드로 넘어간다: Chromium 이 WebView 의 오디오를 멈추면(10~20초, 실측) 뒤에
        // 웹을 다시 재생시켜 소리를 이어 간다. 재생이 끝나면(handOff 는 재생 중일 때만 예약) 예약을 끝낸다.
        // 백그라운드로 넘어가는 예약은 화면이 꺼질 때(screenOff 수신자) 한다. 여기서는 예약을
        // 끝내는 일만 한다: 화면이 켜진 채로 돌아오면 재시도가 필요 없다.
        if (!playing) audio.cancelHandOff()
        publish(playing)
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onDestroy() {
        abandonFocus()
        audio.release()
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
        if (Bgt.noFocus) {
            Bgt.log("service: noFocus(네이티브 AudioFocus 요청 없음)")
            return
        }
        val manager = getSystemService(AudioManager::class.java)
        val granted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val attributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            val request = android.media.AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes)
                .setOnAudioFocusChangeListener(focusListener)
                .build()
            manager.requestAudioFocus(request)
        } else {
            @Suppress("DEPRECATION")
            manager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
        }
        hasFocus = granted == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    }

    private fun abandonFocus() {
        if (Bgt.noFocus) return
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
        const val EXTRA_PLAYING = "playing"
        private const val CHANNEL_ID = "playback"
        private const val NOTIFICATION_ID = 1

        fun start(context: Context, playing: Boolean) {
            context.startForegroundService(
                Intent(context, PlaybackService::class.java).putExtra(EXTRA_PLAYING, playing),
            )
        }

        fun stop(context: Context) {
            // 정지는 stopService 이면 충분하다: 백그라운드에서 startService 는 예외(백그라운드
            // 시작 제한)가 날 수 있고, 살아 있는 포그라운드 서비스는 startForegroundService 로만
            // 재진입할 수 있다.
            context.stopService(Intent(context, PlaybackService::class.java))
        }
    }
}

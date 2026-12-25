package com.gachahub.phone;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.IBinder;
import android.os.PowerManager;

/** Tells Android that the person's own music is playing, so that it goes on with the app in the background. */
public final class PlayingService extends Service {
    static final String TITLE = "title";
    private static final String PAUSE = "pause";
    private static final String CHANNEL = "playing";
    /** what the Pause of the notification does; the window puts it here */
    static Runnable onPause = () -> {};
    private PowerManager.WakeLock awake;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        if (intent != null && PAUSE.equals(intent.getAction())) {
            onPause.run();
            return START_NOT_STICKY;
        }
        NotificationManager all = getSystemService(NotificationManager.class);
        all.createNotificationChannel(
                new NotificationChannel(CHANNEL, "Music", NotificationManager.IMPORTANCE_LOW));
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pause = PendingIntent.getService(this, 1,
                new Intent(this, PlayingService.class).setAction(PAUSE), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.bars)
                .setContentTitle("Gacha Hub")
                .setContentText(intent == null ? "" : intent.getStringExtra(TITLE))
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
                .addAction(new Notification.Action.Builder(
                        Icon.createWithResource(this, R.drawable.bars), "Pause", pause).build())
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setOngoing(true)
                .build();
        startForeground(1, n);
        if (awake == null) {
            awake = getSystemService(PowerManager.class)
                    .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "gachahub:music");
            awake.acquire();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent root) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (awake != null) awake.release();
    }
}

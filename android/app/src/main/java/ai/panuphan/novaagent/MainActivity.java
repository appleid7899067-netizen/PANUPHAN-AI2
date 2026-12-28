package ai.panuphan.novaagent;

import android.media.MediaPlayer;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

/**
 * Android entry point for the PANUPHAN AI app: the Capacitor bridge that hosts
 * the Agent Canvas web bundle in a full-screen WebView.
 *
 * <p>The activity adds the two pieces of native behaviour the web layer cannot
 * provide: the branded launch sequence (the system splash handing over to the
 * app theme) and a short launch chime played on cold start. Everything else is
 * delegated to {@link BridgeActivity}.
 *
 * @author PANUPHAN AI
 */
public class MainActivity extends BridgeActivity {

    private MediaPlayer launchChime;

    /**
     * Creates the WebView host and, on a cold start, plays the launch chime.
     *
     * <p>Preconditions: called once by the Android framework when the activity
     * is first created. Postconditions: the splash screen is installed before
     * the bridge inflates its layout, and edge-to-edge insets are enabled.
     *
     * @param savedInstanceState state restored after a configuration change or
     *     process death; {@code null} on a cold start
     */
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Hands the launch theme over to AppTheme.NoActionBar once the system
        // splash is gone, so the branded frame does not stay behind the WebView.
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Cold starts only: rotations and resumed activities stay silent.
        if (savedInstanceState == null) {
            playLaunchChime();
        }
    }

    /**
     * Plays the packaged launch chime once, releasing the player when it ends.
     *
     * <p>A missing raw resource returns {@code null} instead of throwing, and
     * the chime must never take the WebView down with it, so every failure is
     * silent.
     */
    private void playLaunchChime() {
        launchChime = MediaPlayer.create(this, R.raw.nova_launch);
        if (launchChime == null) {
            return;
        }
        launchChime.setVolume(0.7f, 0.7f);
        launchChime.setOnCompletionListener(
            player -> {
                player.release();
                if (launchChime == player) {
                    launchChime = null;
                }
            }
        );
        launchChime.start();
    }

    /**
     * Releases the launch chime if it is still playing, then tears down the
     * bridge.
     *
     * <p>Widened to {@code public} because {@link BridgeActivity} declares the
     * override that way.
     */
    @Override
    public void onDestroy() {
        if (launchChime != null) {
            launchChime.release();
            launchChime = null;
        }
        super.onDestroy();
    }
}

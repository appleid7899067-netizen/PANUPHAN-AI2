package ai.panuphan.novaagent;

import android.media.MediaPlayer;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

/**
 * Native entry point of the Android build: hosts the Capacitor WebView, installs
 * the branded splash screen, and plays the launch chime on cold starts.
 *
 * <p>All application UI lives in the bundled web app, so this activity only owns
 * the native shell around it.
 */
public class MainActivity extends BridgeActivity {

    /** Player for the launch chime; non-null only while the sound is playing. */
    private MediaPlayer launchChime;

    /**
     * Installs the splash screen, enables edge-to-edge layout, and plays the launch
     * chime when the activity starts from scratch.
     *
     * @param savedInstanceState state restored from a previous instance, or {@code null}
     *     on a cold start. A non-null value means the activity is being recreated
     *     (for example after a rotation), so the chime is skipped.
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
     * Plays the bundled launch chime once and releases the player when playback
     * finishes.
     *
     * <p>Does nothing when the {@code R.raw.nova_launch} resource is absent, so a
     * missing sound cannot break startup.
     */
    private void playLaunchChime() {
        // A missing raw resource returns null instead of throwing, and the
        // chime must never take the WebView down with it.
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
     * Releases the chime player, if one is still active, before the activity is
     * destroyed.
     *
     * <p>Public because {@link BridgeActivity} widens the override to public.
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

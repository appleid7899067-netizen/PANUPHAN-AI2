package com.getcapacitor.myapp;

import static org.junit.Assert.*;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Instrumented smoke test that runs on an Android device or emulator through
 * the Capacitor test host.
 *
 * <p>It proves the instrumentation runner reaches the app process and that the
 * built package carries the expected identifier, which is the cheapest way to
 * catch a misconfigured application id before an APK ships.
 *
 * @see <a href="http://d.android.com/tools/testing">Testing documentation</a>
 */
@RunWith(AndroidJUnit4.class)
public class ExampleInstrumentedTest {

    /**
     * Asserts that the app under test reports its expected package name.
     *
     * @throws Exception if the instrumentation registry is unavailable
     */
    @Test
    public void useAppContext() throws Exception {
        // Context of the app under test.
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();

        assertEquals("com.getcapacitor.app", appContext.getPackageName());
    }
}

# Project specific ProGuard rules.
#
# R8 runs on release builds (see app/build.gradle). React Native, AndroidX and the other
# AARs ship their own consumer rules, so only this app's reflective boundaries are listed.

# Chaquopy reaches Java classes from Python, and Python objects from Java, by name.
-keep class com.chaquo.python.** { *; }

# Referenced from the manifest or instantiated by React Native through reflection.
-keep class ai.cowagent.app.** { *; }

# The QR capture activity is started by name from the scanner module.
-keep class com.journeyapps.barcodescanner.** { *; }
-keep class com.google.zxing.** { *; }

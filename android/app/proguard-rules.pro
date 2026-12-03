# ==============================================================================
# OFFFLINE MOBILE - PROGUARD / R8 RELEASE RULES
# ==============================================================================

# ------------------------------------------------------------------------------
# 1. App Entry Points
# ------------------------------------------------------------------------------
-keep class in.offfline.app.MainActivity { *; }
-keep class in.offfline.app.MainApplication { *; }
-keep class in.offfline.app.BuildConfig { *; }

# ------------------------------------------------------------------------------
# 2. React Native Core & JNI Bridge
# ------------------------------------------------------------------------------
-keep,allowobfuscation @interface com.facebook.proguard.annotations.DoNotStrip
-keep,allowobfuscation @interface com.facebook.proguard.annotations.KeepGettersAndSetters
-keep,allowobfuscation @interface com.facebook.common.internal.DoNotStrip

# Do not strip any method/class annotated with @DoNotStrip
-keep @com.facebook.proguard.annotations.DoNotStrip class * { *; }
-keepclassmembers class * {
    @com.facebook.proguard.annotations.DoNotStrip *;
}

# Preserve React Native reflection methods invoked across the JS-Java bridge
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod *;
    @com.facebook.react.uimanager.annotations.ReactProp *;
    @com.facebook.react.uimanager.annotations.ReactPropGroup *;
}

-keep @interface com.facebook.react.module.annotations.ReactModule
-keep @com.facebook.react.module.annotations.ReactModule class * { *; }

# Keep all NativeModule, ViewManager, and JavaScriptModule implementations
-keep class * extends com.facebook.react.bridge.NativeModule { *; }
-keep class * implements com.facebook.react.bridge.NativeModule { *; }
-keep class * extends com.facebook.react.uimanager.ViewManager { *; }
-keep class * implements com.facebook.react.bridge.JavaScriptModule { *; }
-keep interface com.facebook.react.bridge.JavaScriptModule { *; }
-keep class * implements com.facebook.react.ReactPackage {
    public <init>();
}

# Bridge Argument & Value Types
-keep class com.facebook.react.bridge.WritableArray { *; }
-keep class com.facebook.react.bridge.WritableMap { *; }
-keep class com.facebook.react.bridge.ReadableArray { *; }
-keep class com.facebook.react.bridge.ReadableMap { *; }
-keep class com.facebook.react.bridge.Dynamic { *; }
-keep class com.facebook.react.bridge.DynamicFromObject { *; }
-keep class com.facebook.react.bridge.Promise { *; }
-keep class com.facebook.react.bridge.Callback { *; }

-keep class com.facebook.react.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.uimanager.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.soloader.** { *; }

-dontwarn com.facebook.react.**
-dontwarn com.facebook.jni.**

# ------------------------------------------------------------------------------
# 3. Hermes JS Engine
# ------------------------------------------------------------------------------
-keep class com.facebook.hermes.unicode.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.hermes.instrumentation.** { *; }
-keep class com.facebook.hermes.reactexecutor.** { *; }
-dontwarn com.facebook.hermes.**

# ------------------------------------------------------------------------------
# 4. Vision Camera & MLKit Barcode/QR Scanning
# ------------------------------------------------------------------------------
-keep class com.mrousavy.camera.** { *; }
-keepclassmembers class com.mrousavy.camera.** { *; }
-dontwarn com.mrousavy.camera.**

# Google MLKit Code Scanner & Vision
-keep class com.google.mlkit.vision.barcode.** { *; }
-keep class com.google.mlkit.vision.common.** { *; }
-keep class com.google.mlkit.common.** { *; }
-keep class com.google.android.gms.vision.** { *; }
-keep class com.google.android.gms.tasks.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_barcode.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.**

# CameraX
-keep class androidx.camera.** { *; }
-dontwarn androidx.camera.**

# ------------------------------------------------------------------------------
# 5. Geolocation & Google Play Services Location
# ------------------------------------------------------------------------------
-keep class com.agontuk.RNFusedLocation.** { *; }
-keep class com.google.android.gms.location.** { *; }
-keep class com.google.android.gms.common.** { *; }
-dontwarn com.agontuk.RNFusedLocation.**
-dontwarn com.google.android.gms.location.**

# ------------------------------------------------------------------------------
# 6. Security & Keychain
# ------------------------------------------------------------------------------
-keep class com.oblador.keychain.** { *; }
-dontwarn com.oblador.keychain.**
-keep class androidx.security.crypto.** { *; }
-keep class androidx.biometric.** { *; }

# ------------------------------------------------------------------------------
# 7. Async Storage & Local Storage
# ------------------------------------------------------------------------------
-keep class com.reactnativecommunity.asyncstorage.** { *; }
-dontwarn com.reactnativecommunity.asyncstorage.**

# ------------------------------------------------------------------------------
# 8. Navigation, Screens, Safe Area & UI
# ------------------------------------------------------------------------------
-keep class com.swmansion.rnscreens.** { *; }
-dontwarn com.swmansion.rnscreens.**

-keep class com.th3rdwave.safeareacontext.** { *; }
-dontwarn com.th3rdwave.safeareacontext.**

-keep class com.horcrux.svg.** { *; }
-dontwarn com.horcrux.svg.**

-keep class com.mkuczera.** { *; }
-dontwarn com.mkuczera.**

# ------------------------------------------------------------------------------
# 9. Razorpay Payment Gateway (Native / WebView)
# ------------------------------------------------------------------------------
-keep class com.razorpay.** { *; }
-dontwarn com.razorpay.**
-keepclasseswithmembers class * {
    public <init>(android.content.Context, android.util.AttributeSet);
}
-keepclasseswithmembers class * {
    public <init>(android.content.Context, android.util.AttributeSet, int);
}

# ------------------------------------------------------------------------------
# 10. Networking (OkHttp3 / Java Net / Axios)
# ------------------------------------------------------------------------------
-keepattributes Signature
-keepattributes *Annotation*
-keepattributes EnclosingMethod
-keepattributes InnerClasses
-keepclassmembers class * extends java.lang.Enum { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-keepnames class okhttp3.internal.publicsuffix.PublicSuffixDatabase

# ------------------------------------------------------------------------------
# 11. Stacktrace & Line Number Preservation for Debugging Release Crashes
# ------------------------------------------------------------------------------
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile



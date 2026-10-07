# ---------------------------------------------------------------------------
# Stayar (Workshop Ledger) - R8 / ProGuard rules
# ---------------------------------------------------------------------------
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod, SourceFile, LineNumberTable

# ---- Room: database, entities and DAOs ------------------------------------
-keep class androidx.room.** { *; }
-keep @androidx.room.Database class * { *; }
-keep @androidx.room.Entity class * { *; }
-keep @androidx.room.Dao interface * { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class com.workshop.ledger.data.** { *; }
-dontwarn androidx.room.paging.**

# ---- WebView JavaScript bridge --------------------------------------------
-keepattributes JavascriptInterface
-keep class com.workshop.ledger.web.NativeBridge
-keepclassmembers class com.workshop.ledger.web.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# ---- Strip verbose / debug logging from release builds --------------------
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
}

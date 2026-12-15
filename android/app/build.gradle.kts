plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

val posBackendUrl = providers.gradleProperty("posBackendUrl").orElse("")
val debugBackend = providers.gradleProperty("posDebugBackendUrl").orElse("http://10.0.2.2:8787").get()
require(debugBackend.matches(Regex("(?:https://[A-Za-z0-9.-]+|http://(?:10\\.0\\.2\\.2|127\\.0\\.0\\.1))(?::[0-9]+)?/?"))) {
    "Set posDebugBackendUrl to an HTTPS origin or the documented emulator/ADB address."
}
val posApplicationId = providers.gradleProperty("posApplicationId").orElse("com.example.pos")
val signingFile = providers.environmentVariable("POS_SIGNING_STORE_FILE")
val signingPassword = providers.environmentVariable("POS_SIGNING_STORE_PASSWORD")
val signingAlias = providers.environmentVariable("POS_SIGNING_KEY_ALIAS")
val signingKeyPassword = providers.environmentVariable("POS_SIGNING_KEY_PASSWORD")

val posReleaseVersionCode = rootProject.extra["posReleaseVersionCode"] as Int
val posReleaseVersionName = rootProject.extra["posReleaseVersionName"] as String

android {
    namespace = "com.example.pos"
    compileSdk { version = release(37) { minorApiLevel = 2 } }
    buildToolsVersion = "37.0.0"
    defaultConfig {
        applicationId = posApplicationId.get()
        minSdk = 26
        targetSdk = 37
        versionCode = posReleaseVersionCode
        versionName = posReleaseVersionName
    }
    signingConfigs {
        if (listOf(signingFile, signingPassword, signingAlias, signingKeyPassword).all { it.isPresent }) {
            create("release") {
                storeFile = file(signingFile.get())
                storePassword = signingPassword.get()
                keyAlias = signingAlias.get()
                keyPassword = signingKeyPassword.get()
            }
        }
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            buildConfigField("String", "BACKEND_URL", "\"$debugBackend\"")
        }
        release {
            isMinifyEnabled = false
            buildConfigField("String", "BACKEND_URL", "\"${posBackendUrl.get()}\"")
            signingConfig = signingConfigs.findByName("release")
        }
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}

tasks.configureEach {
    if (name.contains("Release") && (name.startsWith("assemble") || name.startsWith("bundle"))) {
        doFirst {
            require(posBackendUrl.get().matches(Regex("https://[A-Za-z0-9.-]+(?::[0-9]+)?/?"))) { "Set -PposBackendUrl to the HTTPS origin of the pOS backend." }
            require(posApplicationId.get() != "com.example.pos" && posApplicationId.get().matches(Regex("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+"))) { "Set -PposApplicationId to your permanent application ID." }
            require(listOf(signingFile, signingPassword, signingAlias, signingKeyPassword).all { it.isPresent }) { "Set the four POS_SIGNING_* variables for release signing." }
        }
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.1")
    implementation("androidx.security:security-crypto:1.1.0")
    implementation("com.google.zxing:core:3.5.4")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    debugImplementation("androidx.compose.ui:ui-tooling")
    testImplementation("junit:junit:4.13.2")
}

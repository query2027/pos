plugins {
    id("com.android.application")
}

val url = providers.gradleProperty("posBackendUrl").orElse("").get().trimEnd('/')
val originPattern = Regex("https://[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)+")
require(url.isEmpty() || originPattern.matches(url)) { "Set posBackendUrl to a public HTTPS origin without a path or port." }
val appOrigin = url.ifBlank { "https://pos.example.invalid" }
val application = providers.gradleProperty("posApplicationId").orElse("com.example.pos.web").get()
require(application.matches(Regex("[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+"))) { "Set a valid Android application ID." }
val store = providers.environmentVariable("POS_SIGNING_STORE_FILE")
val storePasswordValue = providers.environmentVariable("POS_SIGNING_STORE_PASSWORD")
val alias = providers.environmentVariable("POS_SIGNING_KEY_ALIAS")
val keyPasswordValue = providers.environmentVariable("POS_SIGNING_KEY_PASSWORD")
val hasSigner = listOf(store, storePasswordValue, alias, keyPasswordValue).all { it.isPresent }

val posReleaseVersionCode = rootProject.extra["posReleaseVersionCode"] as Int
val posReleaseVersionName = rootProject.extra["posReleaseVersionName"] as String

android {
    namespace = "com.example.pos.web"
    compileSdk { version = release(37) { minorApiLevel = 2 } }
    buildToolsVersion = "37.0.0"
    defaultConfig {
        applicationId = application
        minSdk = 26
        targetSdk = 37
        versionCode = posReleaseVersionCode
        versionName = posReleaseVersionName
        manifestPlaceholders["posHost"] = appOrigin.removePrefix("https://")
        resValue("string", "launch_url", "$appOrigin/?source=pwa")
        resValue("string", "asset_statements", """[{\"relation\":[\"delegate_permission/common.handle_all_urls\"],\"target\":{\"namespace\":\"web\",\"site\":\"$appOrigin\"}}]""")
        resValue("string", "web_share_target", """{\"action\":\"$appOrigin/share-target\",\"method\":\"POST\",\"enctype\":\"multipart/form-data\",\"params\":{\"title\":\"title\",\"text\":\"text\",\"files\":[{\"name\":\"file\",\"accept\":[\"image/*\"]}]}}""")
    }
    signingConfigs {
        if (hasSigner) create("release") {
            storeFile = file(store.get())
            storePassword = storePasswordValue.get()
            keyAlias = alias.get()
            keyPassword = keyPasswordValue.get()
        }
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release { signingConfig = signingConfigs.findByName("release") }
    }
    sourceSets.getByName("main").res.directories.add("../app/src/main/res")
    buildFeatures { resValues = true }
}

val validateRelease = tasks.register("validatePosWebRelease") {
    doLast {
        require(url.isNotEmpty()) { "Set -PposBackendUrl to your deployed pOS HTTPS origin." }
        require(!application.startsWith("com.example.")) { "Set -PposApplicationId to the permanent Android app ID." }
        require(hasSigner) { "Configure the four POS_SIGNING_* environment variables." }
    }
}
tasks.configureEach {
    if (name in setOf("preReleaseBuild", "packageRelease", "bundleRelease")) dependsOn(validateRelease)
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
    implementation("androidx.browser:browser:1.10.0")
}

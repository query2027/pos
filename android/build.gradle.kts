buildscript {
    repositories { mavenCentral() }
    dependencies { classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.5.0") }
}

plugins {
    id("com.android.application") version "9.5.3" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.5.0" apply false
}

val configuredVersionCode = providers.gradleProperty("posVersionCode").orElse("1").get().toIntOrNull()
require(configuredVersionCode != null && configuredVersionCode in 1..2_100_000_000) {
    "Set posVersionCode to an integer from 1 to 2100000000."
}
val configuredVersionName = providers.gradleProperty("posVersionName").orElse("1.0.0").get()
require(configuredVersionName.matches(Regex("[A-Za-z0-9][A-Za-z0-9.+_-]{0,63}"))) {
    "Set posVersionName to a version such as 1.0.0 or 1.1.0-rc.1."
}
extra["posReleaseVersionCode"] = configuredVersionCode
extra["posReleaseVersionName"] = configuredVersionName

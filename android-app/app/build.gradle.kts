plugins {
    id("com.android.application")
}

val releaseStoreFile = System.getenv("HOMEFORM_RELEASE_STORE_FILE")
val releaseStorePassword = System.getenv("HOMEFORM_RELEASE_STORE_PASSWORD")
val releaseKeyAlias = System.getenv("HOMEFORM_RELEASE_KEY_ALIAS")
val releaseKeyPassword = System.getenv("HOMEFORM_RELEASE_KEY_PASSWORD")
val hasReleaseSigning = listOf(releaseStoreFile, releaseStorePassword, releaseKeyAlias, releaseKeyPassword).all { !it.isNullOrBlank() }

android {
    namespace = "com.homeform.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.homeform.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 902
        versionName = "0.9.2"
    }

    sourceSets.getByName("main").assets.srcDir(file("../../homeform"))

    if (hasReleaseSigning) {
        signingConfigs {
            create("homeformRelease") {
                storeFile = file(releaseStoreFile!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            if (hasReleaseSigning) signingConfig = signingConfigs.getByName("homeformRelease")
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
}

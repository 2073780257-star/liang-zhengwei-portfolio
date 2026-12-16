plugins {
    id("com.android.application")
}

android {
    namespace = "com.homeform.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.homeform.app"
        minSdk = 24
        targetSdk = 34
        versionCode = 806
        versionName = "0.8.6"
    }

    sourceSets.getByName("main").assets.srcDir(file("../../homeform"))

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
}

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
        versionCode = 903
        versionName = "0.9.3"
    }

    sourceSets.getByName("main").assets.srcDir(layout.buildDirectory.dir("generated/homeform-assets").get().asFile)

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

val stageHomeformAssets by tasks.registering(Sync::class) {
    from(file("../../homeform")) { exclude("downloads/**") }
    into(layout.buildDirectory.dir("generated/homeform-assets"))
}
tasks.named("preBuild").configure { dependsOn(stageHomeformAssets) }

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
}

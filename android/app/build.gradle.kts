import java.util.Properties

plugins {
    id("com.android.application")
    id("io.sentry.android.gradle")
}

// 서명 정보는 저장소 밖에 둔다(기본 ~/.subtube-android/keystore.properties, SUBTUBE_KEYSTORE_PROPS 로 바꿀 수 있다).
val keystoreProps = Properties().apply {
    val path = System.getenv("SUBTUBE_KEYSTORE_PROPS")
        ?: "${System.getProperty("user.home")}/.subtube-android/keystore.properties"
    val f = file(path)
    if (f.exists()) f.inputStream().use { load(it) }
}

// Sentry 오류 보고. DSN·토큰도 저장소 밖에 둔다(포크한 빌드가 운영자의 Sentry 로 보내지 않게).
//   DSN: SUBTUBE_SENTRY_DSN 또는 ~/.subtube-sentry/android.dsn. 없으면 앱에서 Sentry 를 켜지 않는다.
//   토큰: SENTRY_AUTH_TOKEN 또는 ~/.subtube-sentry/org-auth-token. 있으면 release 빌드 때 ProGuard 매핑을 올린다.
fun secret(env: String, fileName: String): String =
    System.getenv(env)?.trim()?.takeIf { it.isNotEmpty() }
        ?: file("${System.getProperty("user.home")}/.subtube-sentry/$fileName").takeIf { it.exists() }?.readText()?.trim()
        ?: ""
val sentryDsn = secret("SUBTUBE_SENTRY_DSN", "android.dsn")
val sentryAuthToken = secret("SENTRY_AUTH_TOKEN", "org-auth-token")

android {
    namespace = "com.cycle1223.subtube"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.cycle1223.subtube"
        minSdk = 26
        targetSdk = 36
        versionCode = 6
        versionName = "1.0.5"
        buildConfigField("String", "BASE_URL", "\"https://subtube.cycle1223.com\"")
        buildConfigField("String", "SENTRY_DSN", "\"$sentryDsn\"")
    }

    signingConfigs {
        if (keystoreProps.containsKey("storeFile")) {
            create("release") {
                storeFile = file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    testOptions {
        unitTests.isIncludeAndroidResources = true
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

sentry {
    org.set("cycle1223")
    projectName.set("subtube-android")
    authToken.set(sentryAuthToken)
    telemetry.set(false)
    // 난독화된 스택 트레이스를 읽으려면 매핑이 필요하다. 토큰이 없으면 만들기만 하고 올리지 않는다.
    includeProguardMapping.set(true)
    autoUploadProguardMapping.set(sentryAuthToken.isNotEmpty())
    includeSourceContext.set(false)
    includeNativeSources.set(false)
    uploadNativeSymbols.set(false)
    // 성능 추적용 바이트코드 계측은 쓰지 않는다. 오류·ANR 만 보낸다.
    tracingInstrumentation {
        enabled.set(false)
    }
    autoInstallation {
        enabled.set(true)
        sentryVersion.set("8.68.0")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.19.1")
    implementation("androidx.media:media:1.7.1")
    implementation("androidx.activity:activity-ktx:1.13.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.browser:browser:1.10.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.16")
}

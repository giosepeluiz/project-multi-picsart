import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
}

val projeto = rootProject.file("..")
fun doProjeto(caminho: String) = File(projeto, caminho).readText().replace("\r\n", "\n")

// Fonte única da versão, a mesma do PC.
val versao = Regex("""(?m)^version = "([^"]+)"""").find(doProjeto("src-tauri/Cargo.toml"))!!.groupValues[1]
val (maior, menor, correcao) = versao.substringBefore('-').split(".").map(String::toInt)

// A chave de assinatura fica fora do projeto e do Git. Sem ela, o APK sai com a chave de teste do SDK.
val chaves = Properties().apply {
    val f = File(System.getProperty("user.home"), ".multi-picsart/android.properties")
    if (f.exists()) f.inputStream().use(::load)
}
val assinado = chaves.getProperty("arquivo") != null

/** O código da página, os textos e os exemplos são os mesmos do PC: a compilação os junta aqui. */
abstract class Juntar : DefaultTask() {
    @get:InputFiles abstract val fontes: ConfigurableFileCollection
    @get:InputFiles abstract val miniaturas: ConfigurableFileCollection
    @get:Input abstract val pagina: Property<String>
    @get:OutputDirectory abstract val saida: DirectoryProperty

    @TaskAction fun juntar() {
        val pasta = saida.get().asFile.apply { deleteRecursively(); mkdirs() }
        pasta.resolve("pagina.js").writeText(pagina.get())
        fontes.forEach { it.copyTo(pasta.resolve(it.name)) }
        miniaturas.forEach { it.copyTo(pasta.resolve("blocos/${it.name}")) }
    }
}
val juntar = tasks.register<Juntar>("juntarPagina") {
    fontes.from(File(projeto, "ui/textos.json"), File(projeto, "src-tauri/fabrica.json"), File(projeto, "src-tauri/migracoes/005.sql"), File(projeto, "THIRD-PARTY-LICENSES.md"))
    miniaturas.from(File(projeto, "ui/blocos").listFiles()!!.sorted())
    pagina = provider {
        val pagina = doProjeto("src-tauri/pagina.js")
            .replace("/* ESTRELAS */", doProjeto("ui/estrelas.js").replace("export function", "function"))
            .replace("/* BLOCOS */", doProjeto("ui/blocos.js").replace("export function", "function"))
            .replace("/* OPCOES */", doProjeto("ui/opcoes.js").replace("export function", "function"))
        doProjeto("android/ponte.js").replace("/* PAGINA */", pagina)
    }
    listOf("src-tauri/pagina.js", "ui/estrelas.js", "ui/blocos.js", "ui/opcoes.js", "android/ponte.js").forEach { inputs.file(File(projeto, it)) }
}

android {
    namespace = "com.giosepeluiz.multipicsart"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.giosepeluiz.multipicsart"
        minSdk = 29
        targetSdk = 35
        versionCode = maior * 1_000_000 + menor * 1_000 + correcao
        versionName = versao
        // Só o app publicado procura versões novas.
        buildConfigField("boolean", "PUBLICADA", (System.getenv("MP_PUBLICADA") != null).toString())
        ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
    }
    signingConfigs {
        if (assinado) create("propria") {
            storeFile = file(chaves.getProperty("arquivo"))
            storePassword = chaves.getProperty("senha")
            keyAlias = chaves.getProperty("nome")
            keyPassword = chaves.getProperty("senha")
        }
    }
    buildTypes {
        debug { applicationIdSuffix = ".teste" }
        release {
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName(if (assinado) "propria" else "debug")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
        freeCompilerArgs += "-opt-in=androidx.compose.foundation.layout.ExperimentalLayoutApi"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    // A biblioteca de imagem é compilada antes, por `compilar.mjs`.
    sourceSets["main"].jniLibs.srcDir(System.getenv("MP_PASTA_ANDROID")?.let { "$it/jni" } ?: "src/main/jniLibs")
    testOptions.unitTests {
        isIncludeAndroidResources = true
        all { it.maxParallelForks = 2 }
    }
    lint {
        warningsAsErrors = true
        // Versões escolhidas de propósito, e os textos moram em `ui/textos.json`, comum ao PC.
        disable += listOf("GradleDependency", "AndroidGradlePluginVersion", "NewerVersionAvailable", "OldTargetApi")
    }
    packaging.resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
}
androidComponents.onVariants { it.sources.assets?.addGeneratedSourceDirectory(juntar, Juntar::saida) }
ksp { arg("room.schemaLocation", "$projectDir/esquemas") }

dependencies {
    implementation(libs.core.ktx)
    implementation(libs.lifecycle.runtime)
    implementation(libs.lifecycle.compose)
    implementation(libs.activity.compose)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.room.runtime)
    implementation(libs.room.ktx)
    implementation(libs.webkit)
    implementation(libs.camera.camera2)
    implementation(libs.camera.lifecycle)
    implementation(libs.camera.video)
    implementation(libs.camera.view)
    implementation(libs.zxing)
    ksp(libs.room.compiler)

    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.robolectric)
    testImplementation(libs.test.core)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.test)
    debugImplementation(libs.compose.test.manifest)
}

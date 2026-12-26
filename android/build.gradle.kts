plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.ksp) apply false
}

// Fora da pasta do projeto quando MP_PASTA_ANDROID aponta outro lugar: pastas sincronizadas atrapalham a compilação.
System.getenv("MP_PASTA_ANDROID")?.let { pasta ->
    allprojects { layout.buildDirectory = file("$pasta/gradle/${project.name}") }
}

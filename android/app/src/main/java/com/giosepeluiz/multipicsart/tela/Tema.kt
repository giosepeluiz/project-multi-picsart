package com.giosepeluiz.multipicsart.tela

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.giosepeluiz.multipicsart.R

val Destaque = Color(0xFFFF47FF)
private val Preto = Color(0xFF121212)
val CoresDasContas = listOf(0xFFFF47FF, 0xFF42C6FF, 0xFF24C7C2, 0xFFFFB340, 0xFFA78BFA).map(::Color)
/** Âmbar dos avisos, com leitura boa nos dois temas. */
@Composable
fun corDeAlerta() = if (MaterialTheme.colorScheme.surface.luminance() < .5f) Color(0xFFFFB340) else Color(0xFF8A5300)
val CoresDasEtiquetas = listOf(0xFF24C7C2, 0xFFFFB340, 0xFFFF6B6B, 0xFF42C6FF, 0xFFA78BFA, 0xFFFF47FF, 0xFF8BD450, 0xFFB3B3B3).map(::Color)

// As mesmas cores de `ui/estilo.css`.
private val Escuro = darkColorScheme(
    primary = Destaque, onPrimary = Preto, primaryContainer = Destaque, onPrimaryContainer = Preto,
    secondary = Color(0xFF42C6FF), onSecondary = Preto, secondaryContainer = Color(0xFF2F2F2F), onSecondaryContainer = Color.White,
    tertiary = Color(0xFF24C7C2), background = Preto, onBackground = Color.White, surface = Preto, onSurface = Color.White,
    surfaceVariant = Color(0xFF2F2F2F), onSurfaceVariant = Color(0xFFB3B3B3), surfaceTint = Color.Transparent,
    surfaceContainerLowest = Color(0xFF0F0F0F), surfaceContainerLow = Color(0xFF0F0F0F), surfaceContainer = Color(0xFF1B1B1B),
    surfaceContainerHigh = Color(0xFF1F1F1F), surfaceContainerHighest = Color(0xFF2F2F2F),
    outline = Color(0xFF6B6B6B), outlineVariant = Color(0xFF3B3B3B), error = Color(0xFFFF6B6B), onError = Preto,
)
private val Claro = lightColorScheme(
    primary = Destaque, onPrimary = Preto, primaryContainer = Destaque, onPrimaryContainer = Preto,
    secondary = Color(0xFF006C99), onSecondary = Color.White, secondaryContainer = Color(0xFFECECEC), onSecondaryContainer = Preto,
    tertiary = Color(0xFF00726E), background = Color.White, onBackground = Preto, surface = Color.White, onSurface = Preto,
    surfaceVariant = Color(0xFFECECEC), onSurfaceVariant = Color(0xFF4D4D4D), surfaceTint = Color.Transparent,
    surfaceContainerLowest = Color.White, surfaceContainerLow = Color(0xFFF7F7F7), surfaceContainer = Color(0xFFF2F2F2),
    surfaceContainerHigh = Color(0xFFF2F2F2), surfaceContainerHighest = Color(0xFFECECEC),
    outline = Color(0xFF767676), outlineVariant = Color(0xFFD9D9D9), error = Color(0xFFC62828), onError = Color.White,
)

@OptIn(ExperimentalTextApi::class)
private val Urbanist = FontFamily(listOf(400, 500, 600, 700).map { Font(R.font.urbanist, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it))) })

private val Letras = Typography().run {
    fun TextStyle.nossa(peso: Int, tamanho: Int, linha: Int) = copy(fontFamily = Urbanist, fontWeight = FontWeight(peso), fontSize = tamanho.sp, lineHeight = linha.sp, letterSpacing = 0.sp)
    Typography(
        headlineSmall = headlineSmall.nossa(700, 24, 30), titleLarge = titleLarge.nossa(700, 20, 26), titleMedium = titleMedium.nossa(600, 17, 23), titleSmall = titleSmall.nossa(600, 15, 20),
        bodyLarge = bodyLarge.nossa(500, 16, 23), bodyMedium = bodyMedium.nossa(500, 15, 21), bodySmall = bodySmall.nossa(500, 13, 18),
        labelLarge = labelLarge.nossa(600, 15, 20), labelMedium = labelMedium.nossa(600, 13, 17), labelSmall = labelSmall.nossa(600, 12, 16),
    )
}

@Composable
fun Tema(tema: String, fonte: String, conteudo: @Composable () -> Unit) {
    val escuro = when (tema) { "claro" -> false; "escuro" -> true; else -> isSystemInDarkTheme() }
    val escala = when (fonte) { "pequeno" -> .9f; "grande" -> 1.15f; "muito-grande" -> 1.3f; else -> 1f }
    val d = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(d.density, d.fontScale * escala)) {
        MaterialTheme(if (escuro) Escuro else Claro, Shapes(small = RoundedCornerShape(12.dp), medium = RoundedCornerShape(16.dp), large = RoundedCornerShape(20.dp)), Letras, conteudo)
    }
}

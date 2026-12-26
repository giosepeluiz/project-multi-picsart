package com.giosepeluiz.multipicsart.tela

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Rect
import android.os.Build
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.toSize
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.imagem.Original
import com.giosepeluiz.multipicsart.texto.t
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.io.IOException
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val LADO_DA_BASE = 1600

/** Parte da tela que cada imagem mostra: `zoom` 1 é a imagem inteira, e o centro vai de 0 a 1. As duas imagens andam juntas. */
class Mira {
    var zoom by mutableFloatStateOf(1f)
    var x by mutableFloatStateOf(.5f)
    var y by mutableFloatStateOf(.5f)

    fun mover(toque: Offset, passo: Offset, vezes: Float, area: Size, o: Original) {
        val antes = inteira(area, o) * zoom
        val novo = (zoom * vezes).coerceIn(1f, maximo(area, o))
        // O ponto debaixo dos dedos continua debaixo deles.
        val px = x + (toque.x - area.width / 2) / (o.largura * antes)
        val py = y + (toque.y - area.height / 2) / (o.altura * antes)
        zoom = novo
        val escala = inteira(area, o) * zoom
        x = px - (toque.x + passo.x - area.width / 2) / (o.largura * escala)
        y = py - (toque.y + passo.y - area.height / 2) / (o.altura * escala)
        prender(area, o)
    }
    fun prender(area: Size, o: Original) {
        val escala = inteira(area, o) * zoom
        fun dentro(v: Float, lado: Float, tamanho: Int): Float { val meio = lado / 2 / (tamanho * escala); return if (meio >= .5f) .5f else v.coerceIn(meio, 1 - meio) }
        x = dentro(x, area.width, o.largura)
        y = dentro(y, area.height, o.altura)
    }
    /** Alterna entre a imagem inteira e 100%, no ponto tocado. */
    fun alternar(toque: Offset, area: Size, o: Original) {
        val cem = 1 / inteira(area, o)
        mover(toque, Offset.Zero, (if (zoom > 1.01f) 1f else max(cem, 2f)) / zoom, area, o)
    }
    fun porcento(area: Size, o: Original) = (inteira(area, o) * zoom * 100).roundToInt()

    companion object {
        fun inteira(area: Size, o: Original) = min(area.width / o.largura, area.height / o.altura)
        fun maximo(area: Size, o: Original) = max(4 / inteira(area, o), 4f)
    }
}

/** Ver em 100% ou comparar duas fotos. Lê do arquivo original só o pedaço que aparece: uma imagem em 8K não cabe inteira na memória. */
@Composable
fun Visor(imagens: List<Original>, aoFechar: () -> Unit) {
    val mira = remember(imagens) { Mira() }
    var rotulo by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().background(Color.Black).windowInsetsPadding(WindowInsets.safeDrawing)) {
        Row(Modifier.fillMaxWidth().padding(4.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            BotaoIcone(R.drawable.ic_fechar, t("fechar"), cor = Color.White, aoTocar = aoFechar)
            Column(Modifier.weight(1f)) {
                Text(if (imagens.size > 1) t("comparar") else imagens[0].nome, color = Color.White, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(imagens.joinToString("  |  ") { "${it.largura} × ${it.altura} px" }, color = Color(0xFFB3B3B3), style = MaterialTheme.typography.labelSmall, maxLines = 1)
            }
            Text(rotulo, Modifier.padding(end = 12.dp), Color.White, style = MaterialTheme.typography.labelLarge)
        }
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
            // Em pé, uma sobre a outra; deitado, lado a lado.
            val emPe = maxHeight > maxWidth
            if (emPe) Column(verticalArrangement = Arrangement.spacedBy(2.dp)) { imagens.forEach { Vista(it, mira, Modifier.weight(1f).fillMaxWidth()) { p -> rotulo = "$p%" } } }
            else Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) { imagens.forEach { Vista(it, mira, Modifier.weight(1f)) { p -> rotulo = "$p%" } } }
        }
        Text(t("dicaVisor"), Modifier.padding(16.dp, 10.dp).align(Alignment.CenterHorizontally), Color(0xFFB3B3B3), style = MaterialTheme.typography.bodySmall)
    }
}

private class Pedaco(val imagem: Bitmap, val onde: Rect)

@Suppress("ProduceStateDoesNotAssignValue") // Engano do Lint: o valor é posto ali mesmo.
@Composable
private fun Vista(o: Original, mira: Mira, modifier: Modifier, aoMudar: (Int) -> Unit) {
    var area by remember { mutableStateOf(Size.Zero) }
    val base by produceState<Bitmap?>(null, o) {
        value = withContext(Dispatchers.IO) { BitmapFactory.decodeFile(o.arquivo.path, BitmapFactory.Options().apply { inSampleSize = generateSequence(1) { it * 2 }.first { max(o.largura, o.altura) / it <= LADO_DA_BASE } }) }
    }
    val leitor = remember(o) {
        try { @Suppress("DEPRECATION") if (Build.VERSION.SDK_INT >= 31) BitmapRegionDecoder.newInstance(o.arquivo.path) else BitmapRegionDecoder.newInstance(o.arquivo.path, false) } catch (_: IOException) { null }
    }
    DisposableEffect(leitor) { onDispose { leitor?.recycle() } }
    var pedaco by remember(o) { mutableStateOf<Pedaco?>(null) }
    LaunchedEffect(area, mira.zoom, mira.x, mira.y, leitor) {
        if (area == Size.Zero) return@LaunchedEffect
        mira.prender(area, o)
        aoMudar(mira.porcento(area, o))
        val escala = Mira.inteira(area, o) * mira.zoom
        // Enquanto a base basta, não precisa do arquivo de novo.
        val reducao = generateSequence(1) { it * 2 }.first { max(o.largura, o.altura) / it <= LADO_DA_BASE }
        if (escala * reducao <= 1.05f || leitor == null) { pedaco = null; return@LaunchedEffect }
        delay(120)
        val (l, a) = area.width / escala to area.height / escala
        val onde = Rect((mira.x * o.largura - l / 2).toInt(), (mira.y * o.altura - a / 2).toInt(), (mira.x * o.largura + l / 2).roundToInt() + 1, (mira.y * o.altura + a / 2).roundToInt() + 1)
        if (!onde.intersect(0, 0, o.largura, o.altura)) return@LaunchedEffect
        val opcoes = BitmapFactory.Options().apply { inSampleSize = generateSequence(1) { it * 2 }.first { it * 2 * escala > 1f } }
        withContext(Dispatchers.IO) { if (leitor.isRecycled) null else leitor.decodeRegion(onde, opcoes) }?.let { pedaco = Pedaco(it, onde) }
    }
    Box(modifier.clipToBounds().onSizeChanged { area = it.toSize() }.semantics { contentDescription = o.nome }
        .pointerInput(o) { detectTransformGestures { centro, passo, vezes, _ -> mira.mover(centro, passo, vezes, area, o) } }
        .pointerInput(o) { detectTapGestures(onDoubleTap = { mira.alternar(it, area, o) }) }) {
        Canvas(Modifier.fillMaxSize()) {
            val escala = Mira.inteira(size, o) * mira.zoom
            val canto = Offset(size.width / 2 - mira.x * o.largura * escala, size.height / 2 - mira.y * o.altura * escala)
            fun por(b: Bitmap, r: Rect) = drawImage(
                b.asImageBitmap(), dstOffset = IntOffset((canto.x + r.left * escala).roundToInt(), (canto.y + r.top * escala).roundToInt()),
                dstSize = IntSize((r.width() * escala).roundToInt(), (r.height() * escala).roundToInt()), filterQuality = if (escala > 2f) FilterQuality.None else FilterQuality.Medium,
            )
            base?.let { por(it, Rect(0, 0, o.largura, o.altura)) }
            pedaco?.let { por(it.imagem, it.onde) }
        }
    }
}

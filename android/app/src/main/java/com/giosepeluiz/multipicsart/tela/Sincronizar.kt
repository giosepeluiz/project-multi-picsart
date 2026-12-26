package com.giosepeluiz.multipicsart.tela

import android.Manifest.permission.CAMERA
import android.content.pm.PackageManager.PERMISSION_GRANTED
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.lifecycle.awaitInstance
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.Tela
import com.giosepeluiz.multipicsart.sincronia.Codigo
import com.giosepeluiz.multipicsart.sincronia.Estado
import com.giosepeluiz.multipicsart.sincronia.Fase
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.t
import com.google.zxing.BinaryBitmap
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.text.DateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

fun textoDaSincronia(e: Estado): String = when {
    !e.ligada -> t("sincroniaDesligada")
    e.fase == Fase.ANDANDO -> t("sincroniaAndando")
    e.fase == Fase.LONGE -> t("sincroniaLonge")
    e.fase == Fase.ERRO -> t("sincroniaErro")
    e.fase == Fase.CERTA -> t("sincroniaCerta")
    else -> t("conectado", "nome" to e.pc)
}

/** Setas que giram enquanto os dados passam e, no fim, mostram um certo ou uma exclamação. */
@Composable
fun SinalDeSincronia(e: Estado, tamanho: Dp = 22.dp) {
    val volta = if (e.fase != Fase.ANDANDO) 0f else {
        val giro by rememberInfiniteTransition(label = "sincronia").animateFloat(0f, 360f, infiniteRepeatable(tween(1200, easing = LinearEasing)), "volta")
        giro
    }
    Box(Modifier.rotate(volta)) {
        when (e.fase) {
            Fase.CERTA -> Icone(R.drawable.ic_sincronizar_certo, tamanho = tamanho)
            Fase.ERRO -> Icone(R.drawable.ic_sincronizar_erro, tamanho = tamanho, cor = MaterialTheme.colorScheme.error)
            Fase.LONGE -> Icone(R.drawable.ic_sincronizar, tamanho = tamanho, cor = cinza)
            else -> Icone(R.drawable.ic_sincronizar, tamanho = tamanho)
        }
    }
}

/** Parte das Configurações: conectar um PC, ver como está, ligar e desligar. */
@Composable
fun Sincronizacao(central: Central) = Parte(t("sincronizacao")) {
    val e by central.sincronia.estado.collectAsState()
    var sair by remember { mutableStateOf(false) }
    val pc = e.pc
    if (pc == null) {
        Explicacao(t("sincroniaComo"))
        Pilula(t("conectar"), icone = R.drawable.ic_pc, destaque = true) { central.abrir(Tela.ConectarPc) }
        return@Parte
    }
    Interruptor(t("sincroniaLigada"), t("sincroniaLigadaDica"), e.ligada) { central.fazer { central.sincronia.ligar(it) } }
    Cartao {
        Row(Modifier.padding(14.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            SinalDeSincronia(e, 28.dp)
            Column(Modifier.weight(1f)) {
                Text(pc, style = MaterialTheme.typography.titleSmall)
                Explicacao(textoDaSincronia(e), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                e.em?.let { Explicacao(t("sincronizouEm", "data" to DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT, Locale.forLanguageTag(Textos.idioma)).format(Date(it)))) }
            }
        }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (e.ligada) Pilula(t("sincronizarAgora"), icone = R.drawable.ic_sincronizar, ativo = e.fase != Fase.ANDANDO) { central.sincronizarAgora() }
        Pilula(t("desconectar")) { sair = true }
    }
    if (sair) Confirmar(t("desconectar"), t("confirmaDesconectar", "nome" to pc), t("desconectar"), { sair = false }) { central.fazer { central.sincronia.esquecer() } }
}

/** Passo a passo, leitor do QR code e o código para digitar, que serve também sem câmera. */
@Composable
fun ConectarPc(central: Central) = Pagina(t("sincroniaLigada"), central::fechar) {
    val c = LocalContext.current
    var lendo by rememberSaveable { mutableStateOf(false) }
    var codigo by rememberSaveable { mutableStateOf("") }
    var ocupado by remember { mutableStateOf(false) }
    val certo = Codigo.ler(codigo) != null
    val pedir = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { sim -> if (sim) lendo = true else central.recado("semCamera") }
    fun conectar(texto: String) {
        if (ocupado) return
        ocupado = true
        lendo = false
        central.fazer { try { central.conectarPc(texto) } finally { ocupado = false } }
    }
    Rolagem(24.dp) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            t("sincroniaPassos").split('|').forEachIndexed { i, passo ->
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.size(28.dp).border(1.dp, borda, MaterialTheme.shapes.small), Alignment.Center) { Text("${i + 1}", style = MaterialTheme.typography.labelLarge) }
                    Text(passo, Modifier.weight(1f).padding(top = 3.dp), style = MaterialTheme.typography.bodyLarge)
                }
            }
        }
        if (ocupado) Row(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            CircularProgressIndicator(Modifier.size(28.dp), MaterialTheme.colorScheme.secondary, 3.dp)
            Text(t("conectando"))
        } else {
            if (lendo) Leitor({ lendo = false; central.recado("semCamera") }) { conectar(it) }
            else Pilula(t("lerCodigo"), icone = R.drawable.ic_qr, destaque = true) { if (ContextCompat.checkSelfPermission(c, CAMERA) == PERMISSION_GRANTED) lendo = true else pedir.launch(CAMERA) }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Titulo(t("digitarCodigo"))
                Campo(codigo, { codigo = it.uppercase() }, rotulo = t("codigoDoPc"), maximo = 30, aoConfirmar = { if (certo) conectar(codigo) })
                Pilula(t("conectar"), ativo = certo) { conectar(codigo) }
            }
        }
    }
}

/** A câmera só fica aberta com esta tela à vista. As imagens são lidas na memória e descartadas. */
@Composable
private fun Leitor(aoFalhar: () -> Unit, aoLer: (String) -> Unit) {
    val c = LocalContext.current
    val vida = LocalLifecycleOwner.current
    val tela = remember { PreviewView(c).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE } }
    val fila = remember { Executors.newSingleThreadExecutor() }
    var camera by remember { mutableStateOf<ProcessCameraProvider?>(null) }
    LaunchedEffect(Unit) {
        try {
            val p = ProcessCameraProvider.awaitInstance(c)
            camera = p
            val qual = if (p.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA
            val leitura = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
            leitura.setAnalyzer(fila) { quadro ->
                val texto = quadro.use(::lerQr)
                if (texto != null && Codigo.ler(texto) != null) { leitura.clearAnalyzer(); tela.post { aoLer(texto) } }
            }
            p.unbindAll()
            p.bindToLifecycle(vida, qual, Preview.Builder().build().apply { surfaceProvider = tela.surfaceProvider }, leitura)
        } catch (_: IllegalArgumentException) { aoFalhar() } catch (_: androidx.camera.core.InitializationException) { aoFalhar() } catch (_: androidx.camera.core.CameraInfoUnavailableException) { aoFalhar() }
    }
    DisposableEffect(Unit) { onDispose { camera?.unbindAll(); fila.shutdown() } }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        AndroidView({ tela }, Modifier.widthIn(max = 420.dp).aspectRatio(1f).clip(MaterialTheme.shapes.medium).border(2.dp, Color.White.copy(alpha = .35f), MaterialTheme.shapes.medium).fillMaxSize())
        Explicacao(t("apontar"))
    }
}

/** Só a parte de luz da imagem interessa. O QR code é lido em qualquer rotação. */
private fun lerQr(q: ImageProxy): String? {
    val luz = q.planes[0]
    val bytes = ByteArray(luz.buffer.remaining()).also { luz.buffer.get(it) }
    // A última linha pode vir sem o enchimento do fim.
    val altura = minOf(q.height, (bytes.size + luz.rowStride - q.width) / luz.rowStride)
    val cheia = if (bytes.size >= luz.rowStride * altura) bytes else bytes.copyOf(luz.rowStride * altura)
    val fonte = PlanarYUVLuminanceSource(cheia, luz.rowStride, altura, 0, 0, q.width, altura, false)
    return try { QRCodeReader().decode(BinaryBitmap(HybridBinarizer(fonte))).text } catch (_: ReaderException) { null }
}

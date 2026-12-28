package com.giosepeluiz.multipicsart.tela

import android.Manifest.permission.CAMERA
import android.Manifest.permission.RECORD_AUDIO
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.graphics.Bitmap
import android.net.Uri
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.widget.VideoView
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.movableContentOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.Recado
import com.giosepeluiz.multipicsart.camera.Espaco
import com.giosepeluiz.multipicsart.camera.Flash
import com.giosepeluiz.multipicsart.camera.Lente
import com.giosepeluiz.multipicsart.camera.SEGUNDOS
import com.giosepeluiz.multipicsart.camera.Tomada
import com.giosepeluiz.multipicsart.camera.lerImagem
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.t
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.IOException
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.roundToInt

private val Vermelho = Color(0xFFFF4D4D)
private val Vidro = Color(0x73000000)
private val Claro = Color(0xFFB3B3B3)
/** Lado maior sobre o menor. */
private val FORMATOS_DA_FOTO = listOf("4:3" to 4f / 3, "16:9" to 16f / 9, "1:1" to 1f)
private val TEMPOS = listOf(0, 3, 10)

private fun Context.atividade() = generateSequence(this) { (it as? ContextWrapper)?.baseContext }.filterIsInstance<Activity>().firstOrNull()
private fun Context.pode(permissao: String) = ContextCompat.checkSelfPermission(this, permissao) == PERMISSION_GRANTED

/** Nome do lugar no idioma do app. O que o app não conhece fica com o nome que o site dá. */
private fun nomeDe(e: Espaco) = when {
    e.id == "frame:first" -> t("camInicio")
    e.id == "frame:last" -> t("camFim")
    e.id.startsWith("ref:") && !e.video -> t("camImagem")
    e.id.startsWith("ref:") -> t("video")
    else -> e.nome.ifEmpty { t("camImagem") }
}

/** Câmera e galeria: o que sai daqui vai direto para o campo do PicsArt, como referência. */
@Composable
fun Camera(central: Central) = Tema("escuro", "medio") {
    val c = LocalContext.current
    val atividade = remember(c) { c.atividade() }
    val espacos = central.espacos
    var permitida by remember { mutableStateOf(c.pode(CAMERA)) }
    var pediu by remember { mutableStateOf(false) }
    var tomada by remember { mutableStateOf<Tomada?>(null) }
    var buscando by remember { mutableStateOf(false) }
    val pedir = rememberLauncherForActivityResult(RequestPermission()) { permitida = it; pediu = true }
    LaunchedEffect(Unit) { if (!permitida) pedir.launch(CAMERA) }
    // A pessoa pode ter permitido nas configurações do Android.
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { permitida = c.pode(CAMERA) }

    fun largar() { tomada?.arquivo?.delete(); tomada = null }
    DisposableEffect(Unit) { onDispose { largar() } }
    fun usar(quem: Tomada, onde: Espaco) { tomada = null; central.referenciar(quem, onde) }

    val galeria = rememberLauncherForActivityResult(PickVisualMedia()) { uri ->
        if (uri != null) central.fazer {
            buscando = true
            try {
                val nova = central.referencias.daGaleria(uri)
                val servem = central.espacos?.lista.orEmpty().filter { it.video == nova.video }
                val limite = servem.firstOrNull()?.segundos
                if (nova.video && limite != null && central.referencias.duracao(nova.arquivo) > (limite + 1) * 1000L) {
                    nova.arquivo.delete()
                    central.recado(Recado(t("camVideoLongo", "n" to limite), erro = true))
                } else if (servem.size == 1) usar(nova, servem[0]) else { largar(); tomada = nova }
            } finally { buscando = false }
        }
    }
    fun escolher() {
        val l = espacos?.lista.orEmpty()
        val tipo = if (l.any { it.video } && l.any { !it.video }) PickVisualMedia.ImageAndVideo else if (l.any { it.video }) PickVisualMedia.VideoOnly else PickVisualMedia.ImageOnly
        galeria.launch(PickVisualMediaRequest(tipo))
    }

    Box(Modifier.fillMaxSize().background(Color.Black).windowInsetsPadding(WindowInsets.safeDrawing)) {
        CompositionLocalProvider(LocalContentColor provides Color.White) {
            val vista = tomada
            when {
                espacos != null && espacos.lista.isEmpty() -> Aviso(
                    if (espacos.campo) t("camSemEspaco") else t("camSemCampo"), if (espacos.campo) t("camSemEspacoDica") else t("camSemCampoDica"), central::fechar,
                ) { Pilula(t("camVoltar"), icone = R.drawable.ic_voltar, destaque = true, aoTocar = central::fechar); Pilula(t("tentarDeNovo"), icone = R.drawable.ic_recarregar, aoTocar = central::perguntarEspacos) }
                vista != null -> Revisao(vista, espacos?.lista, ::largar) { usar(vista, it) }
                !permitida -> Aviso(t("camPermissao"), t("camPermissaoDica"), central::fechar) {
                    // Depois de duas recusas o Android não pergunta mais: só as configurações dele resolvem.
                    val fechada = pediu && atividade?.shouldShowRequestPermissionRationale(CAMERA) == false
                    Pilula(if (fechada) t("camAbrirAjustes") else t("camPermitir"), icone = R.drawable.ic_camera, destaque = true) {
                        if (fechada) c.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, "package:${c.packageName}".toUri())) else pedir.launch(CAMERA)
                    }
                    Pilula(t("camGaleria"), icone = R.drawable.ic_fotos, ativo = espacos != null, aoTocar = ::escolher)
                }
                else -> AoVivo(central, espacos?.lista, ::escolher) { tomada = it }
            }
            if (buscando) Box(Modifier.fillMaxSize().background(Vidro).clickable(enabled = true, onClick = {}).semantics { contentDescription = t("camPreparando") }, Alignment.Center) { CircularProgressIndicator(color = Destaque) }
        }
    }
}

@Composable
private fun Aviso(titulo: String, dica: String, aoFechar: () -> Unit, botoes: @Composable () -> Unit) = Box(Modifier.fillMaxSize()) {
    Column(Modifier.align(Alignment.Center).verticalScroll(rememberScrollState()).padding(32.dp, 56.dp), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
        Icone(R.drawable.ic_camera, tamanho = 40.dp, cor = Claro)
        Text(titulo, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        Text(dica, Modifier.widthIn(max = 420.dp), Claro, textAlign = TextAlign.Center)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(10.dp)) { botoes() }
    }
    BotaoIcone(R.drawable.ic_fechar, t("fechar"), Modifier.padding(4.dp), aoTocar = aoFechar)
}

// ---------- Ao vivo ----------
@Composable
private fun AoVivo(central: Central, espacos: List<Espaco>?, aoEscolher: () -> Unit, aoTirar: (Tomada) -> Unit) {
    val c = LocalContext.current
    val tela = LocalView.current
    val vida = LocalLifecycleOwner.current
    val lente = remember { central.novaLente(c, vida, c.atividade()?.window) }
    val escopo = rememberCoroutineScope()

    val foto = espacos == null || espacos.any { !it.video }
    val aceitaVideo = espacos?.any { it.video } == true
    var querVideo by remember { mutableStateOf(false) }
    val video = aceitaVideo && (querVideo || !foto)
    val segundos = espacos?.firstOrNull { it.video }?.segundos ?: SEGUNDOS

    var flash by remember { mutableStateOf(Flash.DESLIGADO) }
    var lanterna by remember { mutableStateOf(false) }
    var som by remember { mutableStateOf(true) }
    var espera by remember { mutableIntStateOf(0) }
    var grade by remember { mutableStateOf(false) }
    var formato by remember { mutableIntStateOf(0) }
    var regulaLuz by remember { mutableStateOf(false) }
    var falta by remember { mutableIntStateOf(0) }
    var contagem by remember { mutableStateOf<Job?>(null) }
    var tirando by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { lente.abrir() }
    LaunchedEffect(video) { lanterna = false; lente.modo(video) }
    DisposableEffect(Unit) {
        tela.keepScreenOn = true
        onDispose { tela.keepScreenOn = false; lente.soltar() }
    }

    fun toque() = tela.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
    fun gravar() {
        val f = central.referencias.novo("mp4")
        toque()
        // Se a tela já fechou, a gravação foi interrompida por isso, e ninguém mais quer o arquivo.
        lente.gravar(f, som && c.pode(RECORD_AUDIO), segundos) { certo ->
            lanterna = false
            if (central.camera != lente) f.delete() else if (certo) aoTirar(Tomada(f, f.name, "video/mp4")) else central.erro("camera_video")
        }
    }
    val microfone = rememberLauncherForActivityResult(RequestPermission()) { sim -> if (!sim) som = false; gravar() }
    fun disparar() {
        if (!lente.pronta || tirando) return
        if (falta > 0) { contagem?.cancel(); falta = 0; return }
        if (video) {
            if (lente.gravando) { toque(); lente.parar() } else if (som && !c.pode(RECORD_AUDIO)) microfone.launch(RECORD_AUDIO) else gravar()
            return
        }
        contagem = escopo.launch {
            falta = espera
            while (falta > 0) { delay(1000); falta-- }
            tirando = true
            toque()
            // O trabalho segue no app: fechar a tela no meio só descarta a foto.
            central.fazer {
                try {
                    val f = central.referencias.novo("tmp")
                    lente.fotografar(f)
                    val pronta = central.referencias.arrumar(f)
                    if (central.camera == lente) aoTirar(pronta) else pronta.arquivo.delete()
                } finally { tirando = false }
            }
        }
    }
    // Os botões de volume também disparam.
    val disparo by rememberUpdatedState(::disparar)
    DisposableEffect(lente) {
        central.camera = lente; central.disparo = { disparo() }
        onDispose { central.camera = null; central.disparo = null }
    }
    BackHandler(falta > 0) { contagem?.cancel(); falta = 0 }

    val vista = remember { movableContentOf { m: Modifier -> lente.Vista(m) } }

    @Composable fun topo() {
        BotaoIcone(R.drawable.ic_fechar, t("fechar"), aoTocar = central::fechar)
        if (lente.gravando) return
        if (video) {
            if (lente.temLanterna) Chave(if (lanterna) R.drawable.ic_flash else R.drawable.ic_flash_desligado, if (lanterna) t("camLanternaLigada") else t("camLanternaDesligada"), lanterna) { lanterna = !lanterna; lente.lanterna(lanterna) }
            Chave(if (som) R.drawable.ic_microfone else R.drawable.ic_microfone_desligado, if (som) t("camSomLigado") else t("camSomDesligado"), false) { som = !som }
        } else {
            if (lente.flashes.isNotEmpty()) {
                val atual = flash.takeIf { it in lente.flashes } ?: Flash.DESLIGADO
                Chave(
                    when (atual) { Flash.DESLIGADO -> R.drawable.ic_flash_desligado; Flash.AUTOMATICO -> R.drawable.ic_flash_automatico; Flash.LIGADO -> R.drawable.ic_flash },
                    when (atual) { Flash.DESLIGADO -> t("camFlashDesligado"); Flash.AUTOMATICO -> t("camFlashAutomatico"); Flash.LIGADO -> t("camFlashLigado") }, atual != Flash.DESLIGADO,
                ) { flash = lente.flashes.let { it[(it.indexOf(atual) + 1) % it.size] }; lente.clarao(flash) }
            }
            Chave(R.drawable.ic_tempo, if (espera == 0) t("camTempoDesligado") else t("camTempo", "n" to espera), espera > 0, if (espera > 0) "$espera" else null) { espera = TEMPOS[(TEMPOS.indexOf(espera) + 1) % TEMPOS.size] }
        }
        if (!lente.luzes.isEmpty()) Chave(R.drawable.ic_luz, t("camLuz"), regulaLuz || lente.luz != 0) { regulaLuz = !regulaLuz }
        Chave(R.drawable.ic_grade, if (grade) t("camGradeLigada") else t("camGradeDesligada"), grade) { grade = !grade }
        if (!video) {
            val nome = FORMATOS_DA_FOTO[formato].first
            Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button) { formato = (formato + 1) % FORMATOS_DA_FOTO.size }.semantics(true) { contentDescription = t("camFormato", "f" to nome) }, Alignment.Center) {
                Text(nome, Modifier.border(1.5.dp, Color.White, RoundedCornerShape(6.dp)).padding(5.dp, 2.dp), style = MaterialTheme.typography.labelSmall, maxLines = 1, softWrap = false)
            }
        }
    }

    @Composable fun imagem(modifier: Modifier) = BoxWithConstraints(modifier.fillMaxSize(), Alignment.Center) {
        val r = if (video) 16f / 9 else FORMATOS_DA_FOTO[formato].second
        Box(Modifier.aspectRatio(if (maxWidth > maxHeight) r else 1 / r).clip(MaterialTheme.shapes.medium).clipToBounds()) {
            vista(Modifier.fillMaxSize())
            if (grade) Canvas(Modifier.fillMaxSize()) {
                for (i in 1..2) {
                    drawLine(Color(0x80FFFFFF), Offset(size.width * i / 3, 0f), Offset(size.width * i / 3, size.height), 1.dp.toPx())
                    drawLine(Color(0x80FFFFFF), Offset(0f, size.height * i / 3), Offset(size.width, size.height * i / 3), 1.dp.toPx())
                }
            }
            lente.foco?.let { p -> Canvas(Modifier.fillMaxSize()) { drawCircle(Color.White, 32.dp.toPx(), p, style = Stroke(1.5.dp.toPx())) } }
        }
        if (falta > 0) Text("$falta", Modifier.semantics { liveRegion = LiveRegionMode.Assertive }, style = MaterialTheme.typography.headlineSmall.copy(fontSize = MaterialTheme.typography.headlineSmall.fontSize * 4, lineHeight = MaterialTheme.typography.headlineSmall.lineHeight * 4))
        if (lente.falhou) Column(Modifier.background(Vidro, MaterialTheme.shapes.medium).padding(20.dp).widthIn(max = 320.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
            Text(t("camFalhou"), textAlign = TextAlign.Center)
            Pilula(t("tentarDeNovo"), icone = R.drawable.ic_recarregar) { escopo.launch { lente.abrir() } }
        } else if (!lente.pronta || tirando) CircularProgressIndicator(Modifier.semantics { contentDescription = t("camPreparando") }, Color.White)
        if (lente.gravando) Row(Modifier.align(Alignment.TopCenter).padding(top = 10.dp).background(Vidro, CircleShape).padding(14.dp, 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Box(Modifier.size(10.dp).clip(CircleShape).background(if (lente.pausada) Claro else Vermelho))
            Text("${minutos(lente.tempo)} / ${minutos(segundos * 1000L)}", style = MaterialTheme.typography.labelLarge)
        }
        Column(Modifier.align(Alignment.BottomCenter).padding(bottom = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            if (regulaLuz && !lente.luzes.isEmpty()) Row(Modifier.widthIn(max = 320.dp).padding(horizontal = 12.dp).background(Color(0xF0262626), CircleShape).padding(horizontal = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Icone(R.drawable.ic_luz, tamanho = 18.dp)
                Slider(
                    lente.luz.toFloat(), { lente.clarear(it.roundToInt()) }, Modifier.weight(1f).semantics { contentDescription = t("camLuz") }, valueRange = lente.luzes.first.toFloat()..lente.luzes.last.toFloat(),
                    colors = SliderDefaults.colors(Color.White, Color.White, inactiveTrackColor = Color(0x66FFFFFF)),
                )
            }
            if (lente.zooms.endInclusive > lente.zooms.start) Zooms(lente)
        }
    }

    @Composable fun modos() {
        if (!foto || !aceitaVideo || lente.gravando) return
        Row(Modifier.background(Color(0xFF1F1F1F), CircleShape)) {
            for ((v, nome) in listOf(false to t("camFoto"), true to t("video"))) Box(
                Modifier.heightIn(min = 48.dp).padding(4.dp).clip(CircleShape).background(if (v == video) Color.White else Color.Transparent)
                    .clickable(role = Role.Tab) { querVideo = v }.semantics { selected = v == video }.padding(horizontal = 18.dp, vertical = 9.dp), Alignment.Center,
            ) { Text(nome, color = if (v == video) Color.Black else Color.White, style = MaterialTheme.typography.labelLarge, maxLines = 1) }
        }
    }

    @Composable fun esquerda() {
        if (lente.gravando) Redondo(if (lente.pausada) R.drawable.ic_continuar else R.drawable.ic_pausar, if (lente.pausada) t("camContinuar") else t("camPausar")) { lente.pausar(!lente.pausada) }
        else Redondo(R.drawable.ic_fotos, t("camGaleria"), espacos != null, aoEscolher)
    }
    @Composable fun direita() {
        if (lente.temOutra && !lente.gravando) Redondo(R.drawable.ic_trocar_camera, t("camTrocar"), !tirando) { toque(); lanterna = false; lente.trocar() } else Spacer(Modifier.size(52.dp))
    }

    BoxWithConstraints(Modifier.fillMaxSize()) {
        if (maxWidth > maxHeight) Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.fillMaxHeight().verticalScroll(rememberScrollState()).padding(4.dp), Arrangement.Center, Alignment.CenterHorizontally) { topo() }
            imagem(Modifier.weight(1f))
            Column(Modifier.fillMaxHeight().verticalScroll(rememberScrollState()).padding(12.dp, 4.dp), Arrangement.spacedBy(14.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                modos(); direita(); Disparador(video, lente.gravando, lente.pronta && !tirando, ::disparar); esquerda()
            }
        } else Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) { topo() }
            imagem(Modifier.weight(1f))
            Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
                modos()
                Row(Modifier.widthIn(max = 420.dp).fillMaxWidth(), Arrangement.SpaceEvenly, Alignment.CenterVertically) { esquerda(); Disparador(video, lente.gravando, lente.pronta && !tirando, ::disparar); direita() }
            }
        }
    }
}

private fun minutos(ms: Long) = String.format(Locale.ROOT, "%d:%02d", ms / 60_000, ms / 1000 % 60)

/** Botão do alto. Ligado, fica na cor de destaque. */
@Composable
private fun Chave(@DrawableRes desenho: Int, descricao: String, ligada: Boolean, numero: String? = null, aoTocar: () -> Unit) = Box {
    BotaoIcone(desenho, descricao, cor = if (ligada) Destaque else Color.White, aoTocar = aoTocar)
    if (numero != null) Text(numero, Modifier.align(Alignment.BottomEnd).padding(end = 5.dp, bottom = 4.dp), Destaque, style = MaterialTheme.typography.labelSmall)
}

@Composable
private fun Redondo(@DrawableRes desenho: Int, descricao: String, ativo: Boolean = true, aoTocar: () -> Unit) =
    BotaoIcone(desenho, descricao, Modifier.size(52.dp).background(Color(0xFF2F2F2F), CircleShape), Color.White, ativo, aoTocar)

@Composable
private fun Disparador(video: Boolean, gravando: Boolean, ativo: Boolean, aoTocar: () -> Unit) {
    val nome = if (!video) t("camTirar") else if (gravando) t("camParar") else t("camGravar")
    val cor = (if (video) Vermelho else Color.White).copy(alpha = if (ativo) 1f else .4f)
    Box(Modifier.size(76.dp).clip(CircleShape).border(4.dp, Color.White, CircleShape).clickable(ativo, role = Role.Button, onClick = aoTocar).semantics { contentDescription = nome }, Alignment.Center) {
        Box(Modifier.size(if (gravando) 30.dp else 58.dp).clip(if (gravando) RoundedCornerShape(7.dp) else CircleShape).background(cor))
    }
}

/** 0,6×, 1×, 2× e 5×, o que a câmera tiver. O escolhido mostra o zoom exato, que também muda com dois dedos. */
@Composable
private fun Zooms(lente: Lente) {
    val (menor, maior) = lente.zooms.start to lente.zooms.endInclusive
    val opcoes = remember(menor, maior) { (listOfNotNull(menor.takeIf { it < .95f }) + listOf(1f, 2f, 5f).filter { it in menor..maior }).ifEmpty { listOf(menor) } }
    val perto = opcoes.lastOrNull { it <= lente.zoom + .05f } ?: opcoes.first()
    fun texto(v: Float) = NumberFormat.getInstance(Locale.forLanguageTag(Textos.idioma)).apply { maximumFractionDigits = 1 }.format(v)
    Row {
        for (z in opcoes) {
            val sou = z == perto
            Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button) { lente.ampliar(z) }.semantics(true) { contentDescription = t("camZoom", "n" to texto(z)); selected = sou }, Alignment.Center) {
                Box(Modifier.size(if (sou) 42.dp else 34.dp).background(Vidro, CircleShape), Alignment.Center) {
                    Text(if (sou) texto(lente.zoom) + "×" else texto(z), color = if (sou) Destaque else Color.White, style = MaterialTheme.typography.labelSmall, maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

// ---------- Conferir antes de usar ----------
@Composable
private fun Revisao(tomada: Tomada, espacos: List<Espaco>?, aoRepetir: () -> Unit, aoUsar: (Espaco) -> Unit) {
    BackHandler { aoRepetir() }
    val servem = espacos.orEmpty().filter { it.video == tomada.video }
    var escolhido by remember { mutableStateOf<String?>(null) }
    // O mais comum é a imagem de referência. Início e Fim só quando a pessoa quer.
    val onde = servem.firstOrNull { it.id == escolhido } ?: servem.firstOrNull { it.id.startsWith("ref:") } ?: servem.firstOrNull()

    @Composable fun previa(modifier: Modifier) = Box(modifier.fillMaxSize().padding(8.dp), Alignment.Center) { if (tomada.video) Filme(tomada) else Retrato(tomada) }
    @Composable fun escolhas() {
        if (servem.size < 2) return
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(t("camOnde"), color = Claro, style = MaterialTheme.typography.labelMedium)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) { for (e in servem) Ficha(nomeDe(e), e == onde) { escolhido = e.id } }
        }
    }
    @Composable fun botoes(largura: Dp) = FlowRow(Modifier.widthIn(max = largura), Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), Arrangement.spacedBy(10.dp)) {
        Pilula(t("camRepetir"), icone = R.drawable.ic_recarregar, aoTocar = aoRepetir)
        // Até a página responder, não se sabe onde a foto cabe.
        Pilula(if (espacos == null) t("camPreparando") else t("camUsar"), icone = R.drawable.ic_certo, destaque = true, ativo = onde != null) { onde?.let(aoUsar) }
    }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        if (maxWidth > maxHeight) Row(verticalAlignment = Alignment.CenterVertically) {
            previa(Modifier.weight(1f))
            Column(Modifier.width(240.dp).fillMaxHeight().verticalScroll(rememberScrollState()).padding(12.dp), Arrangement.spacedBy(18.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { escolhas(); botoes(240.dp) }
        } else Column(horizontalAlignment = Alignment.CenterHorizontally) {
            previa(Modifier.weight(1f))
            Column(Modifier.fillMaxWidth().padding(16.dp, 8.dp, 16.dp, 16.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) { escolhas(); botoes(420.dp) }
        }
    }
}

@Suppress("ProduceStateDoesNotAssignValue") // Engano do Lint: o valor é posto ali mesmo.
@Composable
private fun Retrato(tomada: Tomada) {
    val imagem by produceState<Bitmap?>(null, tomada) { value = withContext(Dispatchers.IO) { try { lerImagem(tomada.arquivo, 2048) } catch (_: IOException) { null } } }
    imagem?.let { Image(it.asImageBitmap(), t("camPrevia"), Modifier.fillMaxSize(), contentScale = ContentScale.Fit) } ?: CircularProgressIndicator(Modifier.semantics { contentDescription = t("camPreparando") }, Color.White)
}

@Composable
private fun Filme(tomada: Tomada) = AndroidView({ c ->
    VideoView(c).apply {
        setOnPreparedListener { it.isLooping = true; start() }
        setOnErrorListener { _, _, _ -> true } // sem a janela de erro do Android: o arquivo ainda pode servir ao PicsArt
        setVideoURI(Uri.fromFile(tomada.arquivo))
    }
}, Modifier.semantics { contentDescription = t("camPrevia") }, onRelease = { it.stopPlayback() })

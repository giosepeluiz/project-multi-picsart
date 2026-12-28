package com.giosepeluiz.multipicsart.tela

import android.animation.ValueAnimator
import android.graphics.ImageDecoder
import android.graphics.drawable.AnimatedImageDrawable
import android.widget.ImageView
import android.widget.Toast
import androidx.annotation.DrawableRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.imagem.DoApp
import com.giosepeluiz.multipicsart.imagem.Miniaturas
import com.giosepeluiz.multipicsart.texto.t
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource

val cinza @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val borda @Composable get() = MaterialTheme.colorScheme.outlineVariant

@Composable
fun Icone(@DrawableRes desenho: Int, descricao: String? = null, tamanho: Dp = 22.dp, cor: Color = LocalContentColor.current) = Icon(painterResource(desenho), descricao, Modifier.size(tamanho), cor)

/** Botão só com ícone, com área de toque de 48 dp e nome para o leitor de tela. */
@Composable
fun BotaoIcone(@DrawableRes desenho: Int, descricao: String, modifier: Modifier = Modifier, cor: Color = LocalContentColor.current, ativo: Boolean = true, aoTocar: () -> Unit) =
    IconButton(aoTocar, modifier.size(48.dp), ativo, IconButtonDefaults.iconButtonColors(contentColor = cor)) { Icon(painterResource(desenho), descricao, Modifier.size(22.dp)) }

@Composable
fun Pilula(texto: String, modifier: Modifier = Modifier, @DrawableRes icone: Int? = null, destaque: Boolean = false, perigo: Boolean = false, ativo: Boolean = true, aoTocar: () -> Unit) {
    val c = MaterialTheme.colorScheme
    val cores = when {
        destaque -> ButtonDefaults.buttonColors(c.primary, c.onPrimary)
        perigo -> ButtonDefaults.buttonColors(c.error, c.onError)
        else -> ButtonDefaults.buttonColors(c.surfaceVariant, c.onSurface)
    }
    Button(aoTocar, modifier.heightIn(min = 48.dp), ativo, CircleShape, cores, contentPadding = PaddingValues(horizontal = 18.dp, vertical = 10.dp)) {
        if (icone != null) { Icone(icone, tamanho = 20.dp); Spacer(Modifier.size(8.dp)) }
        Text(texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/** Opção que liga e desliga, em forma de ficha. */
@Composable
fun Ficha(texto: String, marcada: Boolean, modifier: Modifier = Modifier, ponto: Color? = null, aoTocar: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Surface(
        aoTocar, modifier.heightIn(min = 48.dp).padding(vertical = 4.dp).semantics { selected = marcada; role = Role.Button }, shape = CircleShape,
        color = if (marcada) c.onSurface else Color.Transparent, contentColor = if (marcada) c.surface else c.onSurface, border = BorderStroke(1.dp, if (marcada) c.onSurface else c.outline),
    ) {
        Row(Modifier.padding(horizontal = 14.dp, vertical = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            if (ponto != null) Box(Modifier.size(12.dp).clip(CircleShape).background(ponto))
            Text(texto, style = MaterialTheme.typography.labelLarge, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Uma escolha entre poucas, com as opções todas à vista. */
@Composable
fun <T> Escolha(opcoes: List<Pair<T, String>>, atual: T, modifier: Modifier = Modifier, aoEscolher: (T) -> Unit) =
    FlowRow(modifier, Arrangement.spacedBy(8.dp)) { opcoes.forEach { (v, nome) -> Ficha(nome, v == atual) { aoEscolher(v) } } }

@Composable
fun Campo(
    valor: String, aoMudar: (String) -> Unit, modifier: Modifier = Modifier, rotulo: String? = null, dica: String? = null, linhas: Int = 1, maximo: Int = 80,
    @DrawableRes icone: Int? = null, limpar: Boolean = false, acao: ImeAction = ImeAction.Done, aoConfirmar: (() -> Unit)? = null, erro: Boolean = false,
) {
    val foco = LocalFocusManager.current
    OutlinedTextField(
        valor, { s -> aoMudar(if (linhas == 1) s.replace('\n', ' ').take(maximo) else s.take(maximo)) }, modifier.fillMaxWidth(), singleLine = linhas == 1, minLines = linhas, isError = erro,
        label = rotulo?.let { { Text(it) } }, placeholder = dica?.let { { Text(it, color = cinza) } }, shape = MaterialTheme.shapes.small,
        leadingIcon = icone?.let { { Icone(it, cor = cinza) } },
        trailingIcon = if (limpar && valor.isNotEmpty()) { { BotaoIcone(R.drawable.ic_fechar, t("limparCampo")) { aoMudar("") } } } else null,
        keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = if (linhas == 1) acao else ImeAction.Default),
        keyboardActions = KeyboardActions(onDone = { foco.clearFocus(); aoConfirmar?.invoke() }, onSearch = { foco.clearFocus() }),
        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = MaterialTheme.colorScheme.secondary, focusedLabelColor = MaterialTheme.colorScheme.secondary, unfocusedBorderColor = borda, cursorColor = MaterialTheme.colorScheme.secondary),
    )
}

/** Quando a pessoa sai da caixa de texto. */
@Composable
fun Modifier.aoPerderFoco(f: () -> Unit): Modifier {
    var dentro by remember { mutableStateOf(false) }
    return onFocusChanged { if (dentro && !it.isFocused) f(); dentro = it.isFocused }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Cartao(modifier: Modifier = Modifier, marcado: Boolean = false, aoTocar: (() -> Unit)? = null, aoSegurar: Pair<String, () -> Unit>? = null, conteudo: @Composable ColumnScope.() -> Unit) {
    val c = MaterialTheme.colorScheme
    val linha = BorderStroke(if (marcado) 2.dp else 1.dp, if (marcado) c.primary else c.outlineVariant)
    if (aoSegurar != null) Surface(modifier.fillMaxWidth(), MaterialTheme.shapes.medium, c.surfaceContainer, border = linha) {
        Column(Modifier.combinedClickable(onLongClickLabel = aoSegurar.first, onLongClick = aoSegurar.second) { aoTocar?.invoke() }, content = conteudo)
    } else if (aoTocar == null) Surface(modifier.fillMaxWidth(), MaterialTheme.shapes.medium, c.surfaceContainer, border = linha) { Column(content = conteudo) }
    else Surface(aoTocar, modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium, color = c.surfaceContainer, border = linha) { Column(content = conteudo) }
}

@Composable
fun Titulo(texto: String, modifier: Modifier = Modifier) = Text(texto, modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)

@Composable
fun Explicacao(texto: String, modifier: Modifier = Modifier) = Text(texto, modifier, color = cinza, style = MaterialTheme.typography.bodySmall)

private const val SEGURAR = 900 // ms

/**
 * Só age depois de segurado: enche de `cor` enquanto o dedo está nele, e soltar antes desiste e explica.
 * O tempo é contado à parte do desenho, porque quem desliga as animações do Android continua tendo de segurar.
 * Leitor de tela e teclado não seguram: para eles, vale acionar duas vezes em seguida.
 */
@Composable
fun Modifier.segurar(cor: Color, aoConfirmar: () -> Unit): Modifier {
    val cheio = remember { Animatable(0f) }
    val escopo = rememberCoroutineScope()
    val toque = LocalHapticFeedback.current
    val contexto = LocalContext.current
    val acao by rememberUpdatedState(aoConfirmar)
    var armado by remember { mutableStateOf<TimeMark?>(null) }
    val segure = t("segure")
    val deNovo = t("deNovo")
    fun acionar(): Boolean {
        if (armado?.let { it.elapsedNow() < 5.seconds } == true) { armado = null; acao() } else { armado = TimeSource.Monotonic.markNow(); Toast.makeText(contexto, deNovo, Toast.LENGTH_SHORT).show() }
        return true
    }
    return drawBehind { drawRect(cor, size = Size(size.width * cheio.value, size.height)) }
        .onKeyEvent { if (it.type == KeyEventType.KeyUp && (it.key == Key.Enter || it.key == Key.DirectionCenter || it.key == Key.Spacebar)) acionar() else false }
        .focusable()
        .semantics { role = Role.Button; onClick(segure) { acionar() } }
        .pointerInput(Unit) {
            awaitEachGesture {
                awaitFirstDown()
                var feito = false
                val espera = escopo.launch {
                    launch { cheio.animateTo(1f, tween(SEGURAR, easing = LinearEasing)) }
                    delay(SEGURAR.toLong())
                    feito = true
                    toque.performHapticFeedback(HapticFeedbackType.LongPress)
                    acao()
                }
                val solto = waitForUpOrCancellation()
                espera.cancel()
                escopo.launch { cheio.animateTo(0f) }
                if (solto != null && !feito) Toast.makeText(contexto, segure, Toast.LENGTH_SHORT).show()
            }
        }
}

/** Botão de excluir, de segurar. */
@Composable
fun PilulaSegurar(texto: String, modifier: Modifier = Modifier, @DrawableRes icone: Int? = R.drawable.ic_excluir, aoConfirmar: () -> Unit) {
    val c = MaterialTheme.colorScheme
    Row(
        modifier.clip(CircleShape).background(c.surfaceVariant).segurar(c.error.copy(alpha = .35f), aoConfirmar).heightIn(min = 48.dp).padding(horizontal = 18.dp, vertical = 10.dp),
        Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
    ) {
        if (icone != null) Icone(icone, tamanho = 20.dp, cor = c.error)
        Text(texto, color = c.error, style = MaterialTheme.typography.labelLarge, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/** A lixeira do alto das telas de edição, de segurar. */
@Composable
fun IconeSegurar(descricao: String, aoConfirmar: () -> Unit) {
    val c = MaterialTheme.colorScheme.error
    Box(Modifier.size(48.dp).clip(CircleShape).segurar(c.copy(alpha = .35f), aoConfirmar), Alignment.Center) { Icone(R.drawable.ic_excluir, descricao, cor = c) }
}

/** Os itens de `perigo` são de segurar. */
data class Item(val texto: String, @DrawableRes val icone: Int? = null, val perigo: Boolean = false, val aoTocar: () -> Unit)

/** Botão de três pontos com o seu menu. */
@Composable
fun Menu(descricao: String, itens: List<Item>, modifier: Modifier = Modifier, @DrawableRes desenho: Int = R.drawable.ic_menu, cor: Color = LocalContentColor.current) {
    var aberto by remember { mutableStateOf(false) }
    Box(modifier) {
        BotaoIcone(desenho, descricao, cor = cor) { aberto = true }
        DropdownMenu(aberto, { aberto = false }, shape = MaterialTheme.shapes.medium, containerColor = MaterialTheme.colorScheme.surfaceContainerHigh) {
            for (i in itens) if (i.perigo) {
                val c = MaterialTheme.colorScheme.error
                Row(Modifier.fillMaxWidth().segurar(c.copy(alpha = .35f)) { aberto = false; i.aoTocar() }.heightIn(min = 48.dp).padding(horizontal = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                    if (i.icone != null) Icone(i.icone, cor = c)
                    Text(i.texto, color = c, style = MaterialTheme.typography.bodyLarge)
                }
            } else {
                val c = MaterialTheme.colorScheme.onSurface
                DropdownMenuItem({ Text(i.texto, color = c, style = MaterialTheme.typography.bodyLarge) }, { aberto = false; i.aoTocar() }, leadingIcon = i.icone?.let { { Icone(it, cor = c) } })
            }
        }
    }
}

/** Escolha entre muitas, numa lista que abre. */
@Composable
fun <T> Lista(rotulo: String, opcoes: List<Pair<T, String>>, atual: T, modifier: Modifier = Modifier, aoEscolher: (T) -> Unit) {
    var aberta by remember { mutableStateOf(false) }
    Column(modifier) {
        Explicacao(rotulo, Modifier.padding(start = 4.dp, bottom = 4.dp))
        Box {
            Surface({ aberta = true }, Modifier.fillMaxWidth().heightIn(min = 52.dp), shape = MaterialTheme.shapes.small, color = Color.Transparent, border = BorderStroke(1.dp, borda)) {
                Row(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Text(opcoes.firstOrNull { it.first == atual }?.second.orEmpty(), Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                    Icone(R.drawable.ic_abrir, cor = cinza)
                }
            }
            DropdownMenu(aberta, { aberta = false }, shape = MaterialTheme.shapes.medium, containerColor = MaterialTheme.colorScheme.surfaceContainerHigh) {
                for ((v, nome) in opcoes) DropdownMenuItem(
                    { Text(nome, style = MaterialTheme.typography.bodyLarge) }, { aberta = false; aoEscolher(v) },
                    trailingIcon = if (v == atual) { { Icone(R.drawable.ic_certo) } } else null,
                )
            }
        }
    }
}

@Composable
fun Confirmar(titulo: String, texto: String?, sim: String, aoFechar: () -> Unit, perigo: Boolean = true, meio: @Composable () -> Unit = {}, aoConfirmar: () -> Unit) = AlertDialog(
    aoFechar, { if (perigo) PilulaSegurar(sim, icone = null) { aoFechar(); aoConfirmar() } else TextButton({ aoFechar(); aoConfirmar() }) { Text(sim, color = MaterialTheme.colorScheme.onSurface) } },
    dismissButton = { TextButton(aoFechar) { Text(t("cancelar"), color = MaterialTheme.colorScheme.onSurface) } },
    title = { Text(titulo, style = MaterialTheme.typography.titleLarge) },
    text = { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { if (texto != null) Text(texto, style = MaterialTheme.typography.bodyMedium); meio() } },
    containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
)

/** Tela inteira por cima do site: seta de voltar, título e, em telas largas, conteúdo numa coluna confortável. */
@Composable
fun Pagina(titulo: String, aoVoltar: () -> Unit, acoes: @Composable RowScope.() -> Unit = {}, conteudo: @Composable ColumnScope.() -> Unit) =
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.windowInsetsPadding(WindowInsets.safeDrawing).imePadding(), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
                BotaoIcone(R.drawable.ic_voltar, t("voltar"), aoTocar = aoVoltar)
                Text(titulo, Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                acoes()
            }
            Column(Modifier.widthIn(max = 720.dp).weight(1f).fillMaxWidth(), content = conteudo)
        }
    }

/** Conteúdo de uma tela que rola, com espaço igual entre as partes. */
@Composable
fun Rolagem(espaco: Dp, conteudo: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp, 16.dp, 32.dp), Arrangement.spacedBy(espaco), content = conteudo)

/** Imagem pequena, com fundo neutro enquanto não chega. */
@Suppress("ProduceStateDoesNotAssignValue") // Engano do Lint: o valor é posto ali mesmo.
@Composable
fun Miniatura(origem: Any?, descricao: String?, modifier: Modifier = Modifier, lado: Int = 320, reserva: @Composable () -> Unit = {}) {
    val imagem by produceState(Miniaturas.pronta(origem), origem) { value = Miniaturas.buscar(origem, lado) }
    Box(modifier.background(MaterialTheme.colorScheme.surfaceVariant), Alignment.Center) {
        imagem?.let { Image(it.asImageBitmap(), descricao, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) } ?: reserva()
    }
}

/** A foto de exemplo de um bloco. As de movimento são minivídeos, que ficam parados para quem desligou as animações no sistema. */
@Suppress("ProduceStateDoesNotAssignValue") // Engano do Lint, como acima.
@Composable
fun Exemplo(origem: DoApp, modifier: Modifier, lado: Int) {
    val animado = origem.animado?.takeIf { ValueAnimator.areAnimatorsEnabled() } ?: return Miniatura(origem, null, modifier, lado)
    val video by produceState<Result<AnimatedImageDrawable>?>(null, animado) { value = withContext(Dispatchers.IO) { runCatching { ImageDecoder.decodeDrawable(ImageDecoder.createSource(origem.arquivos, animado)) as AnimatedImageDrawable } } }
    val v = video ?: return Box(modifier.background(MaterialTheme.colorScheme.surfaceVariant))
    val d = v.getOrNull() ?: return Miniatura(origem, null, modifier, lado)
    DisposableEffect(d) { d.start(); onDispose(d::stop) }
    AndroidView({ ImageView(it).apply { scaleType = ImageView.ScaleType.CENTER_CROP } }, modifier.clipToBounds()) { it.setImageDrawable(d) }
}

/** Foto de quem está na conta, ou o número dela, com o anel da cor da conta. */
@Composable
fun Avatar(conta: Long, foto: String?, ativo: Boolean, tamanho: Dp = 34.dp) {
    val cor = CoresDasContas[((conta - 1) % 5).toInt()]
    Miniatura(foto, null, Modifier.size(tamanho).border(if (ativo) 2.dp else 1.dp, cor, CircleShape).padding(3.dp).clip(CircleShape), 96) {
        Text("$conta", style = MaterialTheme.typography.labelMedium)
    }
}

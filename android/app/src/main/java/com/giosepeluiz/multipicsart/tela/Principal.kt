package com.giosepeluiz.multipicsart.tela

import android.view.View
import android.view.ViewGroup
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.movableContentOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.giosepeluiz.multipicsart.Andamento
import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.Tela
import com.giosepeluiz.multipicsart.dados.Conta
import com.giosepeluiz.multipicsart.dados.MAX_CONTAS
import com.giosepeluiz.multipicsart.sincronia.Fase
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.t
import com.giosepeluiz.multipicsart.web.Situacao
import kotlinx.coroutines.delay
import java.text.NumberFormat
import java.util.Locale

/** Largura em que o painel deixa de ser uma folha e fica sempre ao lado do site. */
private val LARGO = 840.dp
private val PAINEL = 380.dp
/** Abaixo disso o nome da conta esconderia as outras contas. */
private val ESTREITO = 360.dp
/** Altura de um celular deitado: a faixa de contas vai para a lateral. */
private val BAIXO = 480.dp

@Composable
fun MultiPicsArt(central: Central, area: View?, aoSair: () -> Unit) {
    val escolhas by central.preferencias.collectAsState()
    Tema(escolhas["tema"] ?: "sistema", escolhas["fonte"] ?: "medio") {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Box {
                Principal(central, area, aoSair)
                Telas(central)
                Recados(central)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Principal(central: Central, area: View?, aoSair: () -> Unit) {
    val ativa by central.ativa.collectAsState()
    // A página do site é uma só: muda de lugar quando o celular gira, sem recarregar.
    val site = remember(area) { movableContentOf { Lugar(central, area) } }
    BackHandler(central.pilha.isEmpty()) { central.fecharVideo?.invoke() ?: central.site?.voltar(ativa, aoSair) ?: aoSair() }
    BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Top))) {
        val largo = maxWidth >= LARGO
        val deitado = maxHeight < BAIXO
        val estreito = maxWidth < ESTREITO
        Row {
            if (deitado) { Trilho(central, largo); VerticalDivider(color = borda) }
            Column(Modifier.weight(1f)) {
                if (!deitado) { Faixa(central, largo, estreito, this@BoxWithConstraints.maxWidth); HorizontalDivider(color = borda) }
                Box(Modifier.weight(1f).fillMaxWidth().windowInsetsPadding(WindowInsets.systemBars.only(WindowInsetsSides.Bottom)).imePadding()) { site() }
            }
            if (largo) {
                VerticalDivider(color = borda)
                Painel(central, Modifier.width(PAINEL).fillMaxHeight().background(MaterialTheme.colorScheme.surfaceContainerLow).padding(top = 8.dp))
            }
        }
        if (!largo && central.painel != null) {
            val folha = rememberModalBottomSheetState(skipPartiallyExpanded = true)
            ModalBottomSheet({ central.painel = null }, sheetState = folha, containerColor = MaterialTheme.colorScheme.surfaceContainerLow, sheetMaxWidth = 720.dp) {
                Painel(central, Modifier.fillMaxWidth().fillMaxHeight(if (deitado) 1f else .92f))
            }
        }
    }
}

/** A página do PicsArt, com o carregamento ou o erro por cima. */
@Composable
private fun Lugar(central: Central, area: View?) {
    val ativa by central.ativa.collectAsState()
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        if (area != null) AndroidView({ (area.parent as? ViewGroup)?.removeView(area); area }, Modifier.fillMaxSize().clipToBounds())
        AnimatedVisibility(central.situacao[ativa] == Situacao.CARREGANDO || !central.pronta, enter = fadeIn(), exit = fadeOut(tween(350))) { Magia() }
        when (central.situacao[ativa]) {
            Situacao.ERRO -> Impedido(t("semPagina"), t("semPaginaDica"), t("tentarDeNovo"), R.drawable.ic_recarregar) { central.tentarDeNovo(ativa) }
            Situacao.ANTIGO -> Impedido(t("navegadorAntigo"), t("navegadorAntigoDica"), t("abrirLoja"), R.drawable.ic_baixar) { central.abrirLoja() }
            else -> {}
        }
    }
}

/** Carregamento: as mesmas estrelas e frases do PC. */
@Composable
private fun Magia() {
    val frases = remember(Textos.idioma) { t("carregando").split('|').shuffled() }
    var vez by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) { while (true) { delay(2600); vez++ } }
    val relogio by rememberInfiniteTransition(label = "estrelas").animateFloat(0f, 1f, infiniteRepeatable(tween(1800, easing = LinearEasing), RepeatMode.Reverse), "brilho")
    Column(Modifier.fillMaxSize().background(Color(0xF2101010)).padding(32.dp), Arrangement.spacedBy(20.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        androidx.compose.foundation.Canvas(Modifier.size(96.dp)) {
            fun estrela(x: Float, y: Float, z: Float, cor: Color) {
                val u = size.width / 96f
                val d = z * .14f
                val p = Path().apply {
                    moveTo(x, y - z); quadraticTo(x + d, y - d, x + z, y); quadraticTo(x + d, y + d, x, y + z); quadraticTo(x - d, y + d, x - z, y); quadraticTo(x - d, y - d, x, y - z); close()
                    transform(androidx.compose.ui.graphics.Matrix().apply { scale(u, u) })
                }
                drawPath(p, cor)
            }
            estrela(40f, 54f, 30f + 3f * relogio, Destaque)
            estrela(74f, 24f, 16f - 4f * relogio, Color(0xFF42C6FF))
            estrela(78f, 74f, 7f + 4f * relogio, Color(0xFF24C7C2))
        }
        Text(frases[vez % frases.size], color = Color.White, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
    }
}

@Composable
private fun Impedido(titulo: String, dica: String, botao: String, icone: Int, aoTocar: () -> Unit) = Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
    Column(Modifier.verticalScroll(rememberScrollState()).padding(32.dp), Arrangement.spacedBy(14.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Text(titulo, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        Text(dica, color = cinza, textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 420.dp))
        Pilula(botao, icone = icone, destaque = true, aoTocar = aoTocar)
    }
}

// ---------- Contas ----------
fun creditosDe(c: Conta): String? = c.creditos?.let { t("creditos", "n" to NumberFormat.getIntegerInstance(Locale.forLanguageTag(Textos.idioma)).format(it)) }

@Composable
private fun acoesDoTopo(central: Central, largo: Boolean): List<Item> {
    val ativa by central.ativa.collectAsState()
    return buildList {
        if (!largo) add(Item(t("painel"), R.drawable.ic_prompts) { central.painel = central.aba })
        add(Item(t("recarregar"), R.drawable.ic_recarregar) { central.site?.recarregar(ativa) })
        add(Item(t("configuracoes"), R.drawable.ic_configuracoes) { central.abrir(Tela.Configuracoes) })
        add(Item(t("sobre"), R.drawable.ic_info) { central.abrir(Tela.Sobre) })
    }
}

/** Só aparece com um PC conectado e a sincronização ligada. Tocar sincroniza na hora. */
@Composable
private fun BotaoDeSincronia(central: Central) {
    val e by central.sincronia.estado.collectAsState()
    if (e.pc == null || !e.ligada) return
    IconButton(central::sincronizarAgora, Modifier.size(48.dp).semantics { contentDescription = "${t("sincronizarAgora")}. ${textoDaSincronia(e)}" }, e.fase != Fase.ANDANDO) { SinalDeSincronia(e) }
}

/** Em pé: contas no alto. A da frente mostra nome e créditos; as outras, só a foto. */
@Composable
private fun Faixa(central: Central, largo: Boolean, estreito: Boolean, largura: Dp) {
    val contas by central.contas.collectAsState()
    val ativa by central.ativa.collectAsState()
    val acoes = acoesDoTopo(central, largo)
    // O nome cede lugar aos botões, sem empurrar a conta ao lado para fora.
    val e by central.sincronia.estado.collectAsState()
    val botoes = 3 + (if (e.pc != null && e.ligada) 1 else 0) + (if (contas.size > 1) 1 else 0)
    val nome = (largura - 92.dp - 48.dp * botoes).coerceIn(64.dp, 150.dp)
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(start = 8.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), Arrangement.spacedBy(2.dp), Alignment.CenterVertically) {
            for (c in contas) BotaoDeConta(central, c, c.id == ativa, largo || c.id == ativa && !(estreito && contas.size > 1), nome)
            if (contas.size < MAX_CONTAS) BotaoIcone(R.drawable.ic_adicionar_conta, t("adicionar"), cor = cinza) { central.adicionarConta() }
        }
        BotaoDeSincronia(central)
        BotaoIcone(R.drawable.ic_camera, t("camera")) { central.abrirCamera() }
        if (!largo) BotaoIcone(R.drawable.ic_prompts, t("painel")) { central.painel = central.aba }
        Menu(t("maisOpcoes"), if (largo) acoes else acoes.drop(1))
    }
}

/** Deitado: contas na lateral, para sobrar altura para o site. */
@Composable
private fun Trilho(central: Central, largo: Boolean) {
    val contas by central.contas.collectAsState()
    val ativa by central.ativa.collectAsState()
    val acoes = acoesDoTopo(central, largo)
    Column(Modifier.width(60.dp).fillMaxHeight().windowInsetsPadding(WindowInsets.systemBars.only(WindowInsetsSides.Bottom)), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally) {
            for (c in contas) BotaoDeConta(central, c, c.id == ativa, false)
            if (contas.size < MAX_CONTAS) BotaoIcone(R.drawable.ic_adicionar_conta, t("adicionar"), cor = cinza) { central.adicionarConta() }
        }
        BotaoDeSincronia(central)
        BotaoIcone(R.drawable.ic_camera, t("camera")) { central.abrirCamera() }
        if (!largo) BotaoIcone(R.drawable.ic_prompts, t("painel")) { central.painel = central.aba }
        Menu(t("maisOpcoes"), if (largo) acoes else acoes.drop(1))
    }
}

@Composable
private fun BotaoDeConta(central: Central, c: Conta, ativo: Boolean, comNome: Boolean, largura: Dp = 150.dp) {
    val nome = central.nomeDe(c)
    val a = central.andamentos[c.id] ?: Andamento()
    val creditos = creditosDe(c)
    val estado = if (a.pronta) t("geracao_pronta") else if (a.andando) t("geracao_andando") else null
    Row(
        Modifier.clip(CircleShape).then(if (ativo && comNome) Modifier.background(MaterialTheme.colorScheme.surfaceVariant) else Modifier)
            .clickable(remember { MutableInteractionSource() }, androidx.compose.material3.ripple()) { if (!ativo) central.trocar(c.id) else central.abrir(Tela.Configuracoes) }
            .semantics { contentDescription = listOfNotNull(nome, creditos, estado).joinToString(", "); selected = ativo }.padding(if (comNome) 5.dp else 7.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        Box {
            Avatar(c.id, c.foto, ativo, if (comNome) 38.dp else 34.dp)
            if (a.andando) CircularProgressIndicator(Modifier.size(if (comNome) 38.dp else 34.dp), Destaque, 2.5.dp)
            if (a.pronta) Box(Modifier.align(Alignment.TopEnd).size(12.dp).clip(CircleShape).background(Color(0xFF24C7C2)))
        }
        if (comNome) Column(Modifier.widthIn(max = largura).padding(end = 10.dp)) {
            Text(nome, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (creditos != null) Text(creditos, color = cinza, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

// ---------- Recados ----------
@Composable
private fun Recados(central: Central) {
    val lugar = remember { SnackbarHostState() }
    val r = central.recado
    LaunchedEffect(r) {
        if (r == null) return@LaunchedEffect
        val fim = lugar.showSnackbar(r.texto, r.acao, duration = if (r.acao != null || r.erro) SnackbarDuration.Long else SnackbarDuration.Short)
        if (fim == SnackbarResult.ActionPerformed) r.aoTocar()
        central.recadoVisto(r)
    }
    BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing), Alignment.BottomCenter) {
        // Com o painel ao lado, o aviso fica no meio do site e não em cima da lista.
        SnackbarHost(lugar, Modifier.padding(end = if (maxWidth >= LARGO && central.pilha.isEmpty()) PAINEL else 0.dp)) { Snackbar(it, shape = MaterialTheme.shapes.medium, containerColor = MaterialTheme.colorScheme.surfaceContainerHighest, contentColor = MaterialTheme.colorScheme.onSurface, actionColor = MaterialTheme.colorScheme.secondary) }
    }
}

/** Telas por cima do site. A página continua viva embaixo. */
@Composable
private fun Telas(central: Central) {
    val tela = central.pilha.lastOrNull() ?: return
    BackHandler { central.fechar() }
    // Toques não passam para o site.
    Box(Modifier.fillMaxSize().clickable(remember { MutableInteractionSource() }, null) {}) {
        when (tela) {
            Tela.Configuracoes -> Configuracoes(central)
            Tela.Sobre -> Sobre(central)
            Tela.Licencas -> Licencas(central)
            Tela.ConectarPc -> ConectarPc(central)
            Tela.Camera -> Camera(central)
            is Tela.EditarPrompt -> EditarPrompt(central, tela.prompt, tela.config)
            is Tela.UsarPrompt -> UsarPrompt(central, tela.prompt)
            is Tela.EditarPerfil -> EditarPerfil(central, tela.perfil)
            is Tela.EditarBloco -> EditarBloco(central, tela.bloco)
            is Tela.EditarEtiqueta -> EditarEtiqueta(central, tela.etiqueta, tela.foto)
            is Tela.Visor -> Visor(tela.imagens) { central.fechar() }
        }
    }
}

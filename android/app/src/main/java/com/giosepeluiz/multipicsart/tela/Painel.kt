package com.giosepeluiz.multipicsart.tela

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.Recado
import com.giosepeluiz.multipicsart.Tela
import com.giosepeluiz.multipicsart.dados.BlocoLinha
import com.giosepeluiz.multipicsart.dados.Etiqueta
import com.giosepeluiz.multipicsart.dados.Feito
import com.giosepeluiz.multipicsart.dados.FotoMarcada
import com.giosepeluiz.multipicsart.dados.GRUPOS
import com.giosepeluiz.multipicsart.dados.MODOS
import com.giosepeluiz.multipicsart.dados.NOME_PERFIL
import com.giosepeluiz.multipicsart.dados.Perfil
import com.giosepeluiz.multipicsart.dados.Prompt
import com.giosepeluiz.multipicsart.dados.TITULO
import com.giosepeluiz.multipicsart.dados.Tipo
import com.giosepeluiz.multipicsart.dados.cortar
import com.giosepeluiz.multipicsart.imagem.DoApp
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.lerCampos
import com.giosepeluiz.multipicsart.texto.t
import com.giosepeluiz.multipicsart.texto.BlocoCompleto
import com.giosepeluiz.multipicsart.texto.conflitos
import com.giosepeluiz.multipicsart.texto.escolhidos
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.Collator
import java.text.DateFormat
import java.text.Normalizer
import java.util.Date
import java.util.Locale

enum class Aba(val chave: String, @DrawableRes val icone: Int) {
    PROMPTS("prompts", R.drawable.ic_prompts), BLOCOS("blocos", R.drawable.ic_blocos), PERFIS("perfis", R.drawable.ic_perfis),
    FOTOS("fotos", R.drawable.ic_fotos), HISTORICO("historico", R.drawable.ic_historico),
}

private val margem = PaddingValues(16.dp, 12.dp, 16.dp, 32.dp)
fun quando(em: Long): String = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT, Locale.forLanguageTag(Textos.idioma)).format(Date(em))
private val acentos = Regex("\\p{M}+")
private fun String.semCaixa() = Normalizer.normalize(this, Normalizer.Form.NFD).replace(acentos, "").lowercase(Locale.ROOT)

/** Prompts, blocos, perfis, fotos e histórico da conta em uso. */
@Composable
fun Painel(central: Central, modifier: Modifier = Modifier) = Column(modifier) {
    val conta by central.ativa.collectAsState()
    ScrollableTabRow(
        central.aba.ordinal, edgePadding = 8.dp, containerColor = Color.Transparent, divider = {},
        indicator = { TabRowDefaults.SecondaryIndicator(Modifier.tabIndicatorOffset(it[central.aba.ordinal]), color = Destaque) },
    ) {
        for (a in Aba.entries) {
            val cor = if (a == central.aba) MaterialTheme.colorScheme.onSurface else cinza
            Tab(a == central.aba, { central.aba = a; if (central.painel != null) central.painel = a }, Modifier.heightIn(min = 52.dp)) {
                Row(Modifier.padding(horizontal = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Icone(a.icone, tamanho = 20.dp, cor = cor)
                    Text(t(a.chave), color = cor, style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
    key(conta) {
        Box(Modifier.weight(1f).navigationBarsPadding()) {
            when (central.aba) {
                Aba.PROMPTS -> Prompts(central)
                Aba.BLOCOS -> Blocos(central)
                Aba.PERFIS -> Perfis(central)
                Aba.FOTOS -> Fotos(central)
                Aba.HISTORICO -> Historico(central, conta)
            }
        }
    }
}

@Composable
private fun Busca(valor: String, aoMudar: (String) -> Unit, modifier: Modifier = Modifier) = Campo(valor, aoMudar, modifier, dica = t("buscar"), icone = R.drawable.ic_buscar, limpar = true, acao = ImeAction.Search)

private fun LazyListScope.vazio(texto: String) = item { Text(texto, Modifier.fillMaxWidth().padding(24.dp), cinza, textAlign = TextAlign.Center) }

/** Ordenar, duplicar, copiar para outra conta e excluir, com Desfazer. */
@Composable
private fun acoesDoItem(central: Central, tipo: Tipo, id: Long, nome: String, ids: List<Long>, repor: suspend (Long) -> Unit, duplicar: suspend (Long) -> Unit, editar: () -> Unit): List<Item> {
    val conta by central.ativa.collectAsState()
    val contas by central.contas.collectAsState()
    val i = ids.indexOf(id)
    fun mover(para: Int) = central.fazer { central.biblioteca.ordenar(conta, tipo, ids.toMutableList().apply { removeAt(i); add(para, id) }) }
    return buildList {
        add(Item(t("editar"), R.drawable.ic_editar, aoTocar = editar))
        add(Item(t("duplicar"), R.drawable.ic_duplicar) { central.fazer { duplicar(conta) } })
        if (i > 0) add(Item(t("subir"), R.drawable.ic_subir) { mover(i - 1) })
        if (i >= 0 && i < ids.lastIndex) add(Item(t("descer"), R.drawable.ic_descer) { mover(i + 1) })
        for (c in contas) if (c.id != conta) add(Item(t("copiarParaConta", "nome" to central.nomeDe(c)), R.drawable.ic_adicionar_conta) {
            central.fazer { central.biblioteca.copiarItem(conta, tipo, id, c.id); central.recado("copiadoPara", "nome" to central.nomeDe(c)) }
        })
        add(Item(t("excluir"), R.drawable.ic_excluir, perigo = true) {
            central.fazer {
                central.biblioteca.excluir(conta, tipo, id)
                central.recado(Recado(t("excluido", "nome" to nome), acao = t("desfazer")) { central.fazer { repor(conta) } })
            }
        })
    }
}

// ---------- Prompts ----------
@Composable
private fun Prompts(central: Central) {
    val todos by central.prompts.collectAsState()
    val perfis by central.perfis.collectAsState()
    val ultima by central.ultima.collectAsState()
    var busca by rememberSaveable { mutableStateOf("") }
    var categoria by rememberSaveable { mutableStateOf<String?>(null) }
    val categorias = todos.mapNotNull { it.categoria }.distinct().sortedWith(Collator.getInstance(Locale.forLanguageTag(Textos.idioma)))
    val qual = categoria.takeIf { it in categorias }
    val lista = todos.filter { p -> (qual == null || p.categoria == qual) && (busca.isBlank() || busca.trim().semCaixa() in "${p.titulo} ${p.texto} ${p.categoria.orEmpty()}".semCaixa()) }
    LazyColumn(contentPadding = margem, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Busca(busca, { busca = it }) }
        if (categorias.isNotEmpty()) item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item { Ficha(t("todas"), qual == null) { categoria = null } }
                items(categorias) { c -> Ficha(c, c == qual) { categoria = if (c == qual) null else c } }
            }
        }
        item {
            Pilula(t("novoPrompt"), Modifier.fillMaxWidth(), R.drawable.ic_adicionar_conta) {
                val u = ultima?.takeIf { it.config.modo in MODOS }
                val igual = u?.let { x -> perfis.firstOrNull { it.config == x.config } }
                val texto = u?.texto.orEmpty()
                central.abrir(Tela.EditarPrompt(Prompt(null, texto.replace(Regex("\\s+"), " ").trim().cortar(40), texto, igual?.id), u?.config?.takeIf { igual == null }))
            }
        }
        if (lista.isEmpty()) vazio(t(if (todos.isEmpty()) "vazioPrompts" else "vazioBusca"))
        items(lista, { it.id!! }) { p -> CartaoDePrompt(central, p, perfis.firstOrNull { it.id == p.perfilId }?.nome, todos, ultima?.texto?.isNotBlank() == true) }
    }
}

@Composable
private fun CartaoDePrompt(central: Central, p: Prompt, perfil: String?, todos: List<Prompt>, temTexto: Boolean) {
    val conta by central.ativa.collectAsState()
    val acoes = acoesDoItem(
        central, Tipo.PROMPTS, p.id!!, p.titulo, todos.map { it.id!! },
        repor = { central.biblioteca.salvarPrompt(it, p.copy(id = null)) },
        duplicar = { central.biblioteca.salvarPrompt(it, p.copy(id = null, titulo = t("copia", "nome" to p.titulo).cortar(TITULO), favorito = false)) },
    ) { central.abrir(Tela.EditarPrompt(p)) }
    Cartao(aoTocar = { if (lerCampos(p.texto).campos.isEmpty() && !temTexto) central.usarPrompt(p, p.texto, emptyMap(), false) else central.abrir(Tela.UsarPrompt(p)) }) {
        Row(Modifier.padding(start = 16.dp, top = 6.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(p.titulo, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
            BotaoIcone(R.drawable.ic_estrela, t(if (p.favorito) "desfavoritar" else "favoritar"), cor = if (p.favorito) MaterialTheme.colorScheme.primary else cinza) {
                central.fazer { central.biblioteca.salvarPrompt(conta, p.copy(favorito = !p.favorito)) }
            }
            Menu(t("opcoesDe", "nome" to p.titulo), acoes, cor = cinza)
        }
        Text(comCampos(p.texto), Modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp), cinza, style = MaterialTheme.typography.bodySmall, maxLines = 3, overflow = TextOverflow.Ellipsis)
        listOfNotNull(perfil, p.categoria).takeIf { it.isNotEmpty() }?.let { Explicacao(it.joinToString(" · "), Modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp)) }
    }
}

/** Texto com os campos realçados. */
@Composable
fun comCampos(texto: String) = buildAnnotatedString {
    var i = 0
    val cor = MaterialTheme.colorScheme.secondary
    for (p in lerCampos(texto).partes) {
        append(texto.substring(i, p.ini))
        withStyle(SpanStyle(cor, fontWeight = FontWeight.SemiBold)) { append(texto.substring(p.ini, p.fim)) }
        i = p.fim
    }
    append(texto.substring(i))
}

// ---------- Blocos ----------
private val aLinhaInteira: LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }

@Composable
private fun Blocos(central: Central) {
    val blocos by central.blocos.collectAsState()
    val ultima by central.ultima.collectAsState()
    val preferencias by central.preferencias.collectAsState()
    var editando by rememberSaveable { mutableStateOf(false) }
    var busca by rememberSaveable { mutableStateOf("") }
    var ampliado by remember { mutableStateOf<BlocoLinha?>(null) }
    val imagens = (preferencias["blocosImagens"] ?: central.escolha("blocosImagens")) == "sim"
    val video = ultima?.config?.modo == "video"
    // No modo Áudio o app não acompanha o texto: nenhum bloco aparece marcado.
    val texto = ultima?.takeIf { it.config.modo in MODOS }?.texto.orEmpty()
    val completos = remember(blocos) { blocos.associate { it.id to central.completo(it) } }
    val usados = remember(completos, texto) { escolhidos(texto, completos.values.toList()) }
    val marcados = usados.map { it.id }.toSet()
    /** O que vai para o prompt no modo em que o site está. */
    fun textoDe(b: BlocoLinha) = completos[b.id]?.video?.takeIf { video } ?: b.texto
    val achados = blocos.filter { b -> busca.isBlank() || listOf(t("grupo_${b.grupo}"), b.nome, textoDe(b)).any { busca.trim().semCaixa() in it.semCaixa() } }
    fun tocar(b: BlocoLinha) = if (editando) central.abrir(Tela.EditarBloco(b)) else central.usarBlocos(listOf(b.id))
    ampliado?.let { b -> central.miniatura(b)?.let { BlocoAmpliado(it, b, textoDe(b), b.id in marcados, { ampliado = null }) { central.usarBlocos(listOf(b.id)) } } }
    // Com a letra maior, cada bloco ganha espaço para o nome.
    val largura = 104.dp * LocalDensity.current.fontScale.coerceIn(1f, 1.5f)
    Column {
        LazyVerticalGrid(GridCells.Adaptive(largura), Modifier.weight(1f, false), contentPadding = margem, horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item(span = aLinhaInteira) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Explicacao(t(if (editando) "blocosEditarDica" else "blocosDica"), Modifier.weight(1f).padding(end = 8.dp))
                    if (editando) Pilula(t("concluir"), destaque = true) { editando = false } else BotaoIcone(R.drawable.ic_editar, t("editar")) { editando = true }
                }
            }
            item(span = aLinhaInteira) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Busca(busca, { busca = it }, Modifier.weight(1f))
                    Modo(R.drawable.ic_ver_miniaturas, t("verMiniaturas"), imagens) { central.preferir("blocosImagens", "sim") }
                    Modo(R.drawable.ic_ver_nomes, t("verNomes"), !imagens) { central.preferir("blocosImagens", "nao") }
                }
            }
            if (achados.isEmpty()) item(span = aLinhaInteira) { Text(t(if (blocos.isEmpty()) "vazioBlocos" else "vazioBusca"), Modifier.fillMaxWidth().padding(24.dp), cinza, textAlign = TextAlign.Center) }
            for (g in if (video) GRUPOS.sortedBy { it != "movimento" } else GRUPOS) {
                val doGrupo = achados.filter { it.grupo == g }
                if (doGrupo.isEmpty()) continue
                item(span = aLinhaInteira) { Titulo(t("grupo_$g")) }
                if (imagens) items(doGrupo, { it.id }) { b -> CartaoDeBloco(central, b, !editando && b.id in marcados, { ampliado = b }) { tocar(b) } }
                else item(span = aLinhaInteira) { FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { doGrupo.forEach { b -> Ficha(b.nome, !editando && b.id in marcados) { tocar(b) } } } }
            }
            item(span = aLinhaInteira) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Pilula(t("blocoNovo"), icone = R.drawable.ic_adicionar_conta) { central.abrir(Tela.EditarBloco(BlocoLinha(0, "estilo", "", ""))) }
                    if (editando) Pilula(t("blocosRepor"), icone = R.drawable.ic_recomecar) { central.fazer { central.biblioteca.reporBlocos() } }
                }
            }
        }
        if (!editando && usados.isNotEmpty()) Escolhidos(central, usados, blocos.associateBy { it.id }, imagens)
    }
}

/** Embaixo, sempre à vista: quantos blocos estão no prompt, quais são e quais não combinam. */
@Composable
private fun Escolhidos(central: Central, usados: List<BlocoCompleto>, linhas: Map<Long, BlocoLinha>, imagens: Boolean) {
    var aberta by rememberSaveable { mutableStateOf(false) }
    val brigas = conflitos(usados)
    val naBriga = brigas.values.flatten().map { it.id }.toSet()
    fun nome(b: BlocoCompleto) = linhas[b.id]?.nome.orEmpty()
    val maximo = LocalConfiguration.current.screenHeightDp.dp / 2
    Surface(color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.fillMaxWidth().padding(16.dp, 10.dp), Arrangement.spacedBy(10.dp)) {
            // Em tela baixa é esta parte que rola: o contador fica sempre à vista.
            if (aberta || brigas.isNotEmpty()) Column(Modifier.weight(1f, false).heightIn(max = maximo).verticalScroll(rememberScrollState()), Arrangement.spacedBy(10.dp)) {
                for ((tipo, l) in brigas) Alerta(t("blocosConflito", "nomes" to juntarNomes(l.map(::nome)), "tipo" to t("tipo_$tipo").ifEmpty { t("grupo_$tipo") })) {
                    Pilula(t("ficarSoCom", "nome" to nome(l.last()))) { central.usarBlocos(l.dropLast(1).map { it.id }, tirar = true) }
                }
                if (aberta) {
                    for (b in usados) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                        if (imagens) linhas[b.id]?.let(central::miniatura)?.let { Exemplo(it, Modifier.size(56.dp, 42.dp).clip(MaterialTheme.shapes.small), 240) }
                        Column(Modifier.weight(1f)) {
                            Text(nome(b), style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Explicacao(t("grupo_${b.grupo}"))
                        }
                        if (b.id in naBriga) Icone(R.drawable.ic_alerta, cor = corDeAlerta())
                        BotaoIcone(R.drawable.ic_fechar, t("blocoTirarNome", "nome" to nome(b))) { central.usarBlocos(listOf(b.id), tirar = true) }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Explicacao(t("blocosUnidos"), Modifier.weight(1f).padding(end = 8.dp))
                        Pilula(t("blocosTirarTodos")) { central.usarBlocos(usados.map { it.id }, tirar = true) }
                    }
                }
            }
            Cartao(aoTocar = { aberta = !aberta }) {
                Row(Modifier.heightIn(min = 48.dp).padding(horizontal = 14.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                    Icone(R.drawable.ic_blocos)
                    Text(t(if (usados.size > 1) "blocosEscolhidos" else "blocoEscolhido", "n" to usados.size), Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                    Box(Modifier.rotate(if (aberta) 180f else 0f)) { Icone(R.drawable.ic_acima) }
                }
            }
        }
    }
}

/** Um aviso que também é lido em voz alta quando aparece. */
@Composable
private fun Alerta(texto: String, acao: @Composable () -> Unit) = Row(
    Modifier.fillMaxWidth().background(corDeAlerta().copy(alpha = .14f), MaterialTheme.shapes.medium).padding(12.dp, 10.dp), Arrangement.spacedBy(10.dp),
) {
    Icone(R.drawable.ic_alerta, cor = corDeAlerta())
    Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) {
        Text(texto, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyMedium)
        acao()
    }
}
private fun juntarNomes(nomes: List<String>) = android.icu.text.ListFormatter.getInstance(Locale.forLanguageTag(Textos.idioma)).format(nomes)

/** Miniaturas ou só os nomes, como num explorador de arquivos. */
@Composable
private fun Modo(@DrawableRes desenho: Int, nome: String, ligado: Boolean, aoTocar: () -> Unit) = MaterialTheme.colorScheme.let { c ->
    BotaoIcone(desenho, nome, Modifier.semantics { selected = ligado }.background(if (ligado) c.primary else c.surfaceVariant, MaterialTheme.shapes.small), if (ligado) c.onPrimary else c.onSurface, aoTocar = aoTocar)
}

/** Foto de exemplo e nome. O bloco da pessoa mostra o próprio texto no lugar da foto. */
@Composable
private fun CartaoDeBloco(central: Central, b: BlocoLinha, marcado: Boolean, aoAmpliar: () -> Unit, aoTocar: () -> Unit) {
    val exemplo = central.miniatura(b)
    Cartao(Modifier.semantics { selected = marcado }, marcado, aoTocar, if (exemplo != null) t("ampliar") to aoAmpliar else null) {
        if (exemplo != null) Exemplo(exemplo, Modifier.fillMaxWidth().aspectRatio(4f / 3), 240)
        else Text(b.texto, Modifier.fillMaxWidth().aspectRatio(4f / 3).padding(8.dp).clearAndSetSemantics {}, cinza, style = MaterialTheme.typography.bodySmall, overflow = TextOverflow.Ellipsis)
        // "Plano-sequência" quebra depois do hífen, e não no meio da palavra.
        Text(b.nome.replace("-", "-\u200B"), Modifier.padding(8.dp, 6.dp), style = MaterialTheme.typography.labelMedium, minLines = 2, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/** A foto grande, com o texto inteiro que vai para o prompt. Abre ao segurar a miniatura. */
@Composable
private fun BlocoAmpliado(exemplo: DoApp, b: BlocoLinha, texto: String, usado: Boolean, aoFechar: () -> Unit, aoUsar: () -> Unit) = Dialog(aoFechar, DialogProperties(usePlatformDefaultWidth = false)) {
    // Deitado, a largura segue a altura: a foto inteira cabe na tela.
    val lado = LocalConfiguration.current.screenHeightDp.dp
    Surface(Modifier.padding(16.dp).widthIn(max = min(560.dp, lado)), MaterialTheme.shapes.large, MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            Box {
                Exemplo(exemplo.copy(grande = true), Modifier.fillMaxWidth().aspectRatio(4f / 3), 600)
                BotaoIcone(R.drawable.ic_fechar, t("fechar"), Modifier.align(Alignment.TopEnd).padding(4.dp).background(Color.Black.copy(alpha = .6f), CircleShape), Color.White, aoTocar = aoFechar)
            }
            Column(Modifier.padding(16.dp), Arrangement.spacedBy(8.dp)) {
                Titulo(b.nome)
                Explicacao(t("grupo_${b.grupo}"))
                Text(texto, style = MaterialTheme.typography.bodyMedium)
                Pilula(t(if (usado) "blocoTirar" else "blocoPor"), Modifier.fillMaxWidth(), destaque = true) { aoFechar(); aoUsar() }
            }
        }
    }
}

// ---------- Perfis ----------
@Composable
private fun Perfis(central: Central) {
    val conta by central.ativa.collectAsState()
    val perfis by central.perfis.collectAsState()
    val ultima by central.ultima.collectAsState()
    val inicio by central.inicio.collectAsState()
    LazyColumn(contentPadding = margem, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Pilula(t("salvarAtual"), Modifier.fillMaxWidth(), R.drawable.ic_salvar_atual) { central.novoPerfil() } }
        if (perfis.isEmpty()) vazio(t("vazioPerfis"))
        items(perfis, { it.id!! }) { p ->
            val acoes = acoesDoItem(
                central, Tipo.PERFIS, p.id!!, p.nome, perfis.map { it.id!! },
                repor = { central.biblioteca.salvarPerfil(it, p.copy(id = null)) },
                duplicar = { central.biblioteca.salvarPerfil(it, p.copy(id = null, nome = t("copia", "nome" to p.nome).cortar(NOME_PERFIL))) },
            ) { central.abrir(Tela.EditarPerfil(p)) }
            Cartao(marcado = p.id == ultima?.perfilId, aoTocar = { central.usarPerfil(p) }) {
                Row(Modifier.padding(start = 16.dp, top = 8.dp, end = 4.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                        Text(p.nome, style = MaterialTheme.typography.titleSmall)
                        Explicacao(p.config.resumo())
                    }
                    Menu(t("opcoesDe", "nome" to p.nome), acoes, cor = cinza)
                }
            }
        }
        if (perfis.isNotEmpty()) item {
            Lista(t("aoAbrir"), listOf<Pair<Long?, String>>(null to t("ultimaUsada")) + perfis.map { it.id to t("semprePerfil", "nome" to it.nome) }, inicio, Modifier.padding(top = 8.dp)) {
                central.fazer { central.biblioteca.definirInicio(conta, it) }
            }
        }
        item { Pilula(t("reporFabrica")) { central.fazer { central.biblioteca.reporExemplos(conta) } } }
    }
}

// ---------- Fotos ----------
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Fotos(central: Central) {
    val fotos by central.fotos.collectAsState()
    val etiquetas by central.etiquetas.collectAsState()
    val prontas by central.imagens.prontas.collectAsState()
    var filtro by rememberSaveable { mutableStateOf<Long?>(null) }
    var aberta by remember { mutableStateOf<Long?>(null) }
    val copias = prontas.filter { it.copiada != null }.sortedByDescending { it.copiada }
    val qual = filtro.takeIf { f -> etiquetas.any { it.id == f } }
    val lista = fotos.filter { qual == null || qual in it.etiquetas }
    LazyVerticalGrid(GridCells.Adaptive(136.dp), contentPadding = margem, horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (copias.isNotEmpty()) item(span = aLinhaInteira) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Titulo(t("copias"), Modifier.weight(1f))
                    Pilula(t("copiasLimpar")) { central.imagens.esvaziarCopias() }
                }
                Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                    for (o in copias) Miniatura(
                        o.arquivo, t("copiarDeNovo", "nome" to o.nome, "largura" to o.largura, "altura" to o.altura),
                        Modifier.size(84.dp).clip(MaterialTheme.shapes.small).clickable { central.fazer { central.imagens.copiar(o, o.previa); central.recado("copiadaDeNovo", "largura" to o.largura, "altura" to o.altura) } }, 200,
                    )
                }
                Explicacao(t("copiasDica"))
            }
        }
        item(span = aLinhaInteira) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Ficha("${t("todas")} ${fotos.size}", qual == null) { filtro = null }
                for (e in etiquetas) Ficha("${e.nome} ${fotos.count { e.id in it.etiquetas }}", qual == e.id, ponto = CoresDasEtiquetas[e.cor]) { filtro = if (qual == e.id) null else e.id }
                Row {
                    BotaoIcone(R.drawable.ic_adicionar_conta, t("etiquetaNova")) { central.abrir(Tela.EditarEtiqueta(Etiqueta(0, "", etiquetas.size % 8))) }
                    etiquetas.firstOrNull { it.id == qual }?.let { e -> BotaoIcone(R.drawable.ic_editar, t("etiquetaEditar", "nome" to e.nome)) { central.abrir(Tela.EditarEtiqueta(e)) } }
                }
            }
        }
        if (lista.isEmpty()) item(span = aLinhaInteira) { Text(t(if (fotos.isEmpty()) "vazioFotos" else "vazioEtiqueta"), Modifier.padding(24.dp), cinza, textAlign = TextAlign.Center) }
        items(lista, { it.id }) { f ->
            Box(Modifier.aspectRatio(1f).clip(MaterialTheme.shapes.small).clickable { aberta = f.id }.semantics { contentDescription = descrever(f, etiquetas) }) {
                Miniatura(f.foto.previa ?: f.foto.url, null, Modifier.matchParentSize()) { Icone(R.drawable.ic_fotos, cor = cinza) }
                if (f.foto.video) Box(Modifier.align(Alignment.Center).background(Color.Black.copy(alpha = .6f), CircleShape).padding(8.dp)) { Icone(R.drawable.ic_reproduzir, cor = Color.White) }
                Row(Modifier.align(Alignment.BottomStart).padding(8.dp), Arrangement.spacedBy(4.dp)) { Pontos(etiquetas.filter { it.id in f.etiquetas }) }
            }
        }
    }
    fotos.firstOrNull { it.id == aberta }?.let { f ->
        ModalBottomSheet({ aberta = null }, sheetState = rememberModalBottomSheetState(true), containerColor = MaterialTheme.colorScheme.surfaceContainerHigh) { UmaFoto(central, f, etiquetas) { aberta = null } }
    }
}

private fun descrever(f: FotoMarcada, etiquetas: List<Etiqueta>) = (listOf(f.foto.nome.ifEmpty { t("fotos") }) + etiquetas.filter { it.id in f.etiquetas }.map { it.nome }).joinToString(", ")

@Composable
private fun Pontos(etiquetas: List<Etiqueta>) = etiquetas.forEach { e ->
    androidx.compose.foundation.Canvas(Modifier.size(14.dp)) { drawCircle(Color.Black.copy(alpha = .7f)); drawCircle(CoresDasEtiquetas[e.cor], size.minDimension / 2 - 2.dp.toPx()) }
}

@Composable
private fun UmaFoto(central: Central, f: FotoMarcada, etiquetas: List<Etiqueta>, aoFechar: () -> Unit) = Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 24.dp), Arrangement.spacedBy(12.dp)) {
    val conta by central.ativa.collectAsState()
    Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Miniatura(f.foto.previa ?: f.foto.url, null, Modifier.size(84.dp).clip(MaterialTheme.shapes.small))
        Column(Modifier.weight(1f)) {
            Text(f.foto.nome, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleSmall)
            Explicacao(t("etiquetadaEm", "data" to quando(f.criadoEm)))
        }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!f.foto.video) {
            Pilula(t("acao_copiar"), icone = R.drawable.ic_copiar, destaque = true) { aoFechar(); central.fotoAcao(f.foto, "copiar") }
            Pilula(t("acao_ver"), icone = R.drawable.ic_buscar) { aoFechar(); central.fotoAcao(f.foto, "ver") }
        }
        Pilula(t(if (f.foto.video) "baixarOriginal" else "acao_baixar"), icone = R.drawable.ic_baixar, destaque = f.foto.video) { aoFechar(); central.fotoAcao(f.foto, "baixar") }
    }
    Titulo(t("etiquetas"))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (e in etiquetas) {
            val tem = e.id in f.etiquetas
            Ficha(e.nome, tem, ponto = CoresDasEtiquetas[e.cor]) {
                central.fazer { central.biblioteca.marcar(conta, f.foto, e.id, !tem); if (tem && f.etiquetas.size == 1) central.recado("fotoSaiu") }
            }
        }
    }
}

// ---------- Histórico ----------
@Composable
private fun Historico(central: Central, conta: Long) {
    val b = central.biblioteca
    var busca by rememberSaveable { mutableStateOf("") }
    val mudou by remember(conta) { b.mudouHistorico(conta) }.collectAsState(null)
    var lista by remember { mutableStateOf(emptyList<Feito>()) }
    var temMais by remember { mutableStateOf(false) }
    var limpar by remember { mutableStateOf(false) }
    val escopo = rememberCoroutineScope()
    LaunchedEffect(busca, mudou) {
        if (busca.isNotEmpty()) delay(200)
        val novos = b.historico(conta, busca)
        lista = novos; temMais = novos.size == 100
    }
    LazyColumn(contentPadding = margem, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Busca(busca, { busca = it }) }
        if (lista.isEmpty()) vazio(t(if (busca.isBlank()) "vazioHistorico" else "vazioBusca"))
        itemsIndexed(lista, { _, f -> f.id }) { i, f ->
            // Perto do fim, a página seguinte entra sozinha.
            if (i == lista.lastIndex && temMais) LaunchedEffect(f.id) {
                escopo.launch { b.historico(conta, busca, f.id).let { lista += it; temMais = it.size == 100 } }
            }
            Cartao(aoTocar = { central.usarHistorico(f) }) {
                Row(Modifier.padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Explicacao("${quando(f.criadoEm)} · ${f.config.resumo()}", Modifier.weight(1f).padding(vertical = 8.dp))
                    Menu(t("maisOpcoes"), listOf(Item(t("salvarPrompt"), R.drawable.ic_prompts) { central.salvarDaFoto(conta, f.texto, f.config) }), cor = cinza)
                }
                Text(f.texto, Modifier.padding(start = 16.dp, end = 16.dp, bottom = 14.dp), maxLines = 4, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium)
            }
        }
        if (lista.isNotEmpty() && busca.isBlank()) item { Pilula(t("limparHistorico"), icone = R.drawable.ic_excluir) { limpar = true } }
    }
    if (limpar) Confirmar(t("limparHistorico"), t("confirmaLimpar"), t("limpar"), { limpar = false }) { central.fazer { b.limparHistorico(conta) } }
}

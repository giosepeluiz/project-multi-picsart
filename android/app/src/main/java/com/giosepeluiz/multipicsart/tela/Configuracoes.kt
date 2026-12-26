package com.giosepeluiz.multipicsart.tela

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.webkit.WebView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import com.giosepeluiz.multipicsart.BuildConfig
import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.Tela
import com.giosepeluiz.multipicsart.atualizacao.Fase
import com.giosepeluiz.multipicsart.dados.Conta
import com.giosepeluiz.multipicsart.dados.MAX_CONTAS
import com.giosepeluiz.multipicsart.dados.Tudo
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.t
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val IDIOMAS = listOf("pt-BR" to "Português (Brasil)", "pt-PT" to "Português (Portugal)", "en" to "English", "es" to "Español")

@Composable
internal fun Parte(titulo: String, conteudo: @Composable ColumnScope.() -> Unit) = Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) { Titulo(titulo); conteudo() }

/** Linha com nome, explicação e interruptor. A linha inteira responde ao toque. */
@Composable
fun Interruptor(nome: String, dica: String?, ligado: Boolean, modifier: Modifier = Modifier, aoMudar: (Boolean) -> Unit) = Row(
    modifier.fillMaxWidth().toggleable(ligado, role = Role.Switch, onValueChange = aoMudar).heightIn(min = 52.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
) {
    Column(Modifier.weight(1f)) { Text(nome, style = MaterialTheme.typography.bodyLarge); if (dica != null) Explicacao(dica) }
    Switch(ligado, null, colors = SwitchDefaults.colors(checkedThumbColor = MaterialTheme.colorScheme.onPrimary, checkedTrackColor = MaterialTheme.colorScheme.primary))
}

@Composable
fun Configuracoes(central: Central) = Pagina(t("configuracoes"), central::fechar) {
    val p by central.preferencias.collectAsState()
    fun de(chave: String) = p[chave] ?: central.escolha(chave)
    Rolagem(28.dp) {
        Parte(t("aparencia")) {
            Rotulado(t("tema")) { Escolha(listOf("sistema" to t("sistema"), "claro" to t("claro"), "escuro" to t("escuro")), de("tema")) { central.preferir("tema", it) } }
            Rotulado(t("fonte")) { Escolha(listOf("pequeno" to t("pequeno"), "medio" to t("medio"), "grande" to t("grande"), "muito-grande" to t("muitoGrande")), de("fonte")) { central.preferir("fonte", it) } }
            Lista(t("idioma"), listOf("sistema" to "${t("sistema")} (${IDIOMAS.first { it.first == Textos.emUso("sistema") }.second})") + IDIOMAS, de("idioma")) { central.preferir("idioma", it) }
            Explicacao(t("idiomaDica"))
        }
        Contas(central)
        Parte(t("downloads")) {
            val formatos = listOf("original" to t("original"), "ultimo" to t("ultimo"), "png" to "PNG", "jpeg-baixa" to "JPEG · ${t("q_baixa")}", "jpeg-media" to "JPEG · ${t("q_media")}", "jpeg-alta" to "JPEG · ${t("q_alta")}", "webp" to "WebP", "pdf" to "PDF", "jxl" to "JPEG XL")
            Lista(t("formato"), formatos, de("formato")) { central.preferir("formato", it) }
            Explicacao(t("ondeSalva"))
        }
        Parte(t("memoria")) {
            Escolha(listOf("15", "30", "60").map { it to t("minutos", "n" to it) } + ("nunca" to t("nunca")), de("memoria")) { central.preferir("memoria", it) }
            Explicacao(t("memoriaDica"))
        }
        Sincronizacao(central)
        Dados(central)
        Atualizacoes(central)
        Parte(t("privacidade")) { t("politica").split('\n').forEach { Text(it, style = MaterialTheme.typography.bodyMedium, color = cinza) } }
        Pilula(t("sobre"), Modifier.fillMaxWidth(), R.drawable.ic_info) { central.abrir(Tela.Sobre) }
    }
}

@Composable
private fun Rotulado(nome: String, conteudo: @Composable () -> Unit) = Column { Explicacao(nome); conteudo() }

// ---------- Contas ----------
@Composable
private fun Contas(central: Central) = Parte(t("contas")) {
    val contas by central.contas.collectAsState()
    val ativa by central.ativa.collectAsState()
    var remover by remember { mutableStateOf<Conta?>(null) }
    var fechar by remember { mutableStateOf<Conta?>(null) }
    Explicacao(t(if (central.site?.varias == false) "erro_sem_perfis" else "contasDica"))
    for (c in contas) Cartao {
        Column(Modifier.padding(14.dp), Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Avatar(c.id, c.foto, c.id == ativa, 44.dp)
                Column(Modifier.weight(1f)) {
                    Text(c.nome ?: t("conta", "n" to c.id), style = MaterialTheme.typography.titleSmall)
                    val estado = t(if (c.id == ativa) "emUso" else if (c.id in central.situacao) "aberta" else "fechada")
                    Explicacao(listOfNotNull(estado, creditosDe(c)).joinToString(" · "))
                }
            }
            var apelido by remember(c.apelido) { mutableStateOf(c.apelido.orEmpty()) }
            Campo(apelido, { apelido = it }, Modifier.aoPerderFoco { if (apelido.trim() != c.apelido.orEmpty()) central.fazer { central.biblioteca.apelidar(c.id, apelido) } }, t("apelido"), maximo = 40)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (c.id != ativa && c.id in central.situacao) Pilula(t("liberar")) { central.liberar(c.id) { fechar = c } }
                Pilula(t("remover"), icone = R.drawable.ic_excluir) { remover = c }
            }
        }
    }
    if (contas.size < MAX_CONTAS && central.site?.varias != false) Pilula(t("adicionar"), icone = R.drawable.ic_adicionar_conta) { central.adicionarConta() }
    remover?.let { c ->
        var para by remember { mutableStateOf<Long?>(null) }
        Confirmar(t("remover"), t("confirmaRemover", "nome" to central.nomeDe(c)), t("remover"), { remover = null }, meio = {
            if (contas.size > 1) Lista(t("levar"), listOf<Pair<Long?, String>>(null to t("levarNada")) + contas.filter { it.id != c.id }.map { it.id to t("levarPara", "nome" to central.nomeDe(it)) }, para) { para = it }
        }) { central.removerConta(c.id, para) }
    }
    fechar?.let { c -> Confirmar(t("liberar"), t("confirmaLiberar", "nome" to central.nomeDe(c)), t("liberarMesmo"), { fechar = null }) { central.liberar(c.id, mesmoAssim = true) } }
}

// ---------- Exportar e importar ----------
@Composable
private fun Dados(central: Central) = Parte(t("dados")) {
    val contas by central.contas.collectAsState()
    var qual by remember { mutableStateOf<Long?>(null) }
    var lido by remember { mutableStateOf<Tudo?>(null) }
    val gravar = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri -> if (uri != null) central.fazer { central.exportar(uri, qual); central.recado("exportado") } }
    // Alguns apps de arquivos não reconhecem JSON: mostra todos, e o conteúdo é conferido depois.
    val abrir = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) central.fazer { lido = central.lerArquivo(uri) } }
    Explicacao(t("dadosDica"))
    Lista(t("oQueExportar"), listOf<Pair<Long?, String>>(null to t("tudoExportar")) + contas.map { it.id to central.nomeDe(it) }, qual) { qual = it }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Pilula(t("exportar"), icone = R.drawable.ic_subir) { gravar.launch("Multi PicsArt.json") }
        Pilula(t("importar"), icone = R.drawable.ic_baixar) { abrir.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }
    }
    var apagar by remember { mutableStateOf(false) }
    Explicacao(t("apagarTudoDica"))
    Pilula(t("apagarTudo"), icone = R.drawable.ic_excluir) { apagar = true }
    if (apagar) Confirmar(t("apagarTudo"), t("confirmaApagarTudo"), t("apagarTudo"), { apagar = false }) { central.apagarTudo() }
    lido?.let { tudo ->
        var para by remember { mutableStateOf<Long?>(null) }
        var preferencias by remember { mutableStateOf(tudo.preferencias.isNotEmpty()) }
        Confirmar(t("importar"), t(
            "arquivoTem", "contas" to tudo.contas.size, "prompts" to tudo.contas.sumOf { it.pacote.prompts.size }, "perfis" to tudo.contas.sumOf { it.pacote.perfis.size },
            "historico" to tudo.contas.sumOf { it.historico.size }, "fotos" to tudo.contas.sumOf { it.fotos.size },
        ), t("importar"), { lido = null }, perigo = false, meio = {
            Explicacao(t("importarDica"))
            Lista(t("importarPara"), listOf<Pair<Long?, String>>(null to t("mesmoLugar")) + contas.map { it.id to central.nomeDe(it) }, para) { para = it }
            if (tudo.preferencias.isNotEmpty()) Interruptor(t("trazerPreferencias"), null, preferencias) { preferencias = it }
        }) { central.fazer { central.importar(tudo, para, preferencias) } }
    }
}

// ---------- Atualizações ----------
@Composable
private fun Atualizacoes(central: Central) {
    val a = central.atualizacao ?: return
    val v by a.estado.collectAsState()
    val p by central.preferencias.collectAsState()
    Parte(t("atualizacoes")) {
        Text(t("fase_${v.fase.texto}", "v" to v.nome, "p" to v.porcento), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        if (v.fase == Fase.BAIXANDO) LinearProgressIndicator({ v.porcento / 100f }, Modifier.fillMaxWidth())
        Explicacao(listOfNotNull(t("instaladaEm", "v" to BuildConfig.VERSION_NAME), p["procurou"]?.toLongOrNull()?.let { t("procurouEm", "data" to quando(it)) }).joinToString(" · "))
        when (v.fase) {
            Fase.PROCURANDO, Fase.BAIXANDO -> Unit
            Fase.NOVA -> Pilula(t("baixarVersao"), icone = R.drawable.ic_baixar, destaque = true) { central.fazer { a.baixar() } }
            Fase.PRONTA -> Pilula(t("instalar"), icone = R.drawable.ic_baixar, destaque = true) { central.instalar() }
            else -> Pilula(t(if (v.fase == Fase.FALHOU) "tentarDeNovo" else "procurarVersao"), icone = R.drawable.ic_recarregar) { central.fazer { central.procurarVersao() } }
        }
        if (v.nome != null && v.notas.isNotBlank()) Cartao { Column(Modifier.padding(16.dp), Arrangement.spacedBy(6.dp)) { Text(t("novidades"), style = MaterialTheme.typography.titleSmall); Text(v.notas.replace(Regex("[#*`]"), "").trim(), color = cinza, style = MaterialTheme.typography.bodyMedium) } }
        Interruptor(t("atualizar"), t("atualizarDica"), (p["atualizar"] ?: central.escolha("atualizar")) == "sim") { central.preferir("atualizar", if (it) "sim" else "nao") }
    }
}

// ---------- Sobre ----------
private fun abrir(c: Context, endereco: String, central: Central) = try { c.startActivity(Intent(Intent.ACTION_VIEW, endereco.toUri())) } catch (_: ActivityNotFoundException) { central.recado("semNavegador") }

@Composable
fun Sobre(central: Central) = Pagina(t("sobre"), central::fechar) {
    val c = LocalContext.current
    val p by central.preferencias.collectAsState()
    val tela = LocalConfiguration.current
    val versao = "${BuildConfig.VERSION_NAME} (beta)"
    Rolagem(18.dp) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(64.dp).clip(MaterialTheme.shapes.medium).background(androidx.compose.ui.graphics.Color(0xFF121212)), Alignment.Center) { Image(painterResource(R.drawable.ic_app), null, Modifier.size(96.dp)) }
            Column(Modifier.weight(1f)) {
                Text("Multi PicsArt", style = MaterialTheme.typography.headlineSmall)
                Explicacao(t("versao", "v" to versao))
            }
        }
        Text(t("descricao"))
        Titulo(t("importante"))
        for ((icone, k) in listOf(R.drawable.ic_celular to "Dados", R.drawable.ic_creditos to "Creditos", R.drawable.ic_regras to "Regras")) Cartao {
            Row(Modifier.padding(16.dp), Arrangement.spacedBy(14.dp)) {
                Icone(icone, cor = MaterialTheme.colorScheme.secondary)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) { Text(t("sobre$k"), style = MaterialTheme.typography.titleSmall); Text(t("sobre${k}Texto"), color = cinza, style = MaterialTheme.typography.bodyMedium) }
            }
        }
        Explicacao(t("independente"))
        Titulo(t("autoria"))
        Text(t("autor"))
        for ((icone, nome, valor, endereco) in listOf(
            listOf(R.drawable.ic_instagram, "Instagram", "@giosepeluiz", "https://www.instagram.com/giosepeluiz"), listOf(R.drawable.ic_github, "GitHub", "giosepeluiz", "https://github.com/giosepeluiz"),
            listOf(R.drawable.ic_facebook, "Facebook", "giosepeluiz", "https://www.facebook.com/giosepeluiz"), listOf(R.drawable.ic_mail, t("email"), "contato@arqueirover.de", "mailto:contato@arqueirover.de"),
        )) Contato(icone as Int, nome as String, valor as String) { abrir(c, endereco as String, central) }
        Titulo(t("licenca"))
        Text(t("licencaTexto"))
        Pilula(t("licencas"), icone = R.drawable.ic_regras) { central.abrir(Tela.Licencas) }
        Titulo(t("tecnicas"))
        val linhas = listOf(
            t("aplicativo") to "Multi PicsArt $versao", t("sistema") to "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})", t("aparelho") to "${Build.MANUFACTURER} ${Build.MODEL}",
            "WebView" to (WebView.getCurrentWebViewPackage()?.versionName ?: "?"), t("idioma") to IDIOMAS.first { it.first == Textos.idioma }.second, t("tema") to t(p["tema"] ?: "sistema"),
            t("tela") to "${tela.screenWidthDp} × ${tela.screenHeightDp} dp @${LocalDensity.current.density}x",
        )
        Cartao { SelectionContainer { Column(Modifier.padding(16.dp), Arrangement.spacedBy(8.dp)) { linhas.forEach { (a, b) -> Column { Explicacao(a); Text(b, style = MaterialTheme.typography.bodyMedium) } } } } }
        Pilula(t("copiarTecnicas"), icone = R.drawable.ic_copiar) {
            c.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Multi PicsArt", linhas.joinToString("\n") { (a, b) -> "$a: $b" }))
            central.recado("copiado")
        }
    }
}

/** Os textos das licenças acompanham o app, como elas pedem. */
@Composable
fun Licencas(central: Central) = Pagina(t("licencas"), central::fechar) {
    val c = LocalContext.current
    val linhas by produceState(emptyList<String>()) { value = withContext(Dispatchers.IO) { c.assets.open("THIRD-PARTY-LICENSES.md").bufferedReader().use { it.readLines() } }.filter { !it.startsWith("```") && !it.startsWith("|---") } }
    SelectionContainer {
        LazyColumn(contentPadding = PaddingValues(16.dp, 8.dp, 16.dp, 32.dp)) {
            items(linhas) { l ->
                if (l.startsWith("#")) Text(l.trimStart('#', ' '), Modifier.padding(top = 14.dp, bottom = 4.dp), style = MaterialTheme.typography.titleSmall)
                else Text(l.trim('|', ' ').replace(" | ", " · "), color = cinza, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun Contato(@DrawableRes icone: Int, nome: String, valor: String, aoTocar: () -> Unit) = Surface(aoTocar, Modifier.fillMaxWidth().semantics { role = Role.Button }, shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surfaceContainer) {
    Row(Modifier.padding(16.dp, 12.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Icone(icone)
        Column(Modifier.weight(1f)) { Explicacao(nome); Text(valor, style = MaterialTheme.typography.bodyLarge) }
        Icone(R.drawable.ic_seguir, cor = cinza)
    }
}

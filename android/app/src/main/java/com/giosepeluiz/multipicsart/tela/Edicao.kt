package com.giosepeluiz.multipicsart.tela

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.R
import com.giosepeluiz.multipicsart.dados.BlocoLinha
import com.giosepeluiz.multipicsart.dados.CATEGORIA
import com.giosepeluiz.multipicsart.dados.Config
import com.giosepeluiz.multipicsart.dados.Etiqueta
import com.giosepeluiz.multipicsart.dados.Foto
import com.giosepeluiz.multipicsart.dados.GRUPOS
import com.giosepeluiz.multipicsart.dados.MODOS
import com.giosepeluiz.multipicsart.dados.NOME_ETIQUETA
import com.giosepeluiz.multipicsart.dados.NOME_PERFIL
import com.giosepeluiz.multipicsart.dados.Perfil
import com.giosepeluiz.multipicsart.dados.Prompt
import com.giosepeluiz.multipicsart.dados.TEXTO_BLOCO
import com.giosepeluiz.multipicsart.dados.TITULO
import com.giosepeluiz.multipicsart.dados.cortar
import com.giosepeluiz.multipicsart.dados.falha
import com.giosepeluiz.multipicsart.texto.Campo as CampoDoTexto
import com.giosepeluiz.multipicsart.texto.Forma
import com.giosepeluiz.multipicsart.texto.Troca
import com.giosepeluiz.multipicsart.texto.VALOR_MAXIMO
import com.giosepeluiz.multipicsart.texto.desfazerCampo
import com.giosepeluiz.multipicsart.texto.lembrados
import com.giosepeluiz.multipicsart.texto.lerCampos
import com.giosepeluiz.multipicsart.texto.limparNomeDeCampo
import com.giosepeluiz.multipicsart.texto.limparValor
import com.giosepeluiz.multipicsart.texto.mudarCampo
import com.giosepeluiz.multipicsart.texto.preencher
import com.giosepeluiz.multipicsart.texto.sugerido
import com.giosepeluiz.multipicsart.texto.t
import com.giosepeluiz.multipicsart.texto.trocar
import com.giosepeluiz.multipicsart.texto.variaveisEm

/** Coluna que rola, com os botões sempre à vista embaixo. */
@Composable
private fun ColumnScope.Formulario(botoes: @Composable () -> Unit, conteudo: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp), Arrangement.spacedBy(14.dp), content = conteudo)
    HorizontalDivider(color = borda)
    FlowRow(Modifier.fillMaxWidth().padding(16.dp, 10.dp), Arrangement.spacedBy(10.dp, Alignment.End), Arrangement.spacedBy(8.dp)) { botoes() }
}

/** Campos na ordem do prompt, separados pelos títulos `# assim` do texto. */
@Composable
private fun PorGrupo(campos: List<CampoDoTexto>, linha: @Composable (Int, CampoDoTexto) -> Unit) {
    var grupo = ""
    campos.forEachIndexed { i, c ->
        if (c.grupo != grupo) { grupo = c.grupo; if (grupo.isNotEmpty()) Titulo(grupo, Modifier.padding(top = 6.dp)) }
        linha(i, c)
    }
}

// ---------- Usar um prompt ----------
@Composable
fun UsarPrompt(central: Central, p: Prompt) {
    val campos = remember(p) { lerCampos(p.texto).campos }
    val respostas = remember(p) { mutableStateMapOf<String, String>().apply { campos.forEach { put(it.nome, sugerido(p.valores, it)) } } }
    val ultima by central.ultima.collectAsState()
    val temTexto = ultima?.texto?.isNotBlank() == true
    fun usar(juntar: Boolean) { central.fechar(); central.usarPrompt(p, preencher(p.texto, respostas), respostas.toMap(), juntar) }
    Pagina(p.titulo, central::fechar) {
        Formulario({
            if (campos.any { it.inicial.isNotEmpty() }) Pilula(t("valoresDoTexto"), icone = R.drawable.ic_recomecar) { campos.forEach { if (it.inicial.isNotEmpty()) respostas[it.nome] = it.inicial } }
            if (temTexto) Pilula(t("juntar")) { usar(true) }
            Pilula(t(if (temTexto) "substituir" else "usar"), destaque = true) { usar(false) }
        }) {
            if (temTexto) Explicacao(t("temTexto"))
            PorGrupo(campos) { _, c ->
                if (c.opcoes.isNotEmpty()) Column {
                    Text(c.rotulo, style = MaterialTheme.typography.labelLarge)
                    Escolha(c.opcoes.map { it to it }, respostas[c.nome].orEmpty()) { respostas[c.nome] = it }
                } else Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Campo(respostas[c.nome].orEmpty(), { respostas[c.nome] = it }, rotulo = c.rotulo, dica = c.inicial.ifEmpty { null }, maximo = VALOR_MAXIMO)
                    // Valores de outras vezes, a um toque.
                    val antes = (lembrados(p.valores, c) + c.inicial).filter { it.isNotEmpty() && it != respostas[c.nome] }.distinct()
                    if (antes.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { antes.take(6).forEach { v -> Ficha(v.cortar(40), false) { respostas[c.nome] = v } } }
                }
            }
            Titulo(t("comoFica"), Modifier.padding(top = 6.dp))
            Cartao { Text(comCampos(preencher(p.texto, respostas)), Modifier.padding(14.dp), style = MaterialTheme.typography.bodyMedium) }
        }
    }
}

// ---------- Criar e editar um prompt ----------
/** `config` vem de uma foto ou da tela: vira um perfil novo junto com o prompt, se a pessoa quiser guardar as configurações. */
@Composable
fun EditarPrompt(central: Central, p: Prompt, config: Config?) {
    val conta by central.ativa.collectAsState()
    val perfis by central.perfis.collectAsState()
    val prompts by central.prompts.collectAsState()
    var titulo by remember { mutableStateOf(p.titulo) }
    var texto by remember { mutableStateOf(TextFieldValue(p.texto)) }
    var perfil by remember { mutableStateOf(if (config != null) -1L else p.perfilId ?: perfis.firstOrNull()?.id) }
    var comConfig by remember { mutableStateOf(config != null || p.perfilId != null) }
    var categoria by remember { mutableStateOf(p.categoria.orEmpty()) }
    var ajuda by remember { mutableStateOf(false) }
    // O valor inicial de uma variável mora no texto. O de um campo sem valor no texto, aqui.
    val valores = remember { mutableStateMapOf<String, List<String>>().apply { putAll(p.valores) } }
    val antes = remember { lerCampos(p.texto).campos.associate { it.nome to it.valor } }
    val campos = lerCampos(texto.text).campos
    fun escrever(trocas: List<Troca>) { texto = trocar(texto.text, trocas).let { TextFieldValue(it, TextRange(texto.selection.max.coerceAtMost(it.length))) } }
    fun primeiro(c: CampoDoTexto) = c.valor.ifEmpty { lembrados(valores, c).firstOrNull().orEmpty() }

    fun criarCampo() {
        val (ini, fim) = texto.selection.min to texto.selection.max
        val parte = texto.text.substring(ini, fim)
        val variaveis = variaveisEm(parte)
        if (variaveis != null) { escrever(listOf(Troca(ini, fim, variaveis))); return }
        val cheio = limparValor(parte)
        if (parte.trim().length > VALOR_MAXIMO) { central.erro("campoLongo"); return }
        // Sem nada selecionado entra um campo novo, com o nome pronto para trocar. Os espaços das pontas ficam fora.
        val nome = limparNomeDeCampo(cheio).ifEmpty { t("campoNovo") }
        if (cheio.isNotEmpty()) valores[nome] = (listOf(cheio) + valores[nome].orEmpty()).distinct().take(10)
        val comeco = parte.takeWhile(Char::isWhitespace)
        escrever(listOf(Troca(ini, fim, "$comeco[$nome]" + if (cheio.isEmpty()) "" else parte.takeLastWhile(Char::isWhitespace))))
        val i = ini + if (cheio.isEmpty()) 1 else comeco.length + 1
        texto = texto.copy(selection = TextRange(i, i + nome.length))
    }
    fun salvar() = central.fazer {
        if (titulo.isBlank()) falha("sem_nome")
        if (texto.text.isBlank()) falha("sem_texto")
        val ligado = if (!comConfig) null else if (perfil == -1L) central.biblioteca.salvarPerfil(conta, Perfil(null, config!!.resumo().cortar(NOME_PERFIL), config)).also { perfil = it } else perfil
        // Quem mudou o valor no texto quer ver esse valor ao usar, e não o último usado.
        val guardar = lerCampos(texto.text).campos.associate { c ->
            val l = lembrados(valores, c)
            c.nome to if (c.inicial.isNotEmpty() && antes[c.nome] != c.valor) (listOf(c.inicial) + l).distinct().take(10) else l
        }.filterValues { it.isNotEmpty() }
        central.biblioteca.salvarPrompt(conta, p.copy(titulo = titulo, texto = texto.text, perfilId = ligado, categoria = categoria, valores = guardar))
        central.fechar()
        central.recado("salvoPrompt")
    }

    Pagina(t(if (p.id == null) "promptNovo" else "promptEditar"), central::fechar) {
        Formulario({ Pilula(t("cancelar"), aoTocar = central::fechar); Pilula(t("salvar"), destaque = true) { salvar() } }) {
            Campo(titulo, { titulo = it }, rotulo = t("nome"), maximo = TITULO)
            OutlinedTextField(
                texto, { texto = if (it.text.length <= 20_000) it else texto }, Modifier.fillMaxWidth(), label = { Text(t("texto")) }, minLines = 6, maxLines = 14, shape = MaterialTheme.shapes.small,
                keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences),
                colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = MaterialTheme.colorScheme.secondary, focusedLabelColor = MaterialTheme.colorScheme.secondary, unfocusedBorderColor = borda, cursorColor = MaterialTheme.colorScheme.secondary),
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                Pilula(t("campoCriar"), icone = R.drawable.ic_campo) { criarCampo() }
                BotaoIcone(R.drawable.ic_info, t("ajuda")) { ajuda = !ajuda }
            }
            if (ajuda) AjudaDosCampos()
            PorGrupo(campos) { i, c ->
                LinhaDeCampo(c, primeiro(c), aoNomear = { novo ->
                    val velhos = lembrados(valores, c)
                    valores.remove(c.nome)
                    escrever(mudarCampo(texto.text, c, nome = novo))
                    lerCampos(texto.text).campos.getOrNull(i)?.let { if (velhos.isNotEmpty() && it.nome !in valores) valores[it.nome] = velhos }
                }, aoValer = { v ->
                    if (c.partes.all { it.forma == Forma.NOME }) valores[c.nome] = if (v.isEmpty()) emptyList() else (listOf(v) + lembrados(p.valores, c)).distinct().take(10)
                    else if (v != c.valor) escrever(mudarCampo(texto.text, c, valor = v))
                }) { escrever(desfazerCampo(c, primeiro(c))) }
            }
            val opcoes = listOfNotNull(config?.let { -1L to t("perfilNovo", "nome" to it.resumo()) }) + perfis.map { it.id to it.nome }
            if (opcoes.isNotEmpty()) {
                Interruptor(t("guardarConfig"), t(if (comConfig) "guardarConfigSim" else "guardarConfigNao"), comConfig) { comConfig = it }
                if (comConfig) Lista(t("perfilLigado"), opcoes, perfil) { perfil = it }
            }
            Campo(categoria, { categoria = it }, rotulo = t("categoria"), maximo = CATEGORIA)
            val outras = prompts.mapNotNull { it.categoria }.distinct().filter { it != categoria }
            if (outras.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { outras.take(8).forEach { c -> Ficha(c, false) { categoria = c } } }
        }
    }
}

/** Nome e valor inicial de um campo. A troca no texto acontece quando a pessoa sai da caixa. */
@Composable
private fun LinhaDeCampo(c: CampoDoTexto, valor: String, aoNomear: (String) -> Unit, aoValer: (String) -> Unit, aoDesfazer: () -> Unit) = Cartao {
    var nome by remember(c.rotulo) { mutableStateOf(c.rotulo) }
    var v by remember(valor) { mutableStateOf(valor) }
    Row(Modifier.padding(start = 12.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        FlowRow(Modifier.weight(1f), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(6.dp), maxItemsInEachRow = 2) {
            Campo(nome, { nome = it }, Modifier.weight(1f, fill = true).padding(0.dp).aoPerderFoco { limparNomeDeCampo(nome).let { if (it.isEmpty() || it == c.rotulo) nome = c.rotulo else aoNomear(it) } }, t("campoNome"), maximo = 60)
            Campo(v, { v = it }, Modifier.weight(1f, fill = true).aoPerderFoco { limparValor(v).let { if (it != valor) aoValer(it) } }, t("campoInicial"), t("campoVazio"), maximo = VALOR_MAXIMO)
        }
        BotaoIcone(R.drawable.ic_fechar, t("campoDesfazer"), cor = cinza, aoTocar = aoDesfazer)
    }
}

/** A mesma explicação do PC, com exemplos. */
@Composable
private fun AjudaDosCampos() = Cartao {
    Column(Modifier.padding(16.dp), Arrangement.spacedBy(14.dp)) {
        Text(t("ajudaInicio"), style = MaterialTheme.typography.bodyMedium)
        for (k in listOf("Variavel", "Opcoes", "Frase", "Sugestao", "Grupo", "Varias")) Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(t("ajuda$k"), style = MaterialTheme.typography.titleSmall)
            Exemplo(t("ajuda${k}Ex"))
            t("ajuda${k}Sai").ifEmpty { null }?.let { Explicacao(t("ajudaVira")); Exemplo(it) }
            Explicacao(t("ajuda${k}Texto"))
        }
        Text(t("ajudaSaber"), style = MaterialTheme.typography.titleSmall)
        for (k in "ABC") Explicacao("•  " + t("ajudaSaber$k"))
    }
}

@Composable
private fun Exemplo(texto: String) = Text(
    comCampos(texto), Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).background(MaterialTheme.colorScheme.surfaceVariant).padding(12.dp, 10.dp),
    fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
)

// ---------- Perfil, bloco e etiqueta ----------
@Composable
fun EditarPerfil(central: Central, p: Perfil) {
    val conta by central.ativa.collectAsState()
    val ultima by central.ultima.collectAsState()
    var nome by remember { mutableStateOf(p.nome) }
    var config by remember { mutableStateOf(p.config) }
    fun salvar() = central.fazer { central.biblioteca.salvarPerfil(conta, Perfil(p.id, nome, config)); central.fechar() }
    Pagina(t(if (p.id == null) "perfilCriar" else "perfilEditar"), central::fechar) {
        Formulario({ Pilula(t("cancelar"), aoTocar = central::fechar); Pilula(t("salvar"), destaque = true) { salvar() } }) {
            Campo(nome, { nome = it }, rotulo = t("nome"), maximo = NOME_PERFIL)
            Titulo(t("configuracao"))
            Cartao { Text(config.resumo(), Modifier.padding(14.dp)) }
            val atual = ultima?.config?.takeIf { it.modo in MODOS && it != config }
            if (p.id != null && atual != null) Pilula(t("trocarPelaAtual"), icone = R.drawable.ic_recarregar) { config = atual }
        }
    }
}

@Composable
fun EditarBloco(central: Central, b: BlocoLinha) {
    var grupo by remember { mutableStateOf(b.grupo) }
    var nome by remember { mutableStateOf(b.nome) }
    var texto by remember { mutableStateOf(b.texto) }
    Pagina(t(if (b.id == 0L) "blocoNovo" else "blocoEditar"), central::fechar, {
        if (b.id != 0L) BotaoIcone(R.drawable.ic_excluir, t("excluir"), cor = MaterialTheme.colorScheme.error) { central.fazer { central.biblioteca.excluirBloco(b.id); central.fechar(); central.recado("excluido", "nome" to b.nome) } }
    }) {
        Formulario({
            Pilula(t("cancelar"), aoTocar = central::fechar)
            Pilula(t("salvar"), destaque = true) { central.fazer { central.biblioteca.salvarBloco(b.copy(grupo = grupo, nome = nome, texto = texto)); central.fechar() } }
        }) {
            Column { Text(t("grupo"), style = MaterialTheme.typography.labelLarge); Escolha(GRUPOS.map { it to t("grupo_$it") }, grupo) { grupo = it } }
            Campo(nome, { nome = it }, rotulo = t("nome"), maximo = 40)
            Campo(texto, { texto = it }, rotulo = t("texto"), linhas = 5, maximo = TEXTO_BLOCO)
            Explicacao(t("blocoDica"))
        }
    }
}

@Composable
fun EditarEtiqueta(central: Central, e: Etiqueta, foto: Foto?) {
    val conta by central.ativa.collectAsState()
    val fotos by central.fotos.collectAsState()
    var nome by remember { mutableStateOf(e.nome) }
    var cor by remember { mutableIntStateOf(e.cor) }
    var excluir by remember { mutableStateOf(false) }
    val n = fotos.count { e.id in it.etiquetas }
    fun apagar() = central.fazer { central.biblioteca.excluirEtiqueta(e.id); central.fechar(); central.recado("excluido", "nome" to e.nome) }
    Pagina(if (e.id == 0L) t("etiquetaNova") else t("etiquetaEditar", "nome" to e.nome), central::fechar, {
        if (e.id != 0L) BotaoIcone(R.drawable.ic_excluir, t("excluir"), cor = MaterialTheme.colorScheme.error) { if (n > 0) excluir = true else apagar() }
    }) {
        Formulario({
            Pilula(t("cancelar"), aoTocar = central::fechar)
            Pilula(t("salvar"), destaque = true) {
                central.fazer { val id = central.biblioteca.salvarEtiqueta(e.copy(nome = nome, cor = cor)); if (foto != null) central.biblioteca.marcar(conta, foto, id, true); central.fechar() }
            }
        }) {
            Campo(nome, { nome = it }, rotulo = t("nome"), maximo = NOME_ETIQUETA)
            Text(t("cor"), style = MaterialTheme.typography.labelLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                CoresDasEtiquetas.forEachIndexed { i, c ->
                    Box(Modifier.size(52.dp).clip(CircleShape).clickable { cor = i }.semantics { contentDescription = "${t("cor")} ${i + 1}"; selected = cor == i }, Alignment.Center) {
                        Box(Modifier.size(38.dp).then(if (cor == i) Modifier.border(3.dp, MaterialTheme.colorScheme.onSurface, CircleShape) else Modifier).padding(if (cor == i) 6.dp else 0.dp).clip(CircleShape).background(c))
                    }
                }
            }
            Explicacao(t("etiquetaDica"))
            if (foto != null) Explicacao(t("etiquetaDaFoto"))
        }
    }
    if (excluir) Confirmar(t("excluir"), t("etiquetaExcluirDica", "n" to n), t("excluirMesmo"), { excluir = false }) { apagar() }
}

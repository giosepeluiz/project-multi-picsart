package com.giosepeluiz.multipicsart

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Uri
import android.view.Window
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.FileProvider
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.giosepeluiz.multipicsart.atualizacao.Atualizacao
import com.giosepeluiz.multipicsart.atualizacao.Fase as FaseDaVersao
import com.giosepeluiz.multipicsart.camera.Espaco
import com.giosepeluiz.multipicsart.camera.Espacos
import com.giosepeluiz.multipicsart.camera.Lente
import com.giosepeluiz.multipicsart.camera.LenteDoAparelho
import com.giosepeluiz.multipicsart.camera.Referencias
import com.giosepeluiz.multipicsart.camera.Tomada
import com.giosepeluiz.multipicsart.dados.Biblioteca
import com.giosepeluiz.multipicsart.dados.BlocoLinha
import com.giosepeluiz.multipicsart.dados.Config
import com.giosepeluiz.multipicsart.dados.Conta
import com.giosepeluiz.multipicsart.dados.Etiqueta
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.dados.Falha
import com.giosepeluiz.multipicsart.dados.Feito
import com.giosepeluiz.multipicsart.dados.Foto
import com.giosepeluiz.multipicsart.dados.MAX_ARQUIVO
import com.giosepeluiz.multipicsart.dados.MODOS
import com.giosepeluiz.multipicsart.dados.Perfil
import com.giosepeluiz.multipicsart.dados.Prompt
import com.giosepeluiz.multipicsart.dados.Tudo
import com.giosepeluiz.multipicsart.dados.doPicsart
import com.giosepeluiz.multipicsart.dados.falha
import com.giosepeluiz.multipicsart.dados.importar
import com.giosepeluiz.multipicsart.dados.tudo
import com.giosepeluiz.multipicsart.imagem.FORMATOS
import com.giosepeluiz.multipicsart.imagem.DoApp
import com.giosepeluiz.multipicsart.imagem.Imagens
import com.giosepeluiz.multipicsart.imagem.Original
import com.giosepeluiz.multipicsart.imagem.lerAte
import com.giosepeluiz.multipicsart.sincronia.Feita
import com.giosepeluiz.multipicsart.sincronia.Sincronia
import com.giosepeluiz.multipicsart.tela.Aba
import com.giosepeluiz.multipicsart.texto.BlocoCompleto
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.frasesDe
import com.giosepeluiz.multipicsart.texto.t
import com.giosepeluiz.multipicsart.texto.textoDoErro
import com.giosepeluiz.multipicsart.web.Site
import com.giosepeluiz.multipicsart.web.Situacao
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Valores de fábrica das preferências, os mesmos do PC. */
private val DE_FABRICA = mapOf("tema" to "sistema", "fonte" to "medio", "idioma" to "sistema", "formato" to "original", "ultimoFormato" to "original", "memoria" to "30", "atualizar" to "sim", "blocosImagens" to "sim")
private const val APAGAR = "perfisParaApagar"
private const val UM_MINUTO = 60_000L
private const val UM_DIA = 24 * 60 * UM_MINUTO
/** Quanto esperar a página dizer onde cabe uma referência. */
private const val ESPERA_ESPACOS = 8_000L

data class Andamento(val andando: Boolean = false, val pronta: Boolean = false)

/** Recado curto no pé da tela, com uma ação opcional, como Desfazer. */
data class Recado(val texto: String, val erro: Boolean = false, val acao: String? = null, val aoTocar: () -> Unit = {})

/** Telas que abrem por cima do site. */
sealed interface Tela {
    data object Configuracoes : Tela
    data object Sobre : Tela
    data object Licencas : Tela
    data object ConectarPc : Tela
    data object Camera : Tela
    data class EditarPrompt(val prompt: Prompt, val config: Config? = null) : Tela
    data class UsarPrompt(val prompt: Prompt) : Tela
    data class EditarPerfil(val perfil: Perfil) : Tela
    data class EditarBloco(val bloco: BlocoLinha) : Tela
    data class EditarEtiqueta(val etiqueta: Etiqueta, val foto: Foto? = null) : Tela
    data class Visor(val imagens: List<Original>) : Tela
}

/** Estado do app e tudo o que as telas e as páginas do site podem fazer. */
@SuppressLint("StaticFieldLeak") // O contexto é o do aplicativo inteiro, que dura tanto quanto esta classe.
@OptIn(ExperimentalCoroutinesApi::class)
class Central(
    private val contexto: Context, val biblioteca: Biblioteca, fabrica: Fabrica, val imagens: Imagens,
    /** Só o app publicado procura versões novas. */
    val atualizacao: Atualizacao? = if (BuildConfig.PUBLICADA) Atualizacao(File(contexto.cacheDir, "atualizacao"), BuildConfig.VERSION_NAME) else null,
    /** Os testes de tela põem uma câmera de mentira. */
    val novaLente: (Context, LifecycleOwner, Window?) -> Lente = ::LenteDoAparelho,
) : ViewModel() {
    var site: Site? = null
        private set
    val situacao = mutableStateMapOf<Long, Situacao>()
    val andamentos = mutableStateMapOf<Long, Andamento>()
    val pilha = mutableStateListOf<Tela>()
    /** Painel aberto em folha, no celular. Em tela larga ele fica sempre ao lado. */
    var painel by mutableStateOf<Aba?>(null)
    var aba by mutableStateOf(Aba.PROMPTS)
    var recado by mutableStateOf<Recado?>(null)
        private set
    var fecharVideo: (() -> Unit)? by mutableStateOf(null)
    var pronta by mutableStateOf(false)
        private set

    val sincronia = Sincronia(contexto, biblioteca, fabrica) { site?.varias != false }
    private var avisou = false

    private fun <T> Flow<T>.guardar(inicial: T): StateFlow<T> = stateIn(viewModelScope, SharingStarted.Eagerly, inicial)
    private val qual = MutableStateFlow(0L)
    val ativa: StateFlow<Long> = qual
    val contas = biblioteca.contas.guardar(emptyList())
    val preferencias = biblioteca.preferencias.guardar(emptyMap())
    val perfis = qual.flatMapLatest(biblioteca::verPerfis).guardar(emptyList())
    val prompts = qual.flatMapLatest(biblioteca::verPrompts).guardar(emptyList())
    val ultima = qual.flatMapLatest(biblioteca::verUltima).guardar(null)
    val inicio = qual.flatMapLatest(biblioteca::verInicio).guardar(null)
    val fotos = qual.flatMapLatest(biblioteca::verFotos).guardar(emptyList())
    val blocos = biblioteca.blocos.guardar(emptyList())
    val etiquetas = biblioteca.etiquetas.guardar(emptyList())
    private val extras = fabrica.extras

    /** A foto de exemplo do bloco. `null` se ele é da pessoa. */
    fun miniatura(b: BlocoLinha) = extras[b.texto]?.let { DoApp(contexto.assets, "blocos/${it.mini}.webp") }
    fun completo(b: BlocoLinha) = extras[b.texto].let { BlocoCompleto(b.id, b.grupo, b.texto, it?.tipo, it?.video) }

    private val avisos = HashMap<Long, Job>()
    private val usadaEm = HashMap<Long, Long>()
    private val caiuEm = HashMap<Long, Long>()

    fun escolha(chave: String) = preferencias.value[chave] ?: DE_FABRICA[chave].orEmpty()

    /** Chamado uma vez por abertura, com as páginas prontas para uso. */
    suspend fun preparar() {
        Textos.mudar(biblioteca.preferencia("idioma") ?: "sistema")
        biblioteca.preparar()
        val lista = contas.first { it.isNotEmpty() }
        val salva = biblioteca.preferencia("ativa")?.toLongOrNull()
        if (qual.value == 0L) qual.value = lista.firstOrNull { it.id == salva }?.id ?: lista.first().id
        pronta = true
    }

    fun ligar(paginas: Site) {
        site = paginas
        viewModelScope.launch { preparar(); trocar(qual.value, avisa = false); while (site === paginas) { delay(UM_MINUTO); fecharParadas(); procurarSozinha() } }
    }
    fun desligar(paginas: Site) { if (site === paginas) site = null }

    // ---------- Versão nova ----------
    private var procurouAqui = 0L

    /** Um minuto depois de abrir e, com o app aberto, uma vez por dia. Pelos dados do celular, só avisa: não gasta o plano da pessoa. */
    private suspend fun procurarSozinha() {
        val a = atualizacao ?: return
        val agora = System.currentTimeMillis()
        if (agora - procurouAqui < UM_DIA) return
        procurarVersao()
        if (a.estado.value.fase == FaseDaVersao.NOVA && escolha("atualizar") == "sim" && contexto.getSystemService(ConnectivityManager::class.java)?.isActiveNetworkMetered == false) a.baixar()
        val v = a.estado.value
        if (v.fase == FaseDaVersao.PRONTA) recado(Recado(t("fase_pronta", "v" to v.nome), acao = t("instalar")) { instalar() })
        else if (v.fase == FaseDaVersao.NOVA) recado(Recado(t("fase_nova", "v" to v.nome), acao = t("baixarVersao")) { fazer { a.baixar() } })
    }
    suspend fun procurarVersao() {
        procurouAqui = System.currentTimeMillis()
        atualizacao?.procurar()
        if (atualizacao?.estado?.value?.fase != FaseDaVersao.FALHOU) biblioteca.definir("procurou", procurouAqui.toString())
    }
    /** Abre o instalador do Android, que pede a confirmação e, na primeira vez, a permissão. */
    fun instalar() {
        val f = atualizacao?.arquivo ?: return
        try {
            contexto.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(FileProvider.getUriForFile(contexto, "${contexto.packageName}.arquivos", f), "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION))
        } catch (_: ActivityNotFoundException) { erro("interno") }
    }

    // ---------- Recados e telas ----------
    fun recado(chave: String, vararg v: Pair<String, Any?>) { recado = Recado(t(chave, *v)) }
    fun recado(r: Recado) { recado = r }
    fun recadoVisto(r: Recado) { if (recado === r) recado = null }
    fun erro(codigo: String) { recado = Recado(textoDoErro(codigo), erro = true) }

    /** Faz algo no banco e mostra o erro, se houver, com o texto certo. */
    fun fazer(f: suspend () -> Unit) = viewModelScope.launch {
        try { f() } catch (e: CancellationException) { throw e } catch (e: Falha) { erro(e.codigo) } catch (_: Exception) { erro("interno") }
    }

    /** A página do navegador do sistema na loja, ou no site dela, em celulares sem loja. */
    fun abrirLoja() {
        for (onde in listOf("market://details?id=", "https://play.google.com/store/apps/details?id="))
            try { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(onde + "com.google.android.webview")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return } catch (_: ActivityNotFoundException) { }
        erro("interno")
    }
    fun abrir(t: Tela) { painel = null; pilha.add(t) }
    fun fechar() { pilha.removeLastOrNull() }

    fun abrirPainel(conta: Long, qualAba: Aba?) {
        if (conta != qual.value) falha("ocupado")
        if (qualAba == null) novoPerfil() else { aba = qualAba; painel = qualAba }
    }

    // ---------- Contas ----------
    val conta get() = contas.value.firstOrNull { it.id == qual.value }
    fun nomeDe(c: Conta) = c.apelido ?: c.nome ?: t("conta", "n" to c.id)

    fun trocar(id: Long, avisa: Boolean = true) {
        val c = contas.value.firstOrNull { it.id == id } ?: return
        usadaEm[qual.value] = System.currentTimeMillis()
        val outra = qual.value != id
        qual.value = id
        andamentos[id]?.let { andamentos[id] = it.copy(pronta = false) }
        site?.mostrar(c)
        observar(id)
        if (outra && avisa) site?.rodar(id, "window.__multiPicsart?.voceEsta(${JSONObject.quote(nomeDe(c))}, $id)")
        viewModelScope.launch { biblioteca.definir("ativa", id.toString()) }
    }

    /** Mantém a página da conta em dia com perfis e etiquetas. */
    private fun observar(id: Long) {
        if (avisos[id]?.isActive == true) return
        avisos[id] = viewModelScope.launch { biblioteca.paraOSite(id).collect { site?.rodar(id, "window.__multiPicsart?.perfis($it)") } }
    }

    fun adicionarConta() = fazer {
        if (site?.varias == false) falha("sem_perfis")
        val id = biblioteca.adicionarConta() ?: falha("limite")
        contas.first { l -> l.any { it.id == id } }
        trocar(id)
    }

    fun removerConta(id: Long, copiarPara: Long?) = fazer {
        val perfil = biblioteca.removerConta(id, copiarPara) ?: return@fazer
        biblioteca.definir(APAGAR, (perfisParaApagar() + perfil).joinToString(","))
        imagens.esquecer(id)
        referencias.abandonar(id)
        site?.esquecer(id, perfil)
        andamentos.remove(id)
        val lista = contas.first { l -> l.none { it.perfil == perfil } && l.isNotEmpty() }
        if (qual.value == id) { qual.value = 0; trocar(lista.first().id, avisa = false) }
    }
    /** O próprio Android limpa contas, sessões, banco e arquivos, e fecha o app. Nada disso vai para o PC. */
    fun apagarTudo() { if (contexto.getSystemService(ActivityManager::class.java)?.clearApplicationUserData() != true) erro("interno") }
    suspend fun perfisParaApagar() = biblioteca.preferencia(APAGAR).orEmpty().split(',').filter { it.isNotEmpty() }
    suspend fun perfilApagado(p: String) = biblioteca.definir(APAGAR, (perfisParaApagar() - p).joinToString(","))

    fun fechou(id: Long) { situacao.remove(id); avisos.remove(id)?.cancel() }

    /** A página caiu. Se for a da frente, abre de novo, mas não fica tentando sem parar. */
    fun paginaCaiu(id: Long) {
        val agora = System.currentTimeMillis()
        val repetida = agora - (caiuEm.put(id, agora) ?: 0) < 20_000
        if (id != qual.value) return
        if (repetida) situacao[id] = Situacao.ERRO else trocar(id, avisa = false)
    }
    fun tentarDeNovo(id: Long) { if (site?.aberta(id) == true) site?.recarregar(id) else trocar(id, avisa = false) }

    /** Fecha a página de uma conta. Com texto, anexo ou geração em andamento, só se a pessoa confirmar. */
    fun liberar(id: Long, mesmoAssim: Boolean = false, ocupada: () -> Unit = {}) {
        val s = site ?: return
        if (!s.aberta(id)) return
        if (mesmoAssim || andamentos[id]?.andando != true) s.rodar(id, "!!window.__multiPicsart?.ocupada()") { r -> if (mesmoAssim || r != "true") s.liberar(id) else ocupada() } else ocupada()
    }

    private fun fecharParadas() {
        val limite = escolha("memoria").toLongOrNull() ?: return
        fecharOutras { System.currentTimeMillis() - (usadaEm[it] ?: 0) > limite * UM_MINUTO }
    }
    fun fecharOutras(quais: (Long) -> Boolean = { true }) = contas.value.map { it.id }.filter { it != qual.value && quais(it) }.forEach { liberar(it) }

    // ---------- Câmera e galeria, como referência ----------
    val referencias = Referencias(contexto)
    /** Onde cabe uma referência na página da frente. `null` enquanto ela não responde. */
    var espacos by mutableStateOf<Espacos?>(null)
        private set
    /** A câmera aberta agora, e o que os botões de volume fazem com ela. */
    var camera: Lente? = null
    var disparo: (() -> Unit)? = null
    private var pergunta: Job? = null

    fun abrirCamera() {
        if (Tela.Camera in pilha) return
        abrir(Tela.Camera)
        perguntarEspacos()
    }
    fun perguntarEspacos() {
        espacos = null
        pergunta?.cancel()
        pergunta = viewModelScope.launch {
            site?.rodar(qual.value, "window.__multiPicsart?.referencias()")
            delay(ESPERA_ESPACOS)
            espacos = Espacos(emptyList(), false)
        }
    }
    fun espacosDaPagina(conta: Long, e: Espacos) {
        if (conta != qual.value || Tela.Camera !in pilha) return
        pergunta?.cancel()
        espacos = e
    }
    /** Fecha a câmera e entrega o arquivo à página, que o põe no campo como a pessoa faria. */
    fun referenciar(tomada: Tomada, espaco: Espaco) {
        val conta = qual.value
        val pedido = referencias.entregar(conta, tomada, espaco)
        pilha.remove(Tela.Camera)
        val pagina = site ?: return
        pagina.rodar(conta, "window.__multiPicsart ? (window.__multiPicsart.referenciar($pedido), true) : false") { foi ->
            if (foi == "false") { referencias.fim(conta, pedido.getInt("id")); erro("referencia") }
        }
    }

    // ---------- Pedidos das páginas ----------
    suspend fun dadosDoSite(conta: Long) = JSONObject(biblioteca.paraOSite(conta).first())
    fun avisar(conta: Long, chave: String, dados: JSONObject = JSONObject(), tipo: String = "ok") { site?.rodar(conta, "window.__multiPicsart?.aviso(${JSONObject.quote(chave)}, ${JSONObject.quote(tipo)}, $dados)") }

    fun andamento(conta: Long, andando: Boolean, acabou: Boolean) {
        val antes = andamentos[conta] ?: Andamento()
        andamentos[conta] = Andamento(andando, conta != qual.value && (acabou || antes.pronta))
    }

    fun salvarDaFoto(conta: Long, texto: String, config: Config?) {
        if (conta != qual.value) falha("ocupado")
        if (texto.isBlank() && config != null) { abrir(Tela.EditarPerfil(Perfil(null, "", config))); return }
        // Se um perfil igual já existe, o prompt se liga a ele em vez de criar outro.
        val igual = config?.let { c -> perfis.value.firstOrNull { it.config == c } }
        abrir(Tela.EditarPrompt(Prompt(null, texto.replace(Regex("\\s+"), " ").trim().take(40), texto, igual?.id), config.takeIf { igual == null }))
    }
    fun novaEtiqueta(conta: Long, foto: Foto) {
        if (conta != qual.value) falha("ocupado")
        abrir(Tela.EditarEtiqueta(Etiqueta(0, "", etiquetas.value.size % 8), foto))
    }

    fun compartilhar(o: Original) = contexto.startActivity(imagens.compartilhar(o).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    fun verImagens(l: List<Original>) = abrir(Tela.Visor(l))

    suspend fun baixar(conta: Long, o: Original, pedido: String?, menos: Int): String {
        val formato = pedido ?: escolha("formato").let { if (it == "ultimo") escolha("ultimoFormato") else it }
        if (formato !in FORMATOS) falha("acao")
        if (menos > 0) avisar(conta, "reduzindo", tipo = "espera") else if (formato != "original") avisar(conta, "convertendo", tipo = "espera")
        val aviso = imagens.baixar(o, formato, menos)
        if (menos == 0) definir("ultimoFormato", formato)
        return aviso
    }
    fun baixarVideo(url: String, nome: String) {
        if (!doPicsart(url)) falha("url")
        (site ?: falha("interno")).baixarArquivo(url, nome.replace(Regex("[\\\\/:*?\"<>|]"), "_"), null)
    }
    fun mandarFormatos(conta: Long) {
        val padrao = escolha("formato").let { if (it == "ultimo") escolha("ultimoFormato") else it }
        site?.rodar(conta, "window.__multiPicsart?.formatos(${JSONObject.quote(padrao)}, ${JSONObject.quote(escolha("ultimoFormato"))})")
    }

    // ---------- Do painel para a página ----------
    private fun usar(pedido: JSONObject) {
        painel = null
        site?.rodar(qual.value, "window.__multiPicsart?.usar($pedido)")
    }
    fun usarPerfil(p: Perfil) = usar(JSONObject().put("perfil", p.json()))
    /** Põe o bloco no texto, ou tira se ele já estiver lá. Com `tirar`, só tira: um ou vários de uma vez. */
    fun usarBlocos(ids: List<Long>, tirar: Boolean = false) {
        val (lista, resto) = blocos.value.map(::completo).partition { it.id in ids }
        if (lista.isEmpty()) return
        // Os que dividem alguma frase com estes: ela não sai do texto se um deles estiver em uso.
        val minhas = lista.flatMap { it.textos }.flatMap(::frasesDe).toSet()
        val outros = resto.flatMap { it.textos }.filter { x -> frasesDe(x).any(minhas::contains) }
        val pedido = JSONObject().put("tirar", tirar).put("outros", JSONArray(outros))
            .put("blocos", JSONArray(lista.map { JSONObject().put("texto", it.texto).put("video", it.video ?: JSONObject.NULL) }))
        site?.rodar(qual.value, "window.__multiPicsart?.usar($pedido)")
    }
    fun usarHistorico(f: Feito) = usar(JSONObject().put("perfil", f.config.json()).put("texto", f.texto).put("como", "substituir"))
    fun usarPrompt(p: Prompt, texto: String, valores: Map<String, String>, juntar: Boolean) = fazer {
        if (texto.isBlank()) falha("sem_texto")
        val perfil = biblioteca.usarPrompt(qual.value, p.id ?: falha("sumiu"), valores.filterValues { it.isNotEmpty() })
        usar(JSONObject().put("perfil", perfil?.json() ?: JSONObject.NULL).put("texto", texto).put("como", if (juntar) "juntar" else "substituir"))
    }
    /** `acao`: copiar, baixar ou ver. */
    fun fotoAcao(f: Foto, acao: String) {
        painel = null
        val j = JSONObject().put("url", f.url).put("previa", f.previa ?: JSONObject.NULL).put("nome", f.nome)
        site?.rodar(qual.value, "window.__multiPicsart?.foto($j, ${JSONObject.quote(acao)})")
    }
    fun novoPerfil() {
        val c = ultima.value?.config?.takeIf { it.modo in MODOS }
        if (c == null) recado("semAtual") else abrir(Tela.EditarPerfil(Perfil(null, "", c)))
    }

    // ---------- Preferências e arquivo ----------
    suspend fun definir(chave: String, valor: String) {
        biblioteca.definir(chave, valor)
        preferencias.first { it[chave] == valor }
        valeu(chave)
    }
    fun preferir(chave: String, valor: String) = fazer { if (escolha(chave) != valor) definir(chave, valor) }

    /** Aplica nas telas e páginas o que acabou de mudar. */
    private suspend fun valeu(chave: String) {
        when (chave) {
            "idioma" -> { Textos.mudar(escolha("idioma")); biblioteca.traduzirExemplos(); site?.mudouIdioma() }
            "formato", "ultimoFormato" -> contas.value.forEach { mandarFormatos(it.id) }
        }
    }
    suspend fun preferenciasMudaram() {
        preferencias.first { m -> m == biblioteca.preferencias.first() }
        valeu("idioma"); valeu("formato")
    }

    // ---------- Sincronização com o PC ----------
    /** Enquanto o app está na frente. */
    suspend fun sincronizar() { pronta(); sincronia.manter(::sincronizou, ::erro) }
    private suspend fun pronta() { contas.first { it.isNotEmpty() } }

    /** O ícone mostra toda troca. O aviso só aparece quando algo mudou aqui, na primeira troca e quando a pessoa pediu. */
    private suspend fun sincronizou(f: Feita, pedida: Boolean = false) {
        if (f.preferencias) preferenciasMudaram()
        when {
            f.recebeu -> recado("sincroniaRecebeu")
            f.enviou && (pedida || !avisou) -> recado("sincroniaEnviou")
            pedida -> recado("sincroniaCerta")
        }
        if (f.trocou) avisou = true
    }
    private suspend fun sincronizou(f: Feita) = sincronizou(f, false)
    fun sincronizarAgora() { fazer { sincronizou(sincronia.rodar(), true) } }
    suspend fun conectarPc(codigo: String) {
        val nome = sincronia.parear(codigo)
        if (pilha.lastOrNull() == Tela.ConectarPc) fechar()
        recado("conectado", "nome" to nome)
        sincronizou(sincronia.rodar(), true)
    }

    suspend fun exportar(destino: Uri, conta: Long?) {
        val texto = biblioteca.tudo(conta).let { if (conta == null) it else it.copy(preferencias = emptyMap()) }.json().toString(1)
        withContext(Dispatchers.IO) {
            try { (contexto.contentResolver.openOutputStream(destino, "wt") ?: falha("gravar")).use { it.write(texto.toByteArray()) } } catch (_: Exception) { falha("gravar") }
        }
    }
    suspend fun lerArquivo(origem: Uri): Tudo = withContext(Dispatchers.IO) {
        val bytes = try { contexto.contentResolver.openInputStream(origem)?.use { it.lerAte(MAX_ARQUIVO + 1) } } catch (_: Exception) { null }
        if (bytes == null || bytes.size > MAX_ARQUIVO) falha("arquivo")
        Tudo.ler(bytes.decodeToString())
    }
    suspend fun importar(tudo: Tudo, conta: Long?, comPreferencias: Boolean) {
        val n = biblioteca.importar(tudo, conta, comPreferencias)
        if (comPreferencias) preferenciasMudaram()
        recado("importado", "n" to n)
    }
}

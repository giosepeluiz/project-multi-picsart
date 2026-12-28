package com.giosepeluiz.multipicsart.web

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.net.Uri
import android.os.Environment
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.net.toUri
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import androidx.webkit.ProfileStore
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.giosepeluiz.multipicsart.BuildConfig
import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.dados.Conta
import com.giosepeluiz.multipicsart.dados.doPicsart
import com.giosepeluiz.multipicsart.texto.Textos
import kotlinx.coroutines.launch
import org.json.JSONObject

private const val INICIO = "https://picsart.com/ai-playground/app"
private val ORIGENS = setOf("https://picsart.com", "https://*.picsart.com")
private val ENTRADAS = listOf("accounts.google.com", "appleid.apple.com", "facebook.com")

/** Situação da página de uma conta, para a tela mostrar o carregamento ou o erro. */
enum class Situacao { CARREGANDO, PRONTA, ERRO, ANTIGO }

/** O que as telas pedem às páginas do PicsArt. Nos testes, uma versão que só anota os pedidos. */
interface Site {
    val varias: Boolean
    fun mostrar(conta: Conta)
    fun rodar(conta: Long, js: String, resposta: (String) -> Unit = {})
    fun recarregar(conta: Long)
    fun aberta(conta: Long): Boolean
    /** Fecha a página e devolve a memória. O login continua no perfil. */
    fun liberar(conta: Long)
    fun esquecer(conta: Long, perfil: String)
    fun mudouIdioma()
    fun baixarArquivo(url: String, nome: String, tipo: String?)
    fun voltar(conta: Long, semVolta: () -> Unit)
}

/** Uma página do PicsArt por conta, cada uma com o próprio perfil do navegador: cookies e login nunca se misturam. */
@SuppressLint("RequiresFeature") // Conferidos em `varias` e `serve`, que o Lint não acompanha.
class Paginas(private val atividade: ComponentActivity, private val central: Central) : Site {
    private class Aberta(val web: WebView, var script: ScriptHandler?, var conferirIdioma: Int = 0)

    val area = FrameLayout(atividade).apply { setBackgroundColor(Color.BLACK) }
    private val ponte = Ponte(central)
    private val abertas = mutableMapOf<Long, Aberta>()
    private val pagina = atividade.assets.open("pagina.js").bufferedReader().use { it.readText() }
    private var arquivos: ValueCallback<Array<Uri>>? = null
    private val escolher = atividade.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        arquivos?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        arquivos = null
    }

    /** Navegador do sistema sem perfis separados: uma conta só, para nunca misturar logins. */
    override val varias = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)

    init {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        // Contas removidas: o perfil em uso só pode ser apagado depois de o app fechar.
        atividade.lifecycleScope.launch {
            if (varias) for (p in central.perfisParaApagar()) try { ProfileStore.getInstance().deleteProfile(p); central.perfilApagado(p) } catch (_: IllegalStateException) { }
        }
    }

    /** Sem estes dois recursos, o navegador do sistema não conversa com o app nem abriria o PicsArt. */
    private val serve = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)

    override fun mostrar(conta: Conta) {
        if (!serve) { central.situacao[conta.id] = Situacao.ANTIGO; return }
        abertas.getOrPut(conta.id) { criar(conta) }
        for ((id, a) in abertas) {
            val vez = id == conta.id
            a.web.visibility = if (vez) View.VISIBLE else View.INVISIBLE
            if (vez) a.web.onResume()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun criar(conta: Conta): Aberta {
        val w = WebView(atividade)
        if (varias) WebViewCompat.setProfile(w, conta.perfil)
        w.setBackgroundColor(Color.BLACK)
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            useWideViewPort = true
            loadWithOverviewMode = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = false
            setGeolocationEnabled(false)
            textZoom = 100
        }
        WebViewCompat.addWebMessageListener(w, "mpPonte", ORIGENS) { _, m, origem, principal, resposta ->
            val texto = m.data
            if (principal && texto != null && doPicsart(origem.toString())) atividade.lifecycleScope.launch { ponte.receber(conta.id, texto)?.let(resposta::postMessage) }
        }
        w.webViewClient = Cliente(conta.id)
        w.webChromeClient = Janela(conta.id)
        w.setDownloadListener { url, _, disposicao, tipo, _ -> baixarDoSite(conta.id, url, disposicao, tipo) }
        area.addView(w, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        central.situacao[conta.id] = Situacao.CARREGANDO
        val a = Aberta(w, porNaAbertura(w))
        w.loadUrl(INICIO)
        return a
    }

    /** O código da página já leva os textos e o idioma em uso. */
    private fun abertura() = pagina + "\nif (window.top === window) { ${textos()} }"
    private fun porNaAbertura(w: WebView) = WebViewCompat.addDocumentStartJavaScript(w, abertura(), ORIGENS)
    private fun textos() = "window.__multiPicsart?.textos(${Textos.daPagina()}, ${JSONObject.quote(central.escolha("idioma"))});"

    override fun mudouIdioma() {
        for (a in abertas.values) {
            a.script?.remove()
            a.script = porNaAbertura(a.web)
            a.conferirIdioma = 3
            a.web.evaluateJavascript(textos() + "window.__multiPicsart?.linguaMudou();", null)
        }
    }

    override fun rodar(conta: Long, js: String, resposta: (String) -> Unit) { abertas[conta]?.web?.evaluateJavascript(js) { resposta(it.orEmpty()) } }
    override fun aberta(conta: Long) = conta in abertas

    override fun recarregar(conta: Long) {
        val w = abertas[conta]?.web ?: return
        central.situacao[conta] = Situacao.CARREGANDO
        if (w.url.isNullOrEmpty() || w.url == "about:blank") w.loadUrl(INICIO) else w.reload()
    }

    override fun liberar(conta: Long) {
        val a = abertas.remove(conta) ?: return
        area.removeView(a.web)
        a.web.destroy()
        central.fechou(conta)
    }

    override fun esquecer(conta: Long, perfil: String) {
        liberar(conta)
        if (!varias) return
        // Sai da conta já: o perfil em si é apagado na próxima abertura.
        ProfileStore.getInstance().getProfile(perfil)?.apply {
            cookieManager.removeAllCookies(null)
            webStorage.deleteAllData()
        }
    }

    /** Fecha o que estiver aberto no site, depois volta uma página. Sem mais nada, quem chamou decide. */
    override fun voltar(conta: Long, semVolta: () -> Unit) {
        val w = abertas[conta]?.web ?: return semVolta()
        w.evaluateJavascript("!!window.__multiPicsart?.voltar()") { fechou ->
            if (fechou == "true") return@evaluateJavascript
            if (w.canGoBack()) w.goBack() else semVolta()
        }
    }

    fun destruir() {
        abertas.keys.toList().forEach(::liberar)
    }

    private fun abrirFora(uri: Uri) {
        if (uri.scheme != "https" && uri.scheme != "mailto") return
        try { atividade.startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (_: ActivityNotFoundException) { central.recado("semNavegador") }
    }

    /** Download que o próprio site começou, como um vídeo. */
    private fun baixarDoSite(conta: Long, url: String, disposicao: String?, tipo: String?) {
        val nome = URLUtil.guessFileName(url, disposicao, tipo)
        if (url.startsWith("blob:")) {
            rodar(conta, "window.__mpArquivo?.(${JSONObject.quote(url)}, ${JSONObject.quote(if (url.endsWith(nome.substringBeforeLast('.'))) "PicsArt.${nome.substringAfterLast('.')}" else nome)})")
        } else if (doPicsart(url)) {
            baixarArquivo(url, nome, tipo)
            central.recado("baixandoArquivo", "nome" to nome)
        }
    }

    /** O próprio Android baixa e avisa quando termina: um vídeo grande continua mesmo com o app fechado. */
    override fun baixarArquivo(url: String, nome: String, tipo: String?) {
        val pedido = DownloadManager.Request(url.toUri()).setTitle(nome).setMimeType(tipo)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Multi PicsArt/$nome")
        atividade.getSystemService(DownloadManager::class.java).enqueue(pedido)
    }

    private inner class Cliente(private val conta: Long) : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (!request.isForMainFrame || doPicsart(request.url.toString())) return false
            val casa = request.url.host.orEmpty()
            if (ENTRADAS.any { casa == it || casa.endsWith(".$it") } && ("login" in request.url.toString() || "oauth" in request.url.toString() || casa.startsWith("accounts.") || casa.startsWith("appleid."))) {
                central.avisar(conta, "loginExterno", tipo = "erro")
            } else {
                abrirFora(request.url)
            }
            return true
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
            central.imagens.abandonar(conta)
            central.referencias.abandonar(conta)
        }

        override fun onPageFinished(view: WebView, url: String?) {
            if (central.situacao[conta] == Situacao.CARREGANDO) central.situacao[conta] = Situacao.PRONTA
            central.mandarFormatos(conta)
            // Trocado enquanto a página chegava: o aviso de `mudouIdioma` pode ter se perdido.
            // O limite impede a página de recarregar em círculo.
            abertas[conta]?.takeIf { it.conferirIdioma > 0 }?.let {
                it.conferirIdioma--
                it.web.evaluateJavascript(textos() + "window.__multiPicsart?.linguaCerta();", null)
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) central.situacao[conta] = Situacao.ERRO
        }

        /** O sistema fechou a página para ganhar memória, ou ela travou: abre de novo se estiver à vista. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            liberar(conta)
            central.paginaCaiu(conta)
            return true
        }
    }

    private inner class Janela(private val conta: Long) : WebChromeClient() {
        private var video: View? = null
        private var fechar: CustomViewCallback? = null

        override fun onProgressChanged(view: WebView, progresso: Int) {
            if (progresso >= 70 && central.situacao[conta] == Situacao.CARREGANDO) central.situacao[conta] = Situacao.PRONTA
        }

        override fun onShowFileChooser(view: WebView, resposta: ValueCallback<Array<Uri>>, opcoes: FileChooserParams): Boolean {
            arquivos?.onReceiveValue(null)
            arquivos = resposta
            return try { escolher.launch(opcoes.createIntent()); true } catch (_: ActivityNotFoundException) { arquivos = null; false }
        }

        override fun onShowCustomView(view: View, aoFechar: CustomViewCallback) {
            if (video != null) { aoFechar.onCustomViewHidden(); return }
            video = view
            fechar = aoFechar
            (atividade.window.decorView as FrameLayout).addView(view, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            WindowCompat.getInsetsController(atividade.window, view).apply {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsetsCompat.Type.systemBars())
            }
            atividade.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_USER
            central.fecharVideo = { onHideCustomView() }
        }

        override fun onHideCustomView() {
            val v = video ?: return
            (atividade.window.decorView as FrameLayout).removeView(v)
            WindowCompat.getInsetsController(atividade.window, atividade.window.decorView).show(WindowInsetsCompat.Type.systemBars())
            atividade.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            video = null
            central.fecharVideo = null
            fechar?.onCustomViewHidden()
        }
    }
}

package com.giosepeluiz.multipicsart

import android.app.Application
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.text.TextLayoutResult
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import com.giosepeluiz.multipicsart.atualizacao.Atualizacao
import com.giosepeluiz.multipicsart.dados.Banco
import com.giosepeluiz.multipicsart.dados.Biblioteca
import com.giosepeluiz.multipicsart.dados.BlocoLinha
import org.junit.Assert.assertTrue
import org.json.JSONObject
import com.giosepeluiz.multipicsart.dados.Ultima
import com.giosepeluiz.multipicsart.dados.Conta
import com.giosepeluiz.multipicsart.dados.Etiqueta
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.dados.Foto
import com.giosepeluiz.multipicsart.dados.Prompt
import com.giosepeluiz.multipicsart.imagem.Imagens
import com.giosepeluiz.multipicsart.imagem.Miniaturas
import com.giosepeluiz.multipicsart.imagem.Motor
import com.giosepeluiz.multipicsart.imagem.Original
import com.giosepeluiz.multipicsart.sincronia.Estado
import com.giosepeluiz.multipicsart.sincronia.Fase
import com.giosepeluiz.multipicsart.tela.Aba
import com.giosepeluiz.multipicsart.tela.MultiPicsArt
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.t
import com.giosepeluiz.multipicsart.web.Site
import com.giosepeluiz.multipicsart.web.Situacao
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.ParameterizedRobolectricTestRunner.Parameters
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.security.MessageDigest
import kotlin.math.roundToInt

/** Página de mentira no lugar do PicsArt: as telas do app são o que se confere aqui. */
private class SiteFalso(private val central: Central) : Site {
    override val varias = true
    override fun mostrar(conta: Conta) { central.situacao[conta.id] = Situacao.PRONTA }
    var ultimo = ""
    override fun rodar(conta: Long, js: String, resposta: (String) -> Unit) { ultimo = js; resposta("null") }
    override fun recarregar(conta: Long) = Unit
    override fun aberta(conta: Long) = true
    override fun liberar(conta: Long) = Unit
    override fun esquecer(conta: Long, perfil: String) = Unit
    override fun mudouIdioma() = Unit
    override fun baixarArquivo(url: String, nome: String, tipo: String?) = Unit
    override fun voltar(conta: Long, semVolta: () -> Unit) = semVolta()
}

/**
 * Todas as telas em vários tamanhos: nada cortado, nada menor que um dedo, todo botão com nome.
 * Com `MP_FOTOS=<pasta>` guarda uma captura de cada uma. `MP_FUNDO` é a imagem mostrada no lugar do site.
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TelasTest(private val aparelho: String, private val medidas: String, private val fonte: String, private val tema: String, private val idioma: String) {
    companion object {
        @JvmStatic @Parameters(name = "{0}") fun aparelhos() = listOf(
            arrayOf("celular", "w412dp-h892dp-night-xhdpi", "medio", "escuro", "pt-BR"),
            arrayOf("pequeno", "w320dp-h568dp-notnight-xhdpi", "muito-grande", "claro", "es"),
            arrayOf("deitado", "w800dp-h360dp-land-night-xhdpi", "medio", "escuro", "en"),
            arrayOf("dobravel", "w673dp-h841dp-notnight-xhdpi", "grande", "claro", "pt-PT"),
            arrayOf("tablet", "w1280dp-h800dp-land-night-mdpi", "medio", "escuro", "pt-BR"),
        )
    }
    @get:Rule val regra = createEmptyComposeRule()
    private val problemas = mutableListOf<String>()
    private lateinit var central: Central

    /** Um degradê, ou os desenhos de `MP_FUNDO`, quando as capturas vão para o README. */
    private fun desenho(i: Int) = System.getenv("MP_FUNDO")?.let { BitmapFactory.decodeFile("$it/foto-$i.png") } ?: Bitmap.createBitmap(320, 320, Bitmap.Config.ARGB_8888).also { b ->
        val cores = listOf(0xFFB06AB3 to 0xFF4568DC, 0xFFFFA17F to 0xFF00223E, 0xFF43CEA2 to 0xFF185A9D, 0xFFFDBB2D to 0xFF22C1C3, 0xFFDD5E89 to 0xFFF7BB97, 0xFF654EA3 to 0xFFEAAFC8)[i % 6]
        Canvas(b).drawPaint(Paint().apply { shader = LinearGradient(0f, 0f, 320f, 320f, cores.first.toInt(), cores.second.toInt(), Shader.TileMode.CLAMP) })
    }

    private suspend fun encher(b: Biblioteca) {
        b.definir("idioma", idioma); b.definir("tema", tema); b.definir("fonte", fonte)
        b.preparar()
        val conta = b.contas.first().first().id
        b.apelidar(conta, "Studio"); b.creditar(conta, 1240, null)
        b.adicionarConta()?.let { b.identificar(it, "@segunda.conta", null) }
        val perfil = b.perfis(conta).first()
        for (i in 0 until 6) b.registrar(conta, "Fachada de casa moderna ao entardecer, luz quente, versão ${i + 1}", perfil.config)
        b.salvarBloco(BlocoLinha(0, "outros", "Mármore", "polished marble surface with thin gold veins, soft reflections"))
        val etiqueta = b.salvarEtiqueta(Etiqueta(0, "Para o cliente", 3))
        for (i in 0 until 6) {
            val f = Foto("https://cdn140.picsart.com/$i.${if (i == 4) "mp4" else "png"}", null, "Imagem ${i + 1}")
            Miniaturas.prontas.put(f.url, desenho(i))
            b.marcar(conta, f, etiqueta, true)
        }
    }

    @Test fun telas() {
        RuntimeEnvironment.setQualifiers(medidas)
        val c = ApplicationProvider.getApplicationContext<Application>()
        Textos.carregar(c)
        val fabrica = Fabrica(c.assets.open("fabrica.json").bufferedReader().use { it.readText() })
        val b = Biblioteca(Banco.naMemoria(c), fabrica)
        runBlocking { encher(b) }
        shadowOf(c.packageManager).addActivityIfNotPresent(android.content.ComponentName(c, ComponentActivity::class.java))
        val apk = ByteArray(1000)
        val versoes = """[{"tag_name":"android-v9.8.0","body":"## Novidades\n- Sincronização mais rápida\n- Correções","assets":[{"name":"Multi-PicsArt-9.8.0-Android.apk","size":1000,"digest":"sha256:${MessageDigest.getInstance("SHA-256").digest(apk).joinToString("") { "%02x".format(it) }}","browser_download_url":"https://github.com/giosepeluiz/x.apk"}]}]"""
        val atualizacao = Atualizacao(File(c.cacheDir, "atualizacao"), "1.0.0") { (if ("api." in it) versoes.toByteArray() else apk).inputStream() }
        central = Central(c, b, fabrica, Imagens(c, java.lang.reflect.Proxy.newProxyInstance(Motor::class.java.classLoader, arrayOf(Motor::class.java)) { _, _, _ -> error("sem imagens neste teste") } as Motor), atualizacao)
        val site = SiteFalso(central)
        ActivityScenario.launch(ComponentActivity::class.java).use { cena ->
            cena.onActivity { a ->
                a.enableEdgeToEdge()
                val fundo = ImageView(a).apply {
                    scaleType = ImageView.ScaleType.CENTER_CROP
                    System.getenv("MP_FUNDO")?.let { File(it, "$aparelho.png") }?.takeIf { it.exists() }?.let { setImageBitmap(BitmapFactory.decodeFile(it.path)) }
                }
                central.ligar(site)
                a.setContent { MultiPicsArt(central, fundo) {} }
            }
            espera { central.pronta && central.prompts.value.isNotEmpty() && central.fotos.value.isNotEmpty() }
            conferir("site")
            val largo = medidas.startsWith("w1280")
            for (aba in Aba.entries) { central.aba = aba; if (!largo) central.painel = aba; conferir("painel-${aba.chave}") }
            central.aba = Aba.BLOCOS
            if (!largo) central.painel = Aba.BLOCOS
            // Segurar a miniatura abre a foto grande, e o botão põe o bloco no texto.
            val bloco = central.blocos.value.first()
            regra.waitForIdle()
            regra.onNodeWithText(bloco.nome).performTouchInput { longClick() }
            espera { regra.onAllNodesWithText(bloco.texto).fetchSemanticsNodes().isNotEmpty() && Miniaturas.pronta(central.miniatura(bloco)?.copy(grande = true)) != null }
            conferir("bloco-ampliado")
            regra.onNodeWithContentDescription(t("fechar")).performClick()
            // A mesma aba só com os nomes.
            runBlocking { b.definir("blocosImagens", "nao") }
            conferir("painel-blocos-nomes")
            // No modo Vídeo, com quatro blocos no texto, dois do mesmo tipo.
            val (orbita, manha, tarde, foto) = listOf("mov-orbita", "manha", "fim-de-tarde", "fotorrealista").map { m -> fabrica.extras.entries.first { it.value.mini == m }.let { it.value.video ?: it.key } }
            runBlocking {
                b.definir("blocosImagens", "sim")
                b.gravarUltima(central.ativa.value, Ultima(null, com.giosepeluiz.multipicsart.dados.Config("seedance-2.5", "Seedance 2.5", mapOf("duration" to 8L, "generateAudio" to true, "draft" to false), 1, "video"), "um gato, $orbita, $foto, $manha, $tarde"))
            }
            espera { regra.onAllNodesWithText(t("blocosEscolhidos", "n" to 4)).fetchSemanticsNodes().isNotEmpty() }
            conferir("blocos-escolhidos")
            regra.onNodeWithText(t("blocosEscolhidos", "n" to 4)).performClick()
            conferir("blocos-escolhidos-lista")
            regra.onNodeWithText(t("blocosTirarTodos")).performScrollTo().performClick()
            assertTrue(site.ultimo, site.ultimo.contains("\"tirar\":true") && listOf(orbita, manha, tarde, foto).all { JSONObject.quote(it).trim('"') in site.ultimo })
            central.painel = null
            val p = Prompt(central.prompts.value.first().id, "Fachada", "Casa [estilo: moderna|clássica] com [detalhe]\nDOOR_NUMBER: [false]\nCAMERA_HEIGHT: [1.6m]", central.perfis.value.first().id, "Obras", true)
            val telas = listOf(
                "usar" to Tela.UsarPrompt(p), "editar" to Tela.EditarPrompt(p), "perfil" to Tela.EditarPerfil(central.perfis.value.first()),
                "bloco" to Tela.EditarBloco(BlocoLinha(0, "luz", "", "")), "etiqueta" to Tela.EditarEtiqueta(central.etiquetas.value.first()),
                "configuracoes" to Tela.Configuracoes, "conectar" to Tela.ConectarPc, "sobre" to Tela.Sobre, "licencas" to Tela.Licencas,
            )
            for ((nome, t) in telas) { central.abrir(t); conferir(nome, rola = true); central.fechar() }
            // Com um PC conectado, em cada situação.
            for (fase in Fase.entries) {
                central.sincronia.agora.value = Estado("ESCRITORIO-PC", true, fase, 1_798_300_000_000, if (fase == Fase.ERRO) "sincronia" else null)
                conferir("sinc-${fase.name.lowercase()}")
            }
            central.abrir(Tela.Configuracoes)
            regra.waitForIdle()
            rolarAte(t("desconectar"))
            conferir("sinc-ligada")
            for (passo in listOf<suspend () -> Unit>({}, { central.procurarVersao() }, { atualizacao.baixar() })) {
                runBlocking { passo() }
                rolarAte(t("atualizar"))
                conferir("versao-${atualizacao.estado.value.fase.texto}")
            }
            for (k in listOf("desconectar", "apagarTudo")) {
                rolarAte(t(k)).performClick()
                conferir("confirma-$k")
                regra.onNodeWithText(t("cancelar")).performClick()
            }
            central.fechar()
            val imagens = (0..1).map { i -> File(c.cacheDir, "$i.png").apply { outputStream().use { desenho(i).compress(Bitmap.CompressFormat.PNG, 100, it) } } }
            central.abrir(Tela.Visor(imagens.mapIndexed { i, f -> Original(1, "https://cdn140.picsart.com/$i.png", f, "Imagem ${i + 1}", "png", 320, 320) }))
            conferir("visor")
            central.fechar()
            central.situacao[central.ativa.value] = Situacao.ERRO
            conferir("sem-pagina")
            central.situacao[central.ativa.value] = Situacao.ANTIGO
            conferir("navegador-antigo")
            central.recado("sincroniaRecebeu")
            conferir("aviso")
        }
        b.banco.close()
        assertEquals("", problemas.distinct().joinToString("\n"))
    }

    private fun espera(certo: () -> Boolean) { regra.waitUntil(15_000) { shadowOf(android.os.Looper.getMainLooper()).idle(); certo() } }

    /** Leva o texto para o meio da tela. O performScrollTo não conta com o título fixo e deixa o alvo embaixo dele. */
    private fun rolarAte(texto: String): SemanticsNodeInteraction {
        val alvo = regra.onNodeWithText(texto)
        val meio = regra.onAllNodes(isRoot()).onFirst().fetchSemanticsNode().size.height / 2f
        regra.onAllNodes(hasScrollAction()).onLast().performSemanticsAction(SemanticsActions.ScrollBy) { it(0f, alvo.fetchSemanticsNode().positionInRoot.y - meio) }
        regra.waitForIdle()
        return alvo
    }

    private fun conferir(nome: String, rola: Boolean = false) {
        regra.waitForIdle()
        olhar(nome)
        foto(nome)
        // O resto de uma tela comprida.
        if (rola) for (i in 2..12) {
            val lista = regra.onAllNodes(hasScrollAction()).fetchSemanticsNodes().firstOrNull { it.config.getOrNull(SemanticsProperties.VerticalScrollAxisRange) != null } ?: break
            val eixo = lista.config[SemanticsProperties.VerticalScrollAxisRange]
            if (eixo.value() >= eixo.maxValue()) break
            lista.config[SemanticsActions.ScrollBy].action?.invoke(0f, lista.size.height * .85f)
            regra.waitForIdle()
            olhar("$nome-$i"); foto("$nome-$i")
        }
    }

    private fun olhar(nome: String) {
        val raizes = regra.onAllNodes(isRoot()).fetchSemanticsNodes()
        for (raiz in raizes) {
            val d = raiz.layoutInfo.density.density
            val largura = raiz.size.width
            fun textoDe(n: SemanticsNode): String = ((n.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()) + n.config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text } + listOfNotNull(n.config.getOrNull(SemanticsProperties.EditableText)?.text)).joinToString(" ")
            fun nomeDe(n: SemanticsNode): String = (listOf(textoDe(n)) + n.children.map(::nomeDe)).joinToString(" ").trim()
            fun andar(n: SemanticsNode) {
                val r = n.boundsInRoot
                val vista = r.width > 0 && r.height > 0
                val quem = nomeDe(n).take(50)
                if (vista && n.config.contains(SemanticsActions.OnClick) && !n.config.contains(SemanticsProperties.Disabled)) {
                    val t = n.touchBoundsInRoot
                    val cortado = r.height < n.size.height - 1 || r.width < n.size.width - 1 // meio fora da rolagem
                    if (!cortado && (t.width < 47.5f * d || t.height < 47.5f * d)) problemas += "$aparelho/$nome: toque de ${(t.width / d).roundToInt()}×${(t.height / d).roundToInt()} em \"$quem\""
                    if (quem.isEmpty()) problemas += "$aparelho/$nome: botão sem nome em $r"
                }
                if (vista && n.positionInRoot.x + n.size.width > largura + 1 && n.config.getOrNull(SemanticsProperties.HorizontalScrollAxisRange) == null && !naRolagemLateral(n)) problemas += "$aparelho/$nome: passa da borda \"$quem\""
                n.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.let { ler ->
                    val l = mutableListOf<TextLayoutResult>()
                    if (ler(l)) l.firstOrNull()?.let { t ->
                        // Reticências são escolha; letra cortada no meio, não.
                        if (t.didOverflowHeight && (0 until t.lineCount).none { i -> t.isLineEllipsized(i) } && !n.config.contains(SemanticsActions.SetText)) problemas += "$aparelho/$nome: texto cortado \"$quem\""
                        if (t.lineCount > 3 && t.size.width < 60 * d && quem.length > 8) problemas += "$aparelho/$nome: texto espremido \"$quem\""
                    }
                }
                n.children.forEach(::andar)
            }
            andar(raiz)
        }
    }
    private fun naRolagemLateral(n: SemanticsNode): Boolean = generateSequence(n.parent) { it.parent }.any { it.config.getOrNull(SemanticsProperties.HorizontalScrollAxisRange) != null }

    /** Junta todas as janelas, porque folhas e menus abrem numa janela própria. */
    private fun foto(nome: String) {
        val pasta = System.getenv("MP_FOTOS") ?: return
        val global = Class.forName("android.view.WindowManagerGlobal")
        val g = global.getMethod("getInstance").invoke(null)
        @Suppress("UNCHECKED_CAST") val vistas = global.getDeclaredField("mViews").apply { isAccessible = true }.get(g) as List<View>
        val m = Bitmap.createBitmap(vistas[0].width, vistas[0].height, Bitmap.Config.ARGB_8888)
        val tela = Canvas(m)
        regra.runOnUiThread {
            for (v in vistas) {
                val p = v.layoutParams as? WindowManager.LayoutParams
                tela.save()
                // Menus dizem onde ficam; janelas de confirmação vão ao centro, com o resto escurecido.
                if (v !== vistas[0] && (v.width < m.width || v.height < m.height)) {
                    if ((p?.x ?: 0) != 0 || (p?.y ?: 0) != 0) tela.translate(p!!.x.toFloat(), p.y.toFloat())
                    else { tela.drawColor(0x99000000.toInt()); tela.translate((m.width - v.width) / 2f, (m.height - v.height) / 2f) }
                }
                v.draw(tela)
                tela.restore()
            }
        }
        File(pasta, "$aparelho-$nome.png").apply { parentFile?.mkdirs() }.outputStream().use { m.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}

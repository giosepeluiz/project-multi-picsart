package com.giosepeluiz.multipicsart

import com.giosepeluiz.multipicsart.atualizacao.Atualizacao
import com.giosepeluiz.multipicsart.atualizacao.Fase
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.io.IOException
import java.security.MessageDigest

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class AtualizacaoTest {
    @get:Rule val pasta = TemporaryFolder()
    private val apk = ByteArray(300_000) { (it * 7).toByte() }
    private val sha = MessageDigest.getInstance("SHA-256").digest(apk).joinToString("") { "%02x".format(it) }
    private var entregue = apk
    private var pedidos = 0

    private fun release(tag: String, pre: Boolean = false, rascunho: Boolean = false, digest: String? = "sha256:$sha", nome: String = "Multi-PicsArt-X-Android.apk", de: String = "https://github.com/giosepeluiz/x/$tag.apk") =
        JSONObject().put("tag_name", tag).put("prerelease", pre).put("draft", rascunho).put("body", "notas de $tag").put("assets", JSONArray().put(JSONObject().put("name", nome).put("digest", digest).put("size", apk.size).put("browser_download_url", de)))
    private fun com(instalada: String, vararg r: JSONObject) = Atualizacao(File(pasta.root, "a"), instalada) { u -> pedidos++; (if (u.contains("api.github.com")) JSONArray(r.toList()).toString().toByteArray() else entregue).inputStream() }

    @Test fun escolheAMaiorPublicada() = runBlocking<Unit> {
        val a = com(
            "1.2.9", release("android-v1.2.10"), release("android-v1.10.0"), release("android-v1.9.0"), release("v9.0.0"), release("android-v3.0.0", pre = true), release("android-v4.0.0", rascunho = true),
            release("android-v5.0.0", digest = null), release("android-v6.0.0", nome = "outro.zip"), release("android-v7.0.0", de = "https://exemplo.com/x.apk"), release("android-v8.0.0-beta"),
        )
        a.procurar()
        assertEquals(Fase.NOVA to "1.10.0", a.estado.value.let { it.fase to it.nome })
        assertEquals("notas de android-v1.10.0", a.estado.value.notas)
    }

    @Test fun igualOuMenorNaoConta() = runBlocking<Unit> {
        val a = com("1.10.0", release("android-v1.10.0"), release("android-v1.9.9"))
        a.procurar()
        assertEquals(Fase.EM_DIA, a.estado.value.fase)
        a.baixar()
        assertEquals(1, pedidos)
    }

    @Test fun baixaConfereENaoBaixaDeNovo() = runBlocking<Unit> {
        val a = com("1.0.0", release("android-v1.1.0"))
        a.procurar(); a.baixar()
        assertEquals(Fase.PRONTA, a.estado.value.fase)
        assertTrue(a.arquivo.readBytes().contentEquals(apk))
        com("1.0.0", release("android-v1.1.0")).let { it.procurar(); assertEquals(Fase.PRONTA, it.estado.value.fase) }
        // Depois de instalada, o arquivo sai.
        com("1.1.0", release("android-v1.1.0")).procurar()
        assertFalse(a.arquivo.exists())
    }

    @Test fun arquivoTrocadoNaoEntra() = runBlocking<Unit> {
        for (ruim in listOf(apk.copyOf().also { it[5]++ }, apk + 1, apk.copyOf(100))) {
            entregue = ruim
            val a = com("1.0.0", release("android-v1.1.0"))
            a.procurar(); a.baixar()
            assertEquals(Fase.FALHOU, a.estado.value.fase)
            assertFalse(a.arquivo.exists())
        }
    }

    @Test fun semInternetFalhaSemEstragar() = runBlocking<Unit> {
        val a = Atualizacao(File(pasta.root, "a"), "1.0.0") { throw IOException() }
        a.procurar()
        assertEquals(Fase.FALHOU, a.estado.value.fase)
        val b = Atualizacao(File(pasta.root, "a"), "1.0.0") { "<html>".byteInputStream() }
        b.procurar()
        assertEquals(Fase.FALHOU, b.estado.value.fase)
    }
}

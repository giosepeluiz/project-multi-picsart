package com.giosepeluiz.multipicsart

import android.app.Application
import android.graphics.BitmapFactory
import androidx.test.core.app.ApplicationProvider
import com.giosepeluiz.multipicsart.dados.Banco
import com.giosepeluiz.multipicsart.dados.Biblioteca
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.dados.Falha
import com.giosepeluiz.multipicsart.dados.Prompt
import com.giosepeluiz.multipicsart.sincronia.Codigo
import com.giosepeluiz.multipicsart.sincronia.Fase
import com.giosepeluiz.multipicsart.sincronia.Feita
import com.giosepeluiz.multipicsart.sincronia.Sincronia
import com.giosepeluiz.multipicsart.texto.Textos
import com.google.zxing.BinaryBitmap
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Este celular contra o app do PC aberto. Quem abre o PC e responde do outro lado é `testes/simulado/sincronia.mjs`. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PcDeVerdadeTest {
    @Test fun `pareia, sincroniza e e desligado pelo PC`() = runBlocking {
        val foto = System.getenv("MP_QR")
        assumeTrue("só com o PC aberto", foto != null)
        val c = ApplicationProvider.getApplicationContext<Application>()
        Textos.carregar(c)
        val fabrica = Fabrica(c.assets.open("fabrica.json").bufferedReader().use { it.readText() })
        val b = Biblioteca(Banco.naMemoria(c), fabrica)
        b.preparar()
        val s = Sincronia(c, b, fabrica) { true }
        val conta = b.contas.first().single().id
        suspend fun titulos() = b.prompts(conta).map { it.titulo }

        // O mesmo desenho que a pessoa vê na tela do PC.
        val m = BitmapFactory.decodeFile(foto)
        val pontos = IntArray(m.width * m.height).also { m.getPixels(it, 0, m.width, 0, 0, m.width, m.height) }
        val codigo = QRCodeReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(m.width, m.height, pontos)))).text
        assertEquals("codigo", try { s.parear(codigo.dropLast(8) + "AAAAAAAA"); "" } catch (e: Falha) { e.codigo })
        val pc = s.parear(codigo)
        assertEquals(pc, s.estado.value.pc)

        b.salvarPrompt(conta, Prompt(null, "Do celular", "um gato [animal]"))
        val f = s.rodar()
        assertTrue("$f", f.enviou && f.recebeu)
        assertTrue("Do PC" in titulos())
        assertEquals(Fase.CERTA, s.estado.value.fase)
        assertEquals(Feita(), s.rodar())

        // O PC viu o prompt daqui, mudou o tema e apagou o dele.
        withTimeout(20_000) { while (b.preferencia("tema") != "claro" || "Do PC" in titulos()) { s.rodar(); delay(200) } }
        assertTrue("Do celular" in titulos())

        // A porta mudou: acha o PC de novo perguntando na rede.
        val guardado = JSONObject(b.preferencia("sincroniaPc")!!)
        val porta = guardado.getInt("porta")
        b.definir("sincroniaPc", guardado.put("porta", 9).toString())
        s.rodar()
        assertEquals(porta, JSONObject(b.preferencia("sincroniaPc")!!).getInt("porta"))
        // Outro computador no mesmo endereço não passa.
        b.definir("sincroniaPc", JSONObject(b.preferencia("sincroniaPc")!!).put("impressao", "AAAA").toString())
        assertEquals("longe", try { s.rodar(); "" } catch (e: Falha) { e.codigo })
        b.definir("sincroniaPc", guardado.put("porta", porta).toString())

        // Nada da ligação vai para o arquivo nem para o outro aparelho.
        File(foto!! + ".pronto").writeText("ok")
        withTimeout(20_000) { while (true) { try { s.rodar() } catch (e: Falha) { assertEquals("aparelho", e.codigo); break }; delay(200) } }
        assertNull(s.estado.value.pc)
        assertFalse(b.preferencia("sincroniaPc").orEmpty().isNotEmpty())
        assertTrue("Do celular" in titulos())
        b.banco.close()
    }

    @Test fun `le o codigo como o PC escreve`() {
        val certo = Codigo.ler("multipicsart:2CWAADFMAEBAGBAFA2DV")!!
        assertEquals("192.168.0.12", certo.ip.hostAddress)
        assertEquals(47653 + 3, certo.porta)
        assertEquals(listOf<Byte>(0xAB.toByte(), 1, 2, 3, 4, 5, 6, 7), certo.segredo.toList())
        assertEquals(certo.porta, Codigo.ler("2cwaa dfmae bagba fa2dv")?.porta)
        for (errado in listOf("", "2CWAADFMAEBAGBAFA2D", "2CWAADFMAEBAGBAFA2D0", "https://exemplo.com/abcdefghijklmnop")) assertNull(errado, Codigo.ler(errado))
    }
}

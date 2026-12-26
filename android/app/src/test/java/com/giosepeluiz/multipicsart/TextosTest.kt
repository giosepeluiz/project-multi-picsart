package com.giosepeluiz.multipicsart

import androidx.test.core.app.ApplicationProvider
import com.giosepeluiz.multipicsart.texto.Textos
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class TextosTest {
    /** `pagina.js` lê `tabela[idioma].pagina[chave]`: fora dessa forma, os botões dentro do site ficam sem nome. */
    @Test fun `a página recebe todos os textos dela`() {
        Textos.carregar(ApplicationProvider.getApplicationContext())
        val tudo = JSONObject(Textos.daPagina())
        for (l in Textos.LINGUAS) {
            val pagina = tudo.getJSONObject(l).getJSONObject("pagina")
            for (chave in listOf("original", "copiado", "etiquetas", "preparando", "voceEsta")) assertTrue("$l $chave", pagina.getString(chave).isNotBlank())
        }
        assertEquals("Salvo na galeria", tudo.getJSONObject("pt-BR").getJSONObject("pagina").getString("salvo"))
    }
}

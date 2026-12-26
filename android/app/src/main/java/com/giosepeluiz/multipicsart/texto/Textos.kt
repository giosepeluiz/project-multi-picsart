package com.giosepeluiz.multipicsart.texto

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONObject
import java.util.Locale

/** Os textos do app, os mesmos do PC. As telas se redesenham sozinhas quando o idioma muda. */
object Textos {
    val LINGUAS = listOf("pt-BR", "pt-PT", "en", "es")
    private var tabela: Map<String, JSONObject> = emptyMap()

    var idioma by mutableStateOf("pt-BR")
        private set

    fun carregar(c: Context) {
        if (tabela.isNotEmpty()) return
        val j = JSONObject(c.assets.open("textos.json").bufferedReader().use { it.readText() })
        tabela = LINGUAS.associateWith { j.getJSONObject(it) }
    }

    /** "Automático" segue o aparelho, com a mesma regra do PC. */
    fun emUso(escolha: String, doAparelho: String = Locale.getDefault().toLanguageTag()): String {
        val s = if (escolha != "sistema") escolha else doAparelho
        return LINGUAS.firstOrNull { it == s } ?: if (s.startsWith("pt")) "pt-PT" else if (s.startsWith("es")) "es" else "en"
    }

    fun mudar(escolha: String) { idioma = emUso(escolha) }

    /** Os textos que o app usa dentro do site, na forma que `pagina.js` lê. O que o celular diz de outro jeito vale lá também. */
    fun daPagina(): String = JSONObject().also { todos ->
        for ((l, j) in tabela) {
            val pagina = JSONObject(j.getJSONObject("pagina").toString())
            val movel = j.getJSONObject("movel")
            pagina.keys().asSequence().toList().filter(movel::has).forEach { pagina.put(it, movel[it]) }
            todos.put(l, JSONObject().put("pagina", pagina))
        }
    }.toString()

    /** O que só o celular tem, ou diz de outro jeito, vem primeiro. */
    private val PARTES = listOf("movel", "app", "painel", "pagina")

    /** Texto no idioma em uso. Vazio quando não existe. */
    fun de(chave: String) = tabela[idioma].procurar(chave) ?: tabela["pt-BR"].procurar(chave).orEmpty()
    private fun JSONObject?.procurar(chave: String) = PARTES.firstNotNullOfOrNull { this?.optJSONObject(it)?.optString(chave)?.ifEmpty { null } }
}

/** Texto do app, com `{nomes}` trocados. */
fun t(chave: String, vararg v: Pair<String, Any?>): String {
    val s = Textos.de(chave)
    return if (v.isEmpty()) s else Regex("\\{(\\w+)\\}").replace(s) { m -> v.firstOrNull { it.first == m.groupValues[1] }?.second?.toString().orEmpty() }
}
fun textoDoErro(codigo: String) = Textos.de("erro_$codigo").ifEmpty { t("erro_interno") }

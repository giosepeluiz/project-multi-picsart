package com.giosepeluiz.multipicsart.dados

import com.giosepeluiz.multipicsart.texto.t
import org.json.JSONArray
import org.json.JSONObject

/** Erro com o mesmo código usado no PC: o texto para a pessoa vem de `ui/textos.json` (`erro_...`). */
class Falha(val codigo: String) : Exception(codigo)

fun falha(codigo: String): Nothing = throw Falha(codigo)

private fun linhaSegura(s: String, max: Int) = s.codePointCount(0, s.length) <= max && s.none { it.isISOControl() }
private fun codigo(s: String, max: Int) = s.isNotEmpty() && s.length <= max && s.all { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' || it in "._-:/ " }

/** Texto de prompt: sem caracteres de controle, a não ser quebra de linha e tabulação. */
fun limparTexto(s: String) = s.replace("\r\n", "\n").filter { !it.isISOControl() || it == '\n' || it == '\t' }.cortar(20_000)

/** Nome de uma linha. `null` quando não sobra nada. */
fun limparNome(s: String, max: Int) = s.filter { !it.isISOControl() }.cortar(max).trim().ifEmpty { null }

/** Corta sem partir um emoji ao meio. */
fun String.cortar(max: Int) = if (codePointCount(0, length) <= max) this else substring(0, offsetByCodePoints(0, max))

/** Modos do site que o app acompanha. */
val MODOS = listOf("image", "video")

/** Tudo o que define uma geração, menos o texto. */
data class Config(val modelo: String, val modeloNome: String, val opcoes: Map<String, Any>, val quantidade: Int, val modo: String = "image") {
    /** O conteúdo vem do site ou de um arquivo importado: só passa o que tem a forma esperada. */
    fun valida() = modo in MODOS && codigo(modelo, 100) && linhaSegura(modeloNome, 100) && quantidade in 1..50 && opcoes.size <= 40 &&
        opcoes.all { (k, v) -> codigo(k, 60) && (v !is String || linhaSegura(v, 100)) }

    fun opcoesJson() = JSONObject(opcoes).toString()

    fun json(em: JSONObject = JSONObject()): JSONObject = em.put("modo", modo).put("modelo", modelo).put("modelo_nome", modeloNome)
        .put("opcoes", JSONObject(opcoes)).put("quantidade", quantidade)

    /** Uma linha com o modelo e as opções, como nas listas do PC. */
    fun resumo() = (listOfNotNull(t("video").takeIf { modo == "video" }, modeloNome.ifEmpty { modelo }) + opcoes.mapNotNull { (k, v) -> textoDe(k, v) } +
        if (quantidade > 1) listOf("×$quantidade") else emptyList()).joinToString(" · ")

    companion object {
        /** `null` se faltar algo ou se houver um valor que não é texto, número nem sim ou não. */
        fun de(j: JSONObject?): Config? {
            val modelo = j?.opt("modelo") as? String ?: return null
            val opcoes = j.optJSONObject("opcoes")?.let(::lerOpcoes) ?: return null
            val n = (j.opt("quantidade") as? Number)?.toInt() ?: return null
            return Config(modelo, j.optString("modelo_nome"), opcoes, n, j.optString("modo", "image"))
        }

        fun lerOpcoes(j: JSONObject): Map<String, Any>? = buildMap {
            for (k in j.keys()) put(k, when (val v = j.get(k)) {
                is String, is Boolean -> v
                // 3 e 3.0 são o mesmo valor, venha do banco, do site ou de um arquivo.
                is Number -> if (v.toDouble() == v.toLong().toDouble()) v.toLong() else v.toDouble()
                else -> return null
            })
        }

        /** Como em `ui/opcoes.js`. `null` para o que é só do funcionamento do site. */
        private fun textoDe(k: String, v: Any): String? = when {
            k == "duration" -> "$v s"
            k == "generateAudio" -> t(if (v == true) "comAudio" else "semAudio")
            k == "draft" -> if (v == true) t("rascunho") else null
            k == "colorDepth" -> if ("$v".all(Char::isDigit)) "$v bits" else "$v"
            v is Boolean || k == "promptExpansionMode" || v == "auto" && k.contains("task", true) -> null
            else -> "$v"
        }
    }
}

data class Perfil(val id: Long?, val nome: String, val config: Config) {
    fun json() = config.json(JSONObject().put("id", id ?: JSONObject.NULL).put("nome", nome))
}

/** `valores`: últimos valores de cada campo, do mais novo para o mais velho. */
data class Prompt(
    val id: Long?, val titulo: String, val texto: String, val perfilId: Long? = null, val categoria: String? = null,
    val favorito: Boolean = false, val valores: Map<String, List<String>> = emptyMap(),
) {
    fun json(): JSONObject = JSONObject().put("id", id ?: JSONObject.NULL).put("titulo", titulo).put("texto", texto)
        .put("perfil_id", perfilId ?: JSONObject.NULL).put("categoria", categoria ?: JSONObject.NULL).put("favorito", favorito)
        .put("valores", JSONObject(valores.mapValues { JSONArray(it.value) }))
}

data class Ultima(val perfilId: Long?, val config: Config, val texto: String)
data class Feito(val id: Long, val texto: String, val config: Config, val criadoEm: Long)
data class Foto(val url: String, val previa: String?, val nome: String) {
    /** Vídeo só se baixa: não se copia nem abre no visor. */
    val video get() = url.substringBefore('?').substringBefore('#').lowercase().let { u -> listOf(".mp4", ".m4v", ".mov", ".webm").any(u::endsWith) }
}
data class FotoMarcada(val id: Long, val foto: Foto, val criadoEm: Long, val etiquetas: List<Long>)
data class Pacote(val perfis: List<Perfil> = emptyList(), val prompts: List<Prompt> = emptyList())

const val NOME_PERFIL = 60
const val TITULO = 80
const val CATEGORIA = 40
const val NOME_ETIQUETA = 40
const val TEXTO_BLOCO = 600
val GRUPOS = listOf("estilo", "luz", "camera", "equipamento", "filme", "epoca", "pb", "movimento", "outros")

/** Um bloco tem uma linha de nome e uma de texto, num grupo conhecido. Quebra de linha vira espaço: ele entra no meio de uma frase. */
fun BlocoLinha.limpo(): BlocoLinha {
    if (grupo !in GRUPOS) falha("acao")
    return copy(nome = limparNome(nome, 40) ?: falha("sem_nome"), texto = limparNome(texto.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" "), TEXTO_BLOCO) ?: falha("sem_texto"))
}

/** Limpa o que veio de um arquivo. `null` se algo não tem a forma esperada. */
fun Pacote.conferido(): Pacote? {
    if (perfis.size > 2000 || prompts.size > 5000) return null
    return Pacote(
        perfis.map { it.copy(nome = limparNome(it.nome, NOME_PERFIL) ?: return null).also { p -> if (!p.config.valida()) return null } },
        prompts.map { it.limpo() ?: return null },
    )
}

/** Só ficam campos e valores com a forma esperada. `null` sem título. */
fun Prompt.limpo(): Prompt? = limparNome(titulo, TITULO)?.let { copy(
    titulo = it, texto = limparTexto(texto), categoria = categoria?.let { limparNome(it, CATEGORIA) },
    valores = valores.filter { (k, v) -> linhaSegura(k, 60) && v.all { linhaSegura(it, 500) } }.mapValues { it.value.take(10) },
) }

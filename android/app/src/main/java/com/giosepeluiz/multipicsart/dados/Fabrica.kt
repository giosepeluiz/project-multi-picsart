package com.giosepeluiz.multipicsart.dados

import com.giosepeluiz.multipicsart.texto.Textos
import org.json.JSONArray
import org.json.JSONObject

/** Exemplos que vêm com o app, do mesmo `fabrica.json` do PC: cada lista de quatro textos é um texto por idioma. */
class Fabrica(bruto: String) {
    class Exemplos(val pacote: Pacote, val blocos: List<BlocoLinha>, val etiquetas: List<String>)

    val porIdioma: Map<String, Exemplos> = Textos.LINGUAS.withIndex().associate { (i, l) -> l to ler(escolher(JSONObject(bruto), i) as JSONObject) }

    /** O que só os blocos de fábrica têm. `mini` é o nome da miniatura, em `assets/blocos/`; `video`, o texto para o modo Vídeo. */
    class Extra(val mini: String, val tipo: String?, val video: String?)
    /** Do texto de cada bloco de fábrica, que é o mesmo em todos os idiomas, para o que ele tem a mais. */
    val extras: Map<String, Extra> = JSONObject(bruto).getJSONArray("blocos").objetos().associate { b ->
        // Em `video` ficam só as frases que mudam: [de, para].
        val trocas = b.optJSONArray("video")?.let { v -> List(v.length()) { v.getJSONArray(it) }.associate { it.getString(0) to it.getString(1) } }
        val video = trocas?.let { b.getString("texto").split(", ").joinToString(", ") { f -> it[f] ?: f } }
        b.getString("texto") to Extra(b.getString("mini"), b.texto("tipo"), video)
    }

    /** Os exemplos que ninguém mudou passam para o português, para comparar dois aparelhos em idiomas diferentes. */
    fun neutro(t: Tudo): Tudo {
        val pt = porIdioma.getValue(Textos.LINGUAS.first())
        fun <T> achar(de: (Exemplos) -> List<T>, igual: (T) -> Boolean) = porIdioma.values.firstNotNullOfOrNull { l -> de(l).indexOfFirst(igual).takeIf { it >= 0 } }
        return t.copy(
            contas = t.contas.map { c -> c.copy(pacote = Pacote(
                c.pacote.perfis.map { p -> achar({ it.pacote.perfis }) { it.nome == p.nome && it.config == p.config }?.let { p.copy(nome = pt.pacote.perfis[it].nome) } ?: p },
                c.pacote.prompts.map { p ->
                    if (p.valores.isNotEmpty()) p
                    else achar({ it.pacote.prompts }) { it.titulo == p.titulo && it.texto == p.texto }?.let { p.copy(titulo = pt.pacote.prompts[it].titulo, texto = pt.pacote.prompts[it].texto) } ?: p
                },
            )) },
            blocos = t.blocos.map { b -> achar({ it.blocos }) { it.grupo == b.grupo && it.nome == b.nome && it.texto == b.texto }?.let { b.copy(nome = pt.blocos[it].nome, texto = pt.blocos[it].texto) } ?: b },
            etiquetas = t.etiquetas.map { e -> achar({ it.etiquetas }) { it == e.nome }?.let { e.copy(nome = pt.etiquetas[it]) } ?: e },
        )
    }

    private fun escolher(v: Any?, i: Int): Any? = when (v) {
        is JSONArray -> {
            val itens = List(v.length()) { v.get(it) }
            if (itens.size == Textos.LINGUAS.size && itens.all { it is String }) itens[i] else JSONArray(itens.map { escolher(it, i) })
        }
        is JSONObject -> JSONObject().also { o -> v.keys().forEach { k -> o.put(k, escolher(v.get(k), i)) } }
        else -> v
    }

    private fun ler(j: JSONObject) = Exemplos(
        lerPacote(j) ?: error("fabrica.json é conferido em teste"),
        j.getJSONArray("blocos").objetos().map(::lerBloco),
        j.getJSONArray("etiquetas").let { a -> List(a.length()) { a.getString(it) } },
    )
}

fun JSONArray.objetos() = List(length()) { optJSONObject(it) ?: falha("arquivo") }
internal fun JSONObject.texto(k: String) = if (isNull(k)) null else optString(k)
internal fun JSONObject.numero(k: String) = if (isNull(k)) null else (opt(k) as? Number)?.toLong()

fun lerBloco(j: JSONObject) = BlocoLinha(0, j.optString("grupo"), j.optString("nome"), j.optString("texto"))

/** `null` se faltar algo obrigatório. Os limites são conferidos depois, por `conferido`. */
fun lerPacote(j: JSONObject): Pacote? {
    val perfis = (j.optJSONArray("perfis") ?: return null).objetos().map { Perfil(it.numero("id"), it.texto("nome") ?: return null, Config.de(it) ?: return null) }
    val prompts = (j.optJSONArray("prompts") ?: return null).objetos().map { p ->
        val v = p.optJSONObject("valores")
        val valores = v?.keys()?.asSequence()?.associateWith { k -> v.optJSONArray(k)?.let { a -> List(a.length()) { a.optString(it) } }.orEmpty() }.orEmpty()
        Prompt(p.numero("id"), p.texto("titulo") ?: return null, p.texto("texto") ?: return null, p.numero("perfil_id"), p.texto("categoria"), p.optBoolean("favorito"), valores)
    }
    return Pacote(perfis, prompts)
}

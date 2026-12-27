package com.giosepeluiz.multipicsart.texto

// Entre dois números, vírgula, ponto e dois-pontos não separam: "f/2.8" não tem o trecho "f/2".
private val ANTES = Regex("(^|[;!?(\\n]|(?<!\\d)[,.:]|[,.:]\\s)\\s*$")
private val DEPOIS = Regex("^\\s*($|[;!?)\\n]|[,.:](?!\\d))")
private val ENTRE_FRASES = Regex("(?<!\\d),|,(?!\\d)|[;\\n]")

/** Onde o trecho começa, quando está inteiro entre pontuações. -1 se não está: "luz suave da manhã" não tem o trecho "luz suave". Mesma regra de `ui/blocos.js`. */
private fun acharTrecho(texto: String, trecho: String): Int {
    var i = texto.indexOf(trecho)
    while (i >= 0) {
        if (ANTES.containsMatchIn(texto.substring(0, i)) && DEPOIS.containsMatchIn(texto.substring(i + trecho.length))) return i
        i = texto.indexOf(trecho, i + 1)
    }
    return -1
}

fun frasesDe(bloco: String) = bloco.split(ENTRE_FRASES).map { it.trim() }.filter { it.isNotEmpty() }

/** Se todas as frases do bloco estão no texto, em qualquer ordem: blocos juntos dividem as que são iguais. */
fun temBloco(texto: String, bloco: String) = frasesDe(bloco).let { f -> f.isNotEmpty() && f.all { acharTrecho(texto, it) >= 0 } }

/** Um bloco com o que só os de fábrica têm: o tipo e o texto para vídeo. */
data class BlocoCompleto(val id: Long, val grupo: String, val texto: String, val tipoProprio: String? = null, val video: String? = null) {
    val textos get() = listOfNotNull(texto, video)
    /** Dois do mesmo tipo pedem coisas diferentes para a mesma parte. Vazio combina com tudo. */
    val tipo get() = tipoProprio ?: if (grupo == "outros") "" else grupo
    fun usado(em: String) = textos.any { temBloco(em, it) }
}

/** Os que estão no texto, na ordem dele. Conta a última frase de cada um: as primeiras podem ser também de outro bloco. */
fun escolhidos(texto: String, blocos: List<BlocoCompleto>) = blocos
    .mapNotNull { b -> b.textos.firstOrNull { temBloco(texto, it) }?.let { x -> b to frasesDe(x).maxOf { acharTrecho(texto, it) } } }
    .sortedBy { it.second }.map { it.first }

/** Os tipos com mais de um bloco. */
fun conflitos(lista: List<BlocoCompleto>) = lista.filter { it.tipo.isNotEmpty() }.groupBy { it.tipo }.filterValues { it.size > 1 }

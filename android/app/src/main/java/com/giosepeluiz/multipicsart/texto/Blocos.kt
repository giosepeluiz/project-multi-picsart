package com.giosepeluiz.multipicsart.texto

private val ANTES = Regex("(^|[,;.:!?(\\n])\\s*$")
private val DEPOIS = Regex("^\\s*($|[,;.:!?)\\n])")

/** Se o bloco está inteiro no texto, entre pontuações. "luz suave da manhã" não tem o bloco "luz suave". Mesma regra de `ui/blocos.js`. */
fun temBloco(texto: String, bloco: String): Boolean {
    var i = texto.indexOf(bloco)
    while (i >= 0) {
        if (ANTES.containsMatchIn(texto.substring(0, i)) && DEPOIS.containsMatchIn(texto.substring(i + bloco.length))) return true
        i = texto.indexOf(bloco, i + 1)
    }
    return false
}

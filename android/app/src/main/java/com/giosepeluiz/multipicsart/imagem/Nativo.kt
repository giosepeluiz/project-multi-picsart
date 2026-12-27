package com.giosepeluiz.multipicsart.imagem

/** Leitura e conversão de imagens. As respostas são JSON, com `erro` quando algo não deu certo. */
interface Motor {
    fun conferir(caminho: String, nome: String, esperado: Long): String
    /** `menos`: quanto reduzir a medida, em %, ou 0. */
    fun converter(origem: String, destino: String, formato: String, menos: Int): String
}

/** O mesmo código em Rust do app de PC (`android/nativo`). */
object Nativo : Motor {
    init { System.loadLibrary("multipicsart") }
    external override fun conferir(caminho: String, nome: String, esperado: Long): String
    external override fun converter(origem: String, destino: String, formato: String, menos: Int): String
}

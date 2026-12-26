package com.giosepeluiz.multipicsart.imagem

import java.io.ByteArrayOutputStream
import java.io.InputStream

/** Lê até `limite` bytes. O readNBytes do Java só existe do Android 13 em diante. */
fun InputStream.lerAte(limite: Int): ByteArray {
    val saida = ByteArrayOutputStream()
    val pedaco = ByteArray(64 * 1024)
    while (saida.size() < limite) {
        val n = read(pedaco, 0, minOf(pedaco.size, limite - saida.size()))
        if (n < 0) break
        saida.write(pedaco, 0, n)
    }
    return saida.toByteArray()
}

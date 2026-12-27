package com.giosepeluiz.multipicsart.imagem

import android.content.res.AssetManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import com.giosepeluiz.multipicsart.dados.doPicsart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

private const val MAX_MINIATURA = 8 * 1024 * 1024

/** Uma imagem que vem com o app. `grande` só separa as duas medidas na memória. */
data class DoApp(val arquivos: AssetManager, val caminho: String, val grande: Boolean = false) {
    /** O minivídeo, nos exemplos de movimento de câmera. */
    val animado get() = if ("/mov-" in caminho) caminho.replace(".webp", "-anim.webp") else null
}

/** Prévias pequenas do PicsArt, dos originais guardados e dos blocos de exemplo, só para mostrar nas listas. Pede ao servidor sem cookies. */
@OptIn(ExperimentalCoroutinesApi::class)
object Miniaturas {
    private val fila = Dispatchers.IO.limitedParallelism(4)
    internal val prontas = object : LruCache<String, Bitmap>(24 * 1024 * 1024) { override fun sizeOf(key: String, value: Bitmap) = value.byteCount }

    fun pronta(origem: Any?): Bitmap? = origem?.let { prontas[it.toString()] }

    suspend fun buscar(origem: Any?, lado: Int): Bitmap? = pronta(origem) ?: withContext(fila) {
        val m = when (origem) {
            is DoApp -> reduzir({ o -> origem.arquivos.open(origem.caminho).use { BitmapFactory.decodeStream(it, null, o) } }, lado)
            is File -> reduzir({ BitmapFactory.decodeFile(origem.path, it) }, lado)
            is String -> bytes(origem)?.let { b -> reduzir({ BitmapFactory.decodeByteArray(b, 0, b.size, it) }, lado) }
            else -> null
        }
        m?.also { prontas.put(origem.toString(), it) }
    }

    private fun bytes(url: String): ByteArray? {
        if (!doPicsart(url)) return null
        return try {
            (URL(url).openConnection() as HttpURLConnection).run {
                connectTimeout = 15_000
                readTimeout = 20_000
                instanceFollowRedirects = false
                try { if (responseCode == 200) inputStream.use { it.lerAte(MAX_MINIATURA) } else null } finally { disconnect() }
            }
        } catch (_: IOException) { null }
    }

    private fun reduzir(ler: (BitmapFactory.Options) -> Bitmap?, lado: Int): Bitmap? {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        ler(o)
        o.inJustDecodeBounds = false
        o.inSampleSize = generateSequence(1) { it * 2 }.first { minOf(o.outWidth, o.outHeight) / (it * 2) < lado }
        return ler(o)
    }
}

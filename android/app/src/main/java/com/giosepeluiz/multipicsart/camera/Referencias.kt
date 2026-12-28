package com.giosepeluiz.multipicsart.camera

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import com.giosepeluiz.multipicsart.dados.falha
import com.giosepeluiz.multipicsart.dados.limparNome
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.text.SimpleDateFormat
import java.util.Base64
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

/** Limite do próprio PicsArt para imagens. */
private const val MAX_IMAGEM = 30L * 1024 * 1024
const val MAX_VIDEO = 200L * 1024 * 1024
private const val MAIOR_LADO = 4096
private const val PARTE = 3 * 1024 * 1024
/** Quando o site não diz quanto tempo de vídeo o modelo aceita. */
const val SEGUNDOS = 30

/** Lugar do campo do PicsArt que aceita uma referência agora. */
data class Espaco(val id: String, val video: Boolean, val nome: String, val segundos: Int?)
/** Resposta da página. `campo` é falso quando ela não mostra o campo de geração, como na tela de entrar. */
data class Espacos(val lista: List<Espaco>, val campo: Boolean)

/** Foto ou vídeo que a pessoa acabou de fazer ou de escolher. */
data class Tomada(val arquivo: File, val nome: String, val tipo: String) {
    val video get() = tipo.startsWith("video/")
}

/** Guarda o arquivo na pasta temporária do app só até a página da conta receber. Nada vai para a galeria. */
class Referencias(private val contexto: Context) {
    private class Entrega(val conta: Long, val arquivo: File)

    private val pasta = File(contexto.cacheDir, "referencias")
    private val entregas = HashMap<Int, Entrega>()
    private var proxima = 0

    init { pasta.deleteRecursively() } // sobras de outra abertura

    fun novo(extensao: String) = File(pasta.apply { mkdirs() }, "camera-${SimpleDateFormat("yyyyMMdd-HHmmss-SSS", Locale.ROOT).format(Date())}.$extensao")

    /** Endireita a foto e tira dela os dados da câmera, como hora e modelo do aparelho. */
    suspend fun arrumar(f: File, nome: String = f.nameWithoutExtension): Tomada = withContext(Dispatchers.IO) {
        try {
            val pronta = novo("jpg")
            val imagem = lerImagem(f, MAIOR_LADO)
            pronta.outputStream().use { imagem.compress(Bitmap.CompressFormat.JPEG, 95, it) }
            imagem.recycle()
            Tomada(pronta, "$nome.jpg", "image/jpeg")
        } catch (_: IOException) { falha("referencia_arquivo") } catch (_: OutOfMemoryError) { falha("memoria") } finally { f.delete() }
    }

    /** O arquivo escolhido vai como está. Só a imagem acima do limite do PicsArt é refeita em tamanho menor. */
    suspend fun daGaleria(uri: Uri): Tomada = withContext(Dispatchers.IO) {
        val r = contexto.contentResolver
        val tipo = r.getType(uri).orEmpty()
        val video = tipo.startsWith("video/")
        if (!video && !tipo.startsWith("image/")) falha("referencia_arquivo")
        val extensao = MimeTypeMap.getSingleton().getExtensionFromMimeType(tipo) ?: if (video) "mp4" else "jpg"
        val nome = r.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
            ?.let { limparNome(it.replace(Regex("[\\\\/:*?\"<>|]"), "_"), 120) }?.substringBeforeLast('.')?.ifEmpty { null } ?: "referencia"
        val f = novo(extensao)
        try {
            var soma = 0L
            (r.openInputStream(uri) ?: throw IOException()).use { de ->
                f.outputStream().use { para ->
                    val pedaco = ByteArray(256 * 1024)
                    while (true) { val n = de.read(pedaco); if (n < 0) break; soma += n; if (soma > MAX_VIDEO) falha("referencia_grande"); para.write(pedaco, 0, n) }
                }
            }
            if (soma == 0L) throw IOException()
        } catch (e: Exception) {
            f.delete()
            if (e is IOException || e is SecurityException) falha("referencia_arquivo") else throw e
        }
        if (!video && f.length() > MAX_IMAGEM) arrumar(f, nome) else Tomada(f, "$nome.$extensao", tipo)
    }

    /** Em milissegundos. Zero quando não dá para saber: aí quem decide é o PicsArt. */
    suspend fun duracao(f: File): Long = withContext(Dispatchers.IO) {
        val m = MediaMetadataRetriever()
        try { m.setDataSource(f.path); m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0 } catch (_: RuntimeException) { 0 } finally { m.release() }
    }

    // ---------- Entrega à página ----------
    /** O pedido que a página recebe. Ela lê o arquivo aos poucos, por `parte`, e avisa com `fim`. */
    @Synchronized fun entregar(conta: Long, t: Tomada, espaco: Espaco): JSONObject {
        entregas[++proxima] = Entrega(conta, t.arquivo)
        return JSONObject().put("id", proxima).put("espaco", espaco.id).put("nome", t.nome).put("tipo", t.tipo).put("bytes", t.arquivo.length())
    }

    /** Só a conta que recebeu o pedido lê, e só este arquivo. */
    suspend fun parte(conta: Long, id: Int, inicio: Long): String = withContext(Dispatchers.IO) {
        val f = synchronized(this@Referencias) { entregas[id]?.takeIf { it.conta == conta } }?.arquivo ?: falha("entrega")
        try {
            RandomAccessFile(f, "r").use { r ->
                if (inicio !in 0 until r.length()) falha("entrega")
                r.seek(inicio)
                val bytes = ByteArray(minOf(PARTE.toLong(), r.length() - inicio).toInt()).also(r::readFully)
                Base64.getEncoder().encodeToString(bytes)
            }
        } catch (_: IOException) { falha("entrega") }
    }

    @Synchronized fun fim(conta: Long, id: Int) { if (entregas[id]?.conta == conta) entregas.remove(id)?.arquivo?.delete() }
    /** Página recarregada ou fechada: ninguém mais vai ler. */
    @Synchronized fun abandonar(conta: Long) = entregas.filterValues { it.conta == conta }.keys.forEach { fim(conta, it) }
}

/** A imagem já na posição certa, com o maior lado até `lado`. */
fun lerImagem(f: File, lado: Int): Bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(f)) { d, info, _ ->
    d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    val (l, a) = medidaAte(info.size.width, info.size.height, lado)
    d.setTargetSize(l, a)
}

/** A maior medida de mesma proporção cujo lado maior não passa de `lado`. Nunca aumenta. */
fun medidaAte(largura: Int, altura: Int, lado: Int): Pair<Int, Int> {
    val maior = max(largura, altura)
    if (maior <= lado) return largura to altura
    fun menor(v: Int) = (v.toDouble() * lado / maior).roundToInt().coerceAtLeast(1)
    return menor(largura) to menor(altura)
}

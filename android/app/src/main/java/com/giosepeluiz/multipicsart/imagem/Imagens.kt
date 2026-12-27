package com.giosepeluiz.multipicsart.imagem

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import com.giosepeluiz.multipicsart.dados.doPicsart
import com.giosepeluiz.multipicsart.dados.falha
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.Base64

const val MAX_BYTES = 400L * 1024 * 1024
private const val MAX_ABERTAS = 3
private const val MAX_GUARDADAS = 10
private const val MAX_PARTE = 6_000_000
private const val UM_DIA = 24 * 60 * 60 * 1000L
val FORMATOS = listOf("original", "png", "jpeg-baixa", "jpeg-media", "jpeg-alta", "webp", "pdf", "jxl")

/** `menos`: quanto a medida foi reduzida, em %. Zero é o original de verdade. */
data class Original(val conta: Long, val url: String, val arquivo: File, val nome: String, val extensao: String, val largura: Int, val altura: Int, val previa: String? = null, val copiada: Long? = null, val menos: Int = 0) {
    val medidas get() = JSONObject().put("largura", largura).put("altura", altura)
    val tipo get() = tipoDe(extensao)
}

fun tipoDe(extensao: String) = when (extensao) {
    "jxl" -> "image/jxl"
    else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(extensao) ?: "application/octet-stream"
}

/**
 * Recebe o original em partes, vindo da própria página, e guarda os últimos na pasta temporária do app, que só ele lê.
 * Copiar, baixar e compartilhar usam sempre esses arquivos, nunca a prévia.
 */
class Imagens(private val contexto: Context, private val motor: Motor) {
    private class Entrega(val conta: Long, val url: String?, val nome: String, val esperado: Long?, val arquivo: File)

    private val pasta = File(contexto.cacheDir, "originais")
    private val abertas = HashMap<Int, Entrega>()
    private var proxima = 0
    private val guardadas = MutableStateFlow(emptyList<Original>())
    /** Do mais novo para o mais velho. As que têm hora em `copiada` aparecem em "Últimas cópias". */
    val prontas = guardadas.asStateFlow()

    init {
        // Sobras de outra abertura. O que foi copiado há pouco ainda pode ser colado em outro app.
        pasta.listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > UM_DIA }?.forEach { it.deleteRecursively() }
    }

    /** O número da entrega, ou as medidas quando o original já está guardado para esta conta. */
    @Synchronized fun iniciar(conta: Long, url: String, nome: String, esperado: Long?): Any {
        if (!doPicsart(url)) falha("endereco")
        return pronta(conta, url)?.medidas ?: abrir(conta, url, nome, esperado)
    }

    /** Arquivo que o próprio site montou na página, para salvar. */
    @Synchronized fun iniciarArquivo(conta: Long, nome: String, esperado: Long) = abrir(conta, null, nome, esperado)

    private fun abrir(conta: Long, url: String?, nome: String, esperado: Long?): Int {
        if (esperado != null && esperado !in 1..MAX_BYTES) falha("tamanho")
        if (abertas.values.count { it.conta == conta } >= MAX_ABERTAS) falha("ocupado")
        val lugar = File(pasta, System.nanoTime().toString(36)).apply { mkdirs() }
        abertas[++proxima] = Entrega(conta, url, nome.take(300), esperado, File(lugar, "recebendo"))
        return proxima
    }

    @Synchronized private fun aberta(conta: Long, id: Int) = abertas[id]?.takeIf { it.conta == conta } ?: falha("entrega")

    suspend fun parte(conta: Long, id: Int, dados: String) = withContext(Dispatchers.IO) {
        val e = aberta(conta, id)
        val bytes = if (dados.length <= MAX_PARTE) try { Base64.getDecoder().decode(dados) } catch (_: IllegalArgumentException) { null } else null
        if (bytes == null || e.arquivo.length() + bytes.size > (e.esperado ?: MAX_BYTES)) { cancelar(conta, id); falha("tamanho") }
        try { e.arquivo.appendBytes(bytes) } catch (_: IOException) { cancelar(conta, id); falha("gravar") }
    }

    suspend fun terminar(conta: Long, id: Int): Original = withContext(Dispatchers.IO) {
        val e = aberta(conta, id)
        synchronized(this@Imagens) { abertas.remove(id) }
        try {
            val r = responder(motor.conferir(e.arquivo.path, e.nome, e.esperado ?: 0))
            val nome = r.getString("nome")
            val pronto = File(e.arquivo.parentFile, nome)
            if (pronto != e.arquivo && !e.arquivo.renameTo(pronto)) falha("gravar")
            Original(conta, e.url ?: falha("entrega"), pronto, nome, r.getString("extensao"), r.getInt("largura"), r.getInt("altura")).also(::guardar)
        } catch (x: Exception) {
            e.arquivo.parentFile?.deleteRecursively()
            throw x
        }
    }

    @Synchronized fun cancelar(conta: Long, id: Int) {
        if (abertas[id]?.conta == conta) abertas.remove(id)?.arquivo?.parentFile?.deleteRecursively()
    }
    /** Página recarregada: as entregas pela metade não vão mais terminar. */
    @Synchronized fun abandonar(conta: Long) = abertas.filterValues { it.conta == conta }.keys.forEach { cancelar(conta, it) }
    /** Conta removida: esquece tudo dela. */
    @Synchronized fun esquecer(conta: Long) { abandonar(conta); largar { it.conta == conta } }
    @Synchronized fun esvaziarCopias() = largar { it.copiada != null }

    private fun largar(quais: (Original) -> Boolean) {
        val (fora, ficam) = guardadas.value.partition(quais)
        guardadas.value = ficam
        fora.forEach { it.arquivo.parentFile?.deleteRecursively() }
    }

    @Synchronized private fun guardar(o: Original) {
        val lista = listOf(o) + guardadas.value.filter { it.arquivo != o.arquivo }
        var soma = 0L
        val cabem = lista.takeWhile { soma += it.arquivo.length(); soma <= MAX_BYTES }.size.coerceIn(1, MAX_GUARDADAS)
        guardadas.value = lista.take(cabem)
        lista.drop(cabem).forEach { it.arquivo.parentFile?.deleteRecursively() }
    }

    private fun pronta(conta: Long, url: String, menos: Int = 0) = guardadas.value.firstOrNull { it.conta == conta && it.url == url && it.menos == menos && it.arquivo.exists() }
    fun original(conta: Long, url: String) = pronta(conta, url) ?: falha("entrega")

    private fun responder(s: String) = JSONObject(s).also { if (it.has("erro")) falha(it.getString("erro")) }
    private fun endereco(f: File): Uri = FileProvider.getUriForFile(contexto, "${contexto.packageName}.arquivos", f)

    /** O original em medida menor, no mesmo formato. A mesma redução não é feita duas vezes. */
    suspend fun reduzida(o: Original, menos: Int): Original = withContext(Dispatchers.IO) {
        pronta(o.conta, o.url, menos)?.let { return@withContext it }
        val lugar = File(pasta, System.nanoTime().toString(36)).apply { mkdirs() }
        try {
            val saida = File(lugar, "reduzindo")
            val r = responder(motor.converter(o.arquivo.path, saida.path, "original", menos))
            val nome = nomeReduzido(o, r)
            val pronto = File(lugar, nome)
            if (!saida.renameTo(pronto)) falha("gravar")
            o.copy(arquivo = pronto, nome = nome, largura = r.getInt("largura"), altura = r.getInt("altura"), menos = menos)
        } catch (x: Exception) {
            lugar.deleteRecursively()
            throw x
        }
    }
    /** A medida no nome separa o arquivo do original. */
    private fun nomeReduzido(o: Original, r: JSONObject) = "${o.nome.substringBeforeLast('.')} ${r.getInt("largura")}x${r.getInt("altura")}.${r.getString("extensao")}"

    /** Põe o arquivo na área de transferência. */
    fun copiar(o: Original, previa: String?) {
        val item = ClipData(o.nome, arrayOf(o.tipo), ClipData.Item(endereco(o.arquivo)))
        try { contexto.getSystemService(ClipboardManager::class.java).setPrimaryClip(item) } catch (_: RuntimeException) { falha("area") }
        guardar(o.copy(copiada = System.currentTimeMillis(), previa = previa?.takeIf(::doPicsart) ?: o.previa))
    }

    fun compartilhar(o: Original): Intent {
        val uri = endereco(o.arquivo)
        val envio = Intent(Intent.ACTION_SEND).setType(o.tipo).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        envio.clipData = ClipData.newRawUri(o.nome, uri)
        return Intent.createChooser(envio, null)
    }

    /** Salva na galeria, ou em Downloads quando a galeria não mostra o formato. Devolve o aviso para a pessoa. */
    suspend fun baixar(o: Original, formato: String, menos: Int): String = withContext(Dispatchers.IO) {
        if (formato !in FORMATOS) falha("acao")
        if (formato == "original" && menos == 0) return@withContext salvar(o.arquivo, o.nome, o.tipo)
        val saida = File(pasta, "conversao-" + System.nanoTime().toString(36))
        try {
            val r = responder(motor.converter(o.arquivo.path, saida.path, formato, menos))
            val original = r.getBoolean("original")
            val extensao = r.getString("extensao")
            val nome = if (menos == 0) "${o.nome.substringBeforeLast('.')}.$extensao" else nomeReduzido(o, r)
            val onde = salvar(if (original) o.arquivo else saida, nome, tipoDe(extensao))
            r.getString("aviso").let { if (it == "salvo") onde else it }
        } finally {
            saida.delete()
        }
    }

    /** Arquivo montado pelo site: vídeo e imagem vão para a galeria, o resto para Downloads. */
    suspend fun salvarArquivo(conta: Long, id: Int, tipo: String): String = withContext(Dispatchers.IO) {
        val e = aberta(conta, id)
        synchronized(this@Imagens) { abertas.remove(id) }
        try {
            val nome = e.nome.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim(' ', '.').take(150).ifEmpty { "PicsArt" }
            salvar(e.arquivo, nome, tipo.substringBefore(';').ifEmpty { "application/octet-stream" })
        } finally {
            e.arquivo.parentFile?.deleteRecursively()
        }
    }

    /** Devolve o aviso que diz onde o arquivo ficou. */
    private fun salvar(f: File, nome: String, tipo: String): String {
        val (colecao, casa) = when {
            tipo == "image/jxl" -> MediaStore.Downloads.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_DOWNLOADS
            tipo.startsWith("image/") -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_PICTURES
            tipo.startsWith("video/") -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_MOVIES
            else -> MediaStore.Downloads.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_DOWNLOADS
        }
        val r = contexto.contentResolver
        val dados = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, nome)
            put(MediaStore.MediaColumns.MIME_TYPE, tipo)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "$casa/Multi PicsArt")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        // Só aparece na galeria depois de gravada por inteiro.
        var uri: Uri? = null
        try {
            uri = r.insert(colecao, dados) ?: falha("gravar")
            (r.openOutputStream(uri) ?: falha("gravar")).use { s -> f.inputStream().use { it.copyTo(s) } }
            r.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (_: Exception) {
            uri?.let { r.delete(it, null, null) }
            falha("gravar")
        }
        return if (casa == Environment.DIRECTORY_DOWNLOADS) "salvoDownloads" else "salvo"
    }
}

package com.giosepeluiz.multipicsart.atualizacao

import com.giosepeluiz.multipicsart.imagem.lerAte
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Único lugar com o endereço do projeto. */
private const val VERSOES = "https://api.github.com/repos/giosepeluiz/project-multi-picsart/releases?per_page=50"
private const val MAX_APK = 200L * 1024 * 1024
private val MARCA = Regex("android-v(\\d{1,4})\\.(\\d{1,4})\\.(\\d{1,4})")

enum class Fase(val texto: String) { PARADA("parada"), PROCURANDO("procurando"), EM_DIA("emDia"), NOVA("nova"), BAIXANDO("baixando"), PRONTA("pronta"), FALHOU("falhou") }
data class Versao(val fase: Fase = Fase.PARADA, val nome: String? = null, val notas: String = "", val porcento: Int = 0)

private class Publicada(val nome: String, val notas: String, val apk: String, val bytes: Long, val sha256: String)

private fun numeros(v: String) = v.substringBefore('-').split('.').map(String::toInt)
private val porNumero = compareBy<List<Int>>({ it[0] }, { it[1] }, { it[2] })

/**
 * Procura a versão mais nova publicada no GitHub, baixa o APK e confere. Quem instala é o Android, com a confirmação da pessoa:
 * ele só aceita um APK assinado com a mesma chave e de versão maior.
 */
class Atualizacao(private val pasta: File, private val instalada: String, private val abrir: (String) -> InputStream = ::daInternet) {
    private val agora = MutableStateFlow(Versao())
    val estado: StateFlow<Versao> = agora
    private val vez = Mutex()
    private var nova: Publicada? = null
    val arquivo get() = File(pasta, "Multi-PicsArt.apk")

    suspend fun procurar() = tentar {
        agora.value = Versao(Fase.PROCURANDO)
        nova = maisNova(JSONArray(abrir(VERSOES).use { it.lerAte(4 * 1024 * 1024) }.decodeToString()))
        val n = nova
        // O que sobrou de uma versão que já entrou não serve mais.
        if (n == null || !confere(n)) pasta.deleteRecursively()
        agora.value = if (n == null) Versao(Fase.EM_DIA) else Versao(if (arquivo.exists()) Fase.PRONTA else Fase.NOVA, n.nome, n.notas)
    }

    suspend fun baixar() = tentar {
        val n = nova ?: return@tentar
        if (agora.value.fase == Fase.PRONTA) return@tentar
        fun andou(p: Int) { agora.value = Versao(Fase.BAIXANDO, n.nome, n.notas, p) }
        andou(0)
        pasta.mkdirs()
        val parte = File(pasta, "baixando")
        abrir(n.apk).use { de ->
            parte.outputStream().use { para ->
                val b = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    ensureActive()
                    val lidos = de.read(b)
                    if (lidos < 0) break
                    total += lidos
                    if (total > n.bytes) throw IOException("maior que o publicado")
                    para.write(b, 0, lidos)
                    val p = (total * 100 / n.bytes).toInt()
                    if (p != agora.value.porcento) andou(p)
                }
            }
        }
        if (!parte.renameTo(arquivo) || !confere(n)) { pasta.deleteRecursively(); throw IOException("arquivo diferente do publicado") }
        agora.value = Versao(Fase.PRONTA, n.nome, n.notas)
    }

    private suspend fun tentar(f: suspend kotlinx.coroutines.CoroutineScope.() -> Unit) = vez.withLock {
        val antes = agora.value
        try { withContext(Dispatchers.IO, f) } catch (e: CancellationException) {
            agora.value = antes
            throw e
        } catch (_: IOException) { falhou() } catch (_: JSONException) { falhou() }
    }
    private fun falhou() { agora.value = Versao(Fase.FALHOU, nova?.nome, nova?.notas.orEmpty()) }

    private fun confere(n: Publicada): Boolean {
        if (arquivo.length() != n.bytes) return false
        val d = MessageDigest.getInstance("SHA-256")
        arquivo.inputStream().use { de -> val b = ByteArray(64 * 1024); while (true) { val l = de.read(b); if (l < 0) break; d.update(b, 0, l) } }
        return d.digest().joinToString("") { "%02x".format(it) } == n.sha256
    }

    /** Rascunho e pré-lançamento não contam, nem versão sem o APK ou sem a conferência. */
    private fun maisNova(todas: JSONArray): Publicada? = (0 until todas.length()).map(todas::getJSONObject)
        .filter { !it.optBoolean("draft") && !it.optBoolean("prerelease") }
        .mapNotNull { r -> MARCA.matchEntire(r.getString("tag_name"))?.let { publicada(it.groupValues.drop(1).joinToString("."), r) } }
        .filter { porNumero.compare(numeros(it.nome), numeros(instalada)) > 0 }
        .maxWithOrNull { a, b -> porNumero.compare(numeros(a.nome), numeros(b.nome)) }

    private fun publicada(nome: String, r: JSONObject): Publicada? {
        val arquivos = r.getJSONArray("assets")
        val a = (0 until arquivos.length()).map(arquivos::getJSONObject).firstOrNull { it.getString("name").endsWith("-Android.apk") } ?: return null
        val sha = a.optString("digest").removePrefix("sha256:").takeIf { Regex("[0-9a-f]{64}").matches(it) } ?: return null
        val bytes = a.getLong("size").takeIf { it in 1..MAX_APK } ?: return null
        val endereco = a.getString("browser_download_url").takeIf { it.startsWith("https://github.com/giosepeluiz/") } ?: return null
        return Publicada(nome, r.optString("body").take(4000), endereco, bytes, sha)
    }
}

/** Sem cookies e sem dizer o modelo do aparelho. */
private fun daInternet(endereco: String): InputStream {
    val c = URL(endereco).openConnection() as HttpURLConnection
    c.connectTimeout = 15_000
    c.readTimeout = 30_000
    c.setRequestProperty("User-Agent", "Multi-PicsArt")
    if (c.responseCode != 200) { c.disconnect(); throw IOException("resposta ${c.responseCode}") }
    return c.inputStream
}

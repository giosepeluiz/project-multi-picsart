package com.giosepeluiz.multipicsart.sincronia

import android.content.Context
import android.os.Build
import android.util.AtomicFile
import androidx.core.util.readText
import androidx.core.util.writeText
import androidx.room.InvalidationTracker
import androidx.room.withTransaction
import com.giosepeluiz.multipicsart.dados.Biblioteca
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.dados.Falha
import com.giosepeluiz.multipicsart.dados.MAX_CONTAS
import com.giosepeluiz.multipicsart.dados.Tudo
import com.giosepeluiz.multipicsart.dados.falha
import com.giosepeluiz.multipicsart.dados.objetos
import com.giosepeluiz.multipicsart.dados.substituir
import com.giosepeluiz.multipicsart.dados.tudo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.net.InetAddress
import java.util.concurrent.atomic.AtomicBoolean

private const val PC = "sincroniaPc"
private const val LIGADA = "sincronia"
private const val DE_QUANTO_EM_QUANTO = 30_000L
private const val ESPERA = 2_500L

enum class Fase { PARADA, ANDANDO, CERTA, LONGE, ERRO }

/** `pc` é o nome do computador, `null` enquanto não houver um. `em` é a última vez que os dois ficaram iguais. */
data class Estado(val pc: String? = null, val ligada: Boolean = true, val fase: Fase = Fase.PARADA, val em: Long? = null, val erro: String? = null)

/** O que uma rodada fez. `preferencias`: vieram do PC preferências novas, ainda por aplicar nas telas. */
data class Feita(val enviou: Boolean = false, val recebeu: Boolean = false, val preferencias: Boolean = false) { val trocou get() = enviou || recebeu }

/** Mantém o celular e o PC com os mesmos dados enquanto o app está aberto e os dois estão na mesma rede. */
class Sincronia(contexto: Context, private val biblioteca: Biblioteca, fabrica: Fabrica, varias: () -> Boolean) {
    private val fusao by lazy { Fusao(fabrica, if (varias()) MAX_CONTAS else 1) }
    private val arquivo = AtomicFile(File(contexto.filesDir, "sincronia.json"))
    private val pedidos = Channel<Unit>(Channel.CONFLATED)
    private val vez = Mutex()
    private val sujo = AtomicBoolean(true)
    private val rede = RedeLocal(contexto) { pedidos.trySend(Unit) }
    internal val agora = MutableStateFlow(Estado())
    val estado: StateFlow<Estado> = agora

    private val ouvinte = object : InvalidationTracker.Observer(arrayOf("contas", "perfis", "prompts", "valores", "inicio", "historico", "blocos", "etiquetas", "fotos", "marcas", "preferencias")) {
        override fun onInvalidated(tables: Set<String>) { sujo.set(true); pedidos.trySend(Unit) }
    }

    suspend fun preparar() = agora.update { it.copy(pc = Pc.ler(biblioteca.preferencia(PC))?.nome, ligada = biblioteca.preferencia(LIGADA) != "nao") }

    /** Roda enquanto o app está na frente: ao abrir, ao voltar ao Wi-Fi, depois de mudar algo aqui e de tempos em tempos. */
    suspend fun manter(aoFim: suspend (Feita) -> Unit, aoErrar: (String) -> Unit) = withContext(Dispatchers.IO) {
        preparar()
        biblioteca.banco.invalidationTracker.addObserver(ouvinte)
        rede.ouvir()
        try {
            while (true) {
                if (agora.value.run { pc != null && ligada }) {
                    val antes = agora.value.fase
                    try { rodar(quieta = true).let { if (it.trocou) aoFim(it) } } catch (e: Falha) { if (e.codigo != "longe" && antes != Fase.ERRO) aoErrar(e.codigo) }
                }
                // Mudanças seguidas viram uma rodada só.
                if (withTimeoutOrNull(DE_QUANTO_EM_QUANTO) { pedidos.receive() } != null) { delay(ESPERA); pedidos.tryReceive() }
            }
        } finally { rede.parar(); biblioteca.banco.invalidationTracker.removeObserver(ouvinte) }
    }

    suspend fun ligar(sim: Boolean) {
        biblioteca.definir(LIGADA, if (sim) "sim" else "nao")
        agora.update { it.copy(ligada = sim, fase = Fase.PARADA, erro = null) }
        if (sim) pedidos.trySend(Unit)
    }

    /** Lê o código do PC e guarda a chave que ele der. O login do PicsArt não passa por aqui. */
    suspend fun parear(texto: String): String = withContext(Dispatchers.IO) {
        val codigo = Codigo.ler(texto) ?: falha("codigo")
        val pc = try { Conversa.parear(codigo, "${Build.MANUFACTURER.replaceFirstChar(Char::uppercase)} ${Build.MODEL}", rede.rede) } catch (_: IOException) { falha("longe") } catch (_: JSONException) { falha("codigo") }
        vez.withLock {
            arquivo.delete()
            biblioteca.definir(PC, pc.json())
            biblioteca.definir(LIGADA, "sim")
        }
        agora.value = Estado(pc.nome)
        pc.nome
    }

    /** Os dados que já vieram ficam. Só a ligação com o PC acaba. */
    suspend fun esquecer() = withContext(Dispatchers.IO) {
        vez.withLock { arquivo.delete(); biblioteca.definir(PC, "") }
        agora.value = Estado()
    }

    /** Uma rodada. `quieta`: a de tempos em tempos só mostra o ícone girando quando há o que trocar. */
    suspend fun rodar(quieta: Boolean = false): Feita = withContext(Dispatchers.IO) {
        vez.withLock {
            val pc = Pc.ler(biblioteca.preferencia(PC)) ?: falha("sem_pc")
            if (!quieta) agora.update { it.copy(fase = Fase.ANDANDO) }
            try {
                val feita = trocar(pc) { agora.update { it.copy(fase = Fase.ANDANDO) } }
                agora.update { it.copy(fase = Fase.CERTA, em = System.currentTimeMillis(), erro = null) }
                feita
            } catch (e: Exception) {
                val codigo = when (e) { is Falha -> e.codigo; is IOException -> "longe"; is JSONException -> "sincronia"; else -> { agora.update { it.copy(fase = Fase.PARADA) }; throw e } }
                agora.update { it.copy(fase = if (codigo == "longe") Fase.LONGE else Fase.ERRO, erro = codigo.takeIf { c -> c != "longe" }) }
                if (codigo == "aparelho") { arquivo.delete(); biblioteca.definir(PC, ""); agora.value = Estado() }
                falha(codigo)
            }
        }
    }

    private suspend fun trocar(pc: Pc, aoTrocar: () -> Unit): Feita {
        val (c, onde) = Conversa.achar(InetAddress.getByName(pc.ip), pc.porta, pc.impressao, resumo(pc.chave), rede.rede)
        c.use {
            c.pedir(JSONObject().put("tipo", "entrar").put("chave", pc.chave.base64())).optString("erro").ifEmpty { null }?.let(::falha)
            if (onde.address.hostAddress != pc.ip || onde.port != pc.porta) biblioteca.definir(PC, pc.copy(ip = onde.address.hostAddress.orEmpty(), porta = onde.port).json())
            repeat(4) {
                val guardada = Guardada.ler(arquivo)
                val mudouAqui = sujo.getAndSet(false) || guardada == null
                try {
                    var r = c.pedir(ler(guardada?.revisao))
                    if (r.isNull("tudo")) {
                        if (!mudouAqui || resumoDaqui() == guardada?.daqui) return Feita()
                        r = c.pedir(ler(null))
                    }
                    aoTrocar()
                    juntar(c, r, guardada)?.let { return it }
                } catch (e: Exception) { sujo.set(true); throw e }
            }
        }
        falha("sincronia")
    }
    private fun ler(revisao: String?) = JSONObject().put("tipo", "ler").put("revisao", revisao ?: JSONObject.NULL)
    private suspend fun resumoDaqui() = resumo(biblioteca.tudo().json(sincronia = true).toString().toByteArray()).base64()

    /** `null` quando o PC mudou no meio do caminho: lê de novo e junta outra vez. */
    private suspend fun juntar(c: Conversa, lido: JSONObject, guardada: Guardada?): Feita? {
        val pc = Tudo.de(lido.getJSONObject("tudo"))
        var revisao = lido.getString("revisao")
        var feita = Feita()
        // O banco daqui espera a resposta do PC: assim nada muda no celular entre comparar e gravar.
        val base = biblioteca.banco.withTransaction {
            val aqui = biblioteca.tudo()
            val r = fusao.juntar(pc, aqui, guardada?.base)
            var novos = emptyMap<Long, Long>()
            var marcas = pc.contas.associate { it.lugar to it.marca.orEmpty() }
            if (r.paraPc != null) {
                val resposta = c.pedir(JSONObject().put("tipo", "gravar").put("revisao", revisao).put("tudo", r.paraPc.json(sincronia = true)))
                when (val erro = resposta.optString("erro")) { "" -> Unit; "mudou" -> return@withTransaction null; else -> falha(erro) }
                revisao = resposta.getString("revisao")
                novos = resposta.getJSONObject("novos").let { n -> n.keys().asSequence().associate { it.toLong() to n.getLong(it) } }
                marcas = resposta.getJSONObject("marcas").let { n -> n.keys().asSequence().associate { it.toLong() to n.getString(it) } }
                feita = Feita(enviou = true)
            }
            val volta = r.paraCa(novos, marcas)
            val gravados = volta.tudo?.let { t ->
                feita = feita.copy(recebeu = true, preferencias = t.preferencias != aqui.preferencias)
                biblioteca.substituir(t)
            }.orEmpty()
            volta.base(gravados, biblioteca.q.contas().associate { it.id to it.perfil })
        } ?: return null
        // Só depois do banco: se o app fechar entre os dois, a próxima rodada encontra tudo igual e apenas refaz a base.
        Guardada(revisao, resumoDaqui(), base).gravar(arquivo)
        return feita
    }
}

/** A base e com que versão dos dois lados ela foi feita. */
internal class Guardada(val revisao: String, val daqui: String, val base: Base) {
    fun gravar(f: AtomicFile) = f.writeText(
        JSONObject().put("revisao", revisao).put("daqui", daqui).put("tudo", base.tudo.json(sincronia = true))
            .put("numeros", JSONObject(base.daqui.entries.associate { (c, m) -> c.name to JSONObject(m.entries.associate { it.key.toString() to it.value }) }))
            .put("pares", JSONArray(base.pares.map { JSONObject().put("pc", it.pc).put("marca", it.marca).put("aqui", it.aqui).put("perfil", it.perfil) })).toString(),
    )
    companion object {
        /** Sem base, ou com uma estragada, os dois lados são juntados como na primeira vez: nada se perde. */
        fun ler(f: AtomicFile): Guardada? = try {
            val j = JSONObject(f.readText())
            val n = j.getJSONObject("numeros")
            Guardada(j.getString("revisao"), j.getString("daqui"), Base(
                Tudo.de(j.getJSONObject("tudo")),
                Coisa.entries.associateWith { c -> n.getJSONObject(c.name).let { m -> m.keys().asSequence().associate { it.toLong() to m.getLong(it) } } },
                j.getJSONArray("pares").objetos().map { Par(it.getLong("pc"), it.getString("marca"), it.getLong("aqui"), it.getString("perfil")) },
            ))
        } catch (_: FileNotFoundException) { null } catch (_: JSONException) { null } catch (_: Falha) { null }
    }
}

package com.giosepeluiz.multipicsart.dados

import androidx.room.withTransaction
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

const val FORMATO_ARQUIVO = "multi-picsart"
const val VERSAO_ARQUIVO = 2
const val MAX_ARQUIVO = 64 * 1024 * 1024
private const val MAX_HISTORICO = 100_000
private const val MAX_FOTOS = 20_000

/** Preferências que valem no PC e no celular, com os valores aceitos. Só estas saem no arquivo e na sincronização. */
val PREFERENCIAS = mapOf(
    "tema" to listOf("sistema", "claro", "escuro"),
    "fonte" to listOf("pequeno", "medio", "grande", "muito-grande"),
    "idioma" to listOf("sistema", "pt-BR", "pt-PT", "en", "es"),
    "formato" to listOf("original", "ultimo", "png", "jpeg-baixa", "jpeg-media", "jpeg-alta", "webp", "pdf", "jxl"),
    "ultimoFormato" to listOf("original", "png", "jpeg-baixa", "jpeg-media", "jpeg-alta", "webp", "pdf", "jxl"),
    "memoria" to listOf("15", "30", "60", "nunca"),
    "atualizar" to listOf("sim", "nao"),
    "blocosImagens" to listOf("sim", "nao"),
)

data class DaConta(
    val lugar: Long, val nome: String?, val apelido: String?, val inicio: Long?, val pacote: Pacote,
    val historico: List<Feito> = emptyList(), val fotos: List<FotoMarcada> = emptyList(),
    /** Só na sincronização: muda quando a conta é removida e outra entra no lugar. */
    val marca: String? = null,
)

/** Todos os dados e preferências do app, menos o login do PicsArt, que nunca sai do aparelho. */
data class Tudo(val contas: List<DaConta>, val blocos: List<BlocoLinha>, val etiquetas: List<Etiqueta>, val preferencias: Map<String, String>) {
    /** `sincronia`: leva também o que serve para achar a mesma conta nos dois aparelhos. O arquivo não leva o nome. */
    fun json(sincronia: Boolean = false): JSONObject = JSONObject().put("formato", FORMATO_ARQUIVO).put("versao", VERSAO_ARQUIVO)
        .put("contas", JSONArray(contas.map { c ->
            JSONObject().put("lugar", c.lugar).put("apelido", c.apelido ?: JSONObject.NULL).put("inicio", c.inicio ?: JSONObject.NULL)
                .put("perfis", JSONArray(c.pacote.perfis.map { it.json() })).put("prompts", JSONArray(c.pacote.prompts.map { it.json() }))
                .put("historico", JSONArray(c.historico.map { it.config.json(JSONObject().put("id", it.id).put("texto", it.texto).put("criado_em", it.criadoEm)) }))
                .put("fotos", JSONArray(c.fotos.map { f ->
                    JSONObject().put("id", f.id).put("url", f.foto.url).put("previa", f.foto.previa ?: JSONObject.NULL).put("nome", f.foto.nome)
                        .put("criado_em", f.criadoEm).put("etiquetas", JSONArray(f.etiquetas))
                }))
                .also { if (sincronia) it.put("nome", c.nome ?: JSONObject.NULL).put("marca", c.marca ?: JSONObject.NULL) }
        }))
        .put("blocos", JSONArray(blocos.map { JSONObject().put("id", it.id).put("grupo", it.grupo).put("nome", it.nome).put("texto", it.texto) }))
        .put("etiquetas", JSONArray(etiquetas.map { JSONObject().put("id", it.id).put("nome", it.nome).put("cor", it.cor) }))
        .put("preferencias", JSONObject(preferencias))

    companion object {
        /** Aceita a versão 1 (só perfis, prompts e blocos) e a 2. Arquivo com qualquer parte ruim é recusado inteiro. */
        fun ler(texto: String): Tudo = try { de(JSONObject(texto)) } catch (_: JSONException) { falha("arquivo") } catch (_: Falha) { falha("arquivo") }

        fun de(j: JSONObject): Tudo {
            if (j.getString("formato") != FORMATO_ARQUIVO || j.getInt("versao") !in 1..VERSAO_ARQUIVO) falha("arquivo")
            val contas = j.getJSONArray("contas").objetos().map(::conta)
            val blocos = j.lista("blocos").map { lerBloco(it).copy(id = it.optLong("id")).limpo() }
            val etiquetas = j.lista("etiquetas").map {
                val cor = it.getInt("cor")
                if (cor !in 0..7) falha("arquivo")
                Etiqueta(it.optLong("id"), limparNome(it.getString("nome"), NOME_ETIQUETA) ?: falha("arquivo"), cor)
            }
            val p = j.optJSONObject("preferencias") ?: JSONObject()
            if (contas.size !in 1..MAX_CONTAS || contas.distinctBy { it.lugar }.size != contas.size || blocos.size > 1000 || etiquetas.size > 1000) falha("arquivo")
            return Tudo(contas, blocos, etiquetas, PREFERENCIAS.filter { (k, v) -> p.optString(k) in v }.mapValues { p.getString(it.key) })
        }

        private fun conta(j: JSONObject): DaConta {
            val historico = j.lista("historico").map {
                Feito(it.optLong("id"), limparTexto(it.getString("texto")), Config.de(it)?.takeIf { c -> c.valida() } ?: falha("arquivo"), it.getLong("criado_em"))
            }
            val fotos = j.lista("fotos").map {
                val url = it.getString("url")
                val marcas = it.getJSONArray("etiquetas").let { a -> List(a.length()) { i -> a.getLong(i) } }
                if (!doPicsart(url)) falha("arquivo")
                FotoMarcada(it.optLong("id"), Foto(url, it.texto("previa")?.takeIf(::doPicsart), limparNome(it.optString("nome"), 200).orEmpty()), it.getLong("criado_em"), marcas)
            }
            if (historico.size > MAX_HISTORICO || fotos.size > MAX_FOTOS) falha("arquivo")
            return DaConta(j.getLong("lugar"), j.texto("nome"), j.texto("apelido")?.let { limparNome(it, 40) }, j.numero("inicio"), lerPacote(j)?.conferido() ?: falha("arquivo"), historico, fotos, j.texto("marca"))
        }
        private fun JSONObject.lista(k: String) = optJSONArray(k)?.objetos().orEmpty()
    }
}

/** Lê tudo de uma vez, para um arquivo ou para sincronizar. */
suspend fun Biblioteca.tudo(so: Long? = null): Tudo = banco.withTransaction {
    val contas = q.contas().filter { so == null || it.id == so }.map { c ->
        val marcas = q.marcas(c.id).groupBy({ it.chave }, { it.etiquetaId })
        DaConta(
            c.id, c.nome, c.apelido, q.inicio(c.id), Pacote(perfis(c.id), promptsEmOrdem(c.id)), q.historicoInteiro(c.id).map { it.feito() },
            q.fotos(c.id).map { FotoMarcada(it.id, Foto(it.url, it.previa, it.nome), it.criadoEm, marcas[it.chave].orEmpty()) }, c.perfil,
        )
    }
    Tudo(contas, q.blocos(), q.etiquetas(), (if (so == null) PREFERENCIAS.keys else emptySet()).mapNotNull { k -> q.preferencia(k)?.let { k to it } }.toMap())
}

/**
 * Acrescenta o que veio de um arquivo, sem apagar nada e sem repetir o que já existe. Devolve quantas contas mudaram.
 * Com `conta`, tudo entra nela. Sem, cada parte vai para o mesmo lugar, e a conta que falta é criada.
 */
suspend fun Biblioteca.importar(t: Tudo, conta: Long?, comPreferencias: Boolean): Int = banco.withTransaction {
    val etiquetas = t.etiquetas.associate { e -> e.id to (q.etiquetas().firstOrNull { it.nome == e.nome }?.id ?: q.criar(e.copy(id = 0))) }
    t.blocos.forEach { q.criar(it.copy(id = 0)) }
    for (c in t.contas) {
        val lugar = conta ?: c.lugar
        if (lugar !in 1..MAX_CONTAS) falha("arquivo")
        if (q.contas().none { it.id == lugar }) criarConta(lugar)
        val perfis = juntar(lugar, c.pacote)
        val atual = q.contas().first { it.id == lugar }
        if (atual.apelido == null && c.apelido != null) q.apelidar(lugar, c.apelido)
        if (q.inicio(lugar) == null) perfis[c.inicio]?.let { q.gravar(InicioLinha(lugar, it)) }
        val tem = q.historicoInteiro(lugar).map { it.criadoEm to it.texto }.toSet()
        for (f in c.historico.sortedBy { it.criadoEm }) if (f.criadoEm to f.texto !in tem) q.criar(f.linha(lugar))
        for (f in c.fotos) for (e in f.etiquetas) etiquetas[e]?.let { marcar(lugar, f.foto, it, true) }
    }
    if (comPreferencias) t.preferencias.forEach { (k, v) -> definir(k, v) }
    t.contas.size
}

/**
 * Deixa as contas de `t`, os blocos, as etiquetas e as preferências exatamente assim. Número positivo é daqui; negativo é novo.
 * O que não veio foi apagado. Conta que não veio não é tocada. Devolve o número que cada coisa nova ganhou. O PC faz o mesmo em `tudo.rs`.
 */
suspend fun Biblioteca.substituir(t: Tudo): Map<Long, Long> = banco.withTransaction {
    val novos = mutableMapOf<Long, Long>()
    fun certo(id: Long?) = if (id != null && id < 0) novos[id] else id
    val velhas = q.etiquetas()
    velhas.filter { v -> t.etiquetas.none { it.id == v.id } }.forEach { q.excluirEtiqueta(it.id) }
    for (e in t.etiquetas) if (e.id < 0) novos[e.id] = q.criar(e.copy(id = 0)) else if (e !in velhas) q.mudar(e)
    val velhos = q.blocos()
    velhos.filter { v -> t.blocos.none { it.id == v.id } }.forEach { q.excluirBloco(it.id) }
    for (b in t.blocos) {
        if (b.id >= 0) { if (b !in velhos) q.mudar(b); continue }
        q.criar(b.copy(id = 0))
        novos[b.id] = q.blocos().first { it.grupo == b.grupo && it.nome == b.nome && it.texto == b.texto }.id
    }
    for (c in t.contas.sortedBy { it.lugar < 0 }) {
        val lugar = if (c.lugar > 0) c.lugar else (1L..MAX_CONTAS).first { l -> q.contas().none { it.id == l } }.also { criarConta(it); novos[c.lugar] = it }
        q.apelidar(lugar, c.apelido)
        val perfis = perfis(lugar)
        perfis.filter { v -> c.pacote.perfis.none { it.id == v.id } }.forEach { q.excluirPerfil(lugar, it.id!!) }
        val ordem = c.pacote.perfis.map { p -> if (p.id!! < 0) gravarPerfil(lugar, p.copy(id = null)).also { novos[p.id] = it } else p.id.also { if (p !in perfis) gravarPerfil(lugar, p) } }
        ordenar(lugar, Tipo.PERFIS, ordem)
        definirInicio(lugar, certo(c.inicio)?.takeIf { it in ordem })
        val prompts = promptsEmOrdem(lugar)
        prompts.filter { v -> c.pacote.prompts.none { it.id == v.id } }.forEach { q.excluirPrompt(lugar, it.id!!) }
        ordenar(lugar, Tipo.PROMPTS, c.pacote.prompts.map { x ->
            val p = x.copy(perfilId = certo(x.perfilId))
            if (p.id!! < 0) gravarPrompt(lugar, p.copy(id = null)).also { novos[p.id] = it } else p.id.also { if (p !in prompts) gravarPrompt(lugar, p) }
        })
        val ficam = c.historico.mapTo(HashSet()) { it.id }
        q.historicoInteiro(lugar).filter { it.id !in ficam }.forEach { q.excluirFeito(it.id) }
        c.historico.filter { it.id < 0 }.forEach { novos[it.id] = q.criar(it.linha(lugar)) }
        val marcas = c.fotos.associate { chaveDe(it.foto.url) to it }
        q.fotos(lugar).filter { it.chave !in marcas }.forEach { q.excluirFoto(it.id) }
        val feitas = q.marcas(lugar).groupBy({ it.chave }, { it.etiquetaId })
        for ((chave, f) in marcas) {
            val quais = f.etiquetas.mapNotNull(::certo)
            if (feitas[chave].orEmpty().toSet() == quais.toSet()) continue
            val id = q.foto(lugar, chave)?.id ?: q.criar(FotoLinha(0, lugar, chave, f.foto.url, f.foto.previa, f.foto.nome, f.criadoEm))
            quais.forEach { q.marcar(MarcaLinha(id, it)) }
            (feitas[chave].orEmpty() - quais.toSet()).forEach { q.desmarcar(id, it) }
        }
    }
    q.tirarFotosSemEtiqueta()
    t.preferencias.forEach { (k, v) -> definir(k, v) }
    novos
}

internal fun Feito.linha(conta: Long) = FeitoLinha(0, conta, texto, config.modo, config.modelo, config.modeloNome, config.opcoesJson(), config.quantidade, criadoEm)

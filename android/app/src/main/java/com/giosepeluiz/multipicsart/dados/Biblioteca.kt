package com.giosepeluiz.multipicsart.dados

import android.net.Uri
import androidx.room.withTransaction
import com.giosepeluiz.multipicsart.texto.Textos
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

const val MAX_CONTAS = 5
internal const val BLOCOS_NOVOS = "blocosNovos"

/** Os que já vinham antes dos blocos detalhados. */
private const val BLOCOS_ANTIGOS = 24

enum class Tipo { PERFIS, PROMPTS }

/** Só endereços https do PicsArt, sem usuário nem porta. */
fun doPicsart(url: String): Boolean {
    val u = Uri.parse(url)
    val casa = u.host.orEmpty()
    return url.length <= 4096 && u.scheme == "https" && u.userInfo == null && u.port == -1 && (casa == "picsart.com" || casa.endsWith(".picsart.com"))
}

/** Uma foto do histórico do site é sempre a mesma, mesmo quando os parâmetros do endereço mudam. */
internal fun chaveDe(url: String) = Uri.parse(url).buildUpon().clearQuery().fragment(null).build().toString()

private fun PerfilLinha.perfil() = Perfil(id, nome, Config(modelo, modeloNome, opcoesDe(opcoes), quantidade, modo))
private fun UltimaLinha.ultima() = Ultima(perfilId, Config(modelo, modeloNome, opcoesDe(opcoes), quantidade, modo), texto)
internal fun FeitoLinha.feito() = Feito(id, texto, Config(modelo, modeloNome, opcoesDe(opcoes), quantidade, modo), criadoEm)
private fun opcoesDe(s: String) = Config.lerOpcoes(JSONObject(s)).orEmpty()

/** Regras de contas, perfis, prompts, histórico, blocos e etiquetas: as mesmas do PC (`src-tauri/src/biblioteca.rs` e vizinhos). */
class Biblioteca(internal val banco: Banco, private val fabrica: Fabrica, private val agora: () -> Long = System::currentTimeMillis) {
    internal val q = banco.consultas()

    // ---------- Contas ----------
    val contas: Flow<List<Conta>> = q.verContas()

    /** A primeira abertura já tem uma conta, com exemplos, blocos e etiquetas. */
    suspend fun preparar() = banco.withTransaction {
        if (q.contas().isNotEmpty()) return@withTransaction detalharBlocos()
        val f = exemplos()
        f.blocos.forEach { q.criar(it) }
        f.etiquetas.forEachIndexed { i, nome -> q.criar(Etiqueta(0, nome, i)) }
        adicionarConta()
    }

    /** Para quem já usava o app. Os exemplos que a pessoa apagou não voltam. */
    private suspend fun detalharBlocos() {
        if (q.preferencia(BLOCOS_NOVOS) != "faltam") return
        val textos = fabrica.extras.entries.associate { "fabrica:${it.value.mini}" to it.key }
        for (b in q.blocos()) textos[b.texto]?.let { q.mudar(b.copy(texto = it)) }
        exemplos().blocos.drop(BLOCOS_ANTIGOS).forEach { q.criar(it) }
        definir(BLOCOS_NOVOS, "chegaram")
    }

    private suspend fun exemplos() = fabrica.porIdioma.getValue(Textos.emUso(q.preferencia("idioma") ?: "sistema"))

    /** Cria a conta no primeiro lugar livre, já com os exemplos. `null` quando já existem cinco. */
    suspend fun adicionarConta(): Long? = banco.withTransaction {
        val usados = q.contas().map { it.id }
        val id = (1L..MAX_CONTAS).firstOrNull { it !in usados } ?: return@withTransaction null
        criarConta(id)
        juntar(id, exemplos().pacote)
        id
    }
    internal suspend fun criarConta(id: Long) = q.criar(Conta(id, "conta-" + UUID.randomUUID()))

    /** Remove a conta e tudo o que é dela. Remover a última deixa uma vazia no lugar. Devolve o perfil do navegador, para apagar. */
    suspend fun removerConta(id: Long, copiarPara: Long? = null): String? = banco.withTransaction {
        val perfil = q.contas().firstOrNull { it.id == id }?.perfil ?: return@withTransaction null
        if (copiarPara != null && copiarPara != id) juntar(copiarPara, pacote(id))
        q.removerConta(id)
        if (q.contas().isEmpty()) adicionarConta()
        perfil
    }

    suspend fun apelidar(id: Long, apelido: String) = q.apelidar(id, limparNome(apelido, 40))

    /** Guarda quem está na conta. Devolve `true` quando a conta passou a ser de outra pessoa. */
    suspend fun identificar(id: Long, nome: String, foto: String?): Boolean {
        if (!Regex("@[\\p{L}\\p{N}._-]{1,60}").matches(nome)) falha("nome")
        val antes = q.contas().firstOrNull { it.id == id }?.nome
        q.identificar(id, nome, foto?.takeIf(::doPicsart))
        return antes != null && antes != nome
    }

    suspend fun creditar(id: Long, saldo: Long, renova: String?) {
        if (saldo !in 0..1_000_000_000) falha("acao")
        q.creditar(id, saldo, renova?.takeIf { r -> r.length <= 40 && r.all { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' || it in "+-:. " } }, agora())
    }

    // ---------- Preferências ----------
    val preferencias: Flow<Map<String, String>> = q.verPreferencias().map { l -> l.associate { it.chave to it.valor } }
    suspend fun preferencia(chave: String) = q.preferencia(chave)
    suspend fun definir(chave: String, valor: String) = q.definir(Preferencia(chave, valor))

    // ---------- Perfis ----------
    fun verPerfis(conta: Long): Flow<List<Perfil>> = q.verPerfis(conta).map { l -> l.map { it.perfil() } }
    suspend fun perfis(conta: Long) = q.perfis(conta).map { it.perfil() }

    suspend fun salvarPerfil(conta: Long, p: Perfil): Long = banco.withTransaction {
        val nome = limparNome(p.nome, NOME_PERFIL) ?: falha("sem_nome")
        if (!p.config.valida()) falha("config")
        gravarPerfil(conta, p.copy(nome = nome))
    }

    internal suspend fun gravarPerfil(conta: Long, p: Perfil): Long {
        val c = p.config
        val velho = p.id?.let { id -> q.perfis(conta).firstOrNull { it.id == id } ?: falha("sumiu") }
        val linha = PerfilLinha(velho?.id ?: 0, conta, p.nome, c.modo, c.modelo, c.modeloNome, c.opcoesJson(), c.quantidade, velho?.ordem ?: q.ordemDePerfil(conta))
        if (velho == null) return q.criar(linha)
        q.mudar(linha)
        return linha.id
    }

    /** Botão Atualizar da página: a configuração nova, no perfil de sempre. */
    suspend fun atualizarPerfil(conta: Long, id: Long, config: Config) {
        val nome = perfis(conta).firstOrNull { it.id == id }?.nome ?: falha("sumiu")
        salvarPerfil(conta, Perfil(id, nome, config))
    }

    // ---------- Prompts ----------
    private fun montar(linhas: List<PromptLinha>, valores: List<ValorLinha>): List<Prompt> {
        val por = valores.groupBy { it.promptId }
        return linhas.map { p -> Prompt(p.id, p.titulo, p.texto, p.perfilId, p.categoria, p.favorito, por[p.id].orEmpty().groupBy({ it.campo }, { it.valor })) }
    }
    fun verPrompts(conta: Long): Flow<List<Prompt>> = combine(q.verPrompts(conta), q.verValores(conta), ::montar)
    suspend fun prompts(conta: Long) = montar(q.prompts(conta), q.valores(conta))
    /** Só a ordem escolhida pela pessoa, sem separar os favoritos. */
    internal suspend fun promptsEmOrdem(conta: Long) = montar(q.prompts(conta).sortedWith(compareBy({ it.ordem }, { it.id })), q.valores(conta))

    suspend fun salvarPrompt(conta: Long, p: Prompt): Long = banco.withTransaction {
        val limpo = p.limpo() ?: falha("sem_nome")
        if (limpo.texto.isBlank()) falha("sem_texto")
        gravarPrompt(conta, limpo)
    }

    internal suspend fun gravarPrompt(conta: Long, p: Prompt): Long {
        val velho = p.id?.let { id -> q.prompts(conta).firstOrNull { it.id == id } ?: falha("sumiu") }
        val linha = PromptLinha(velho?.id ?: 0, conta, p.titulo, p.texto, p.perfilId, p.categoria, p.favorito, velho?.ordem ?: q.ordemDePrompt(conta), velho?.usadoEm)
        val id = if (velho == null) q.criar(linha) else linha.id.also { q.mudar(linha) }
        // O primeiro valor de cada campo é o que aparece ao usar.
        q.esquecerValores(id)
        for ((campo, l) in p.valores) l.take(10).forEachIndexed { i, v -> q.guardar(ValorLinha(id, campo, v, 10L - i)) }
        return id
    }

    /** Guarda os valores usados e devolve o perfil ligado ao prompt. */
    suspend fun usarPrompt(conta: Long, id: Long, valores: Map<String, String>): Perfil? = banco.withTransaction {
        val p = q.prompts(conta).firstOrNull { it.id == id } ?: falha("sumiu")
        val hora = agora()
        q.usado(id, hora)
        for ((k, v) in valores.entries.take(200)) {
            val campo = limparNome(k, 60) ?: continue
            q.guardar(ValorLinha(id, campo, limparNome(v, 500) ?: continue, hora))
            q.soDezValores(id, campo)
        }
        perfis(conta).firstOrNull { it.id == p.perfilId }
    }

    // ---------- Ordem, exclusão e cópia ----------
    suspend fun excluir(conta: Long, tipo: Tipo, id: Long) = if (tipo == Tipo.PERFIS) q.excluirPerfil(conta, id) else q.excluirPrompt(conta, id)

    suspend fun ordenar(conta: Long, tipo: Tipo, ids: List<Long>) = banco.withTransaction {
        ids.forEachIndexed { i, id -> if (tipo == Tipo.PERFIS) q.ordenarPerfil(conta, id, i + 1) else q.ordenarPrompt(conta, id, i + 1) }
    }

    /** Copia um item para outra conta, ou para a mesma quando `duplicar`. Prompt com perfil leva o perfil junto. */
    suspend fun copiarItem(conta: Long, tipo: Tipo, id: Long, para: Long) {
        val p = pacote(conta)
        juntar(para, if (tipo == Tipo.PERFIS) Pacote(p.perfis.filter { it.id == id }) else {
            val prompts = p.prompts.filter { it.id == id }
            Pacote(p.perfis.filter { x -> prompts.any { it.perfilId == x.id } }, prompts)
        })
    }

    suspend fun reporExemplos(conta: Long) { juntar(conta, exemplos().pacote) }
    internal suspend fun pacote(conta: Long) = Pacote(perfis(conta), prompts(conta))

    /** Acrescenta à conta sem apagar nada. Item idêntico a um que já existe não é duplicado. Devolve o número novo de cada perfil. */
    internal suspend fun juntar(conta: Long, p: Pacote): Map<Long?, Long> = banco.withTransaction {
        val temPerfis = perfis(conta)
        val temPrompts = prompts(conta)
        val novos = p.perfis.associate { x -> x.id to (temPerfis.firstOrNull { it.nome == x.nome && it.config == x.config }?.id ?: gravarPerfil(conta, x.copy(id = null))) }
        for (x in p.prompts) {
            if (temPrompts.none { it.titulo == x.titulo && it.texto == x.texto }) gravarPrompt(conta, x.copy(id = null, perfilId = x.perfilId?.let(novos::get)))
        }
        novos
    }

    // ---------- Última configuração e como a conta abre ----------
    fun verUltima(conta: Long): Flow<Ultima?> = q.verUltima(conta).map { it?.ultima() }
    fun verInicio(conta: Long): Flow<Long?> = q.verInicio(conta)
    suspend fun definirInicio(conta: Long, perfil: Long?) = if (perfil == null) q.semInicio(conta) else q.gravar(InicioLinha(conta, perfil))

    suspend fun gravarUltima(conta: Long, u: Ultima) = banco.withTransaction {
        val c = u.config
        if (!c.valida()) falha("config")
        // Perfil que não é desta conta, ou que já foi excluído, vira "nenhum".
        val perfil = u.perfilId?.takeIf { id -> q.perfis(conta).any { it.id == id } }
        q.gravar(UltimaLinha(conta, perfil, c.modo, c.modelo, c.modeloNome, c.opcoesJson(), c.quantidade, limparTexto(u.texto), agora()))
    }

    /** Foi para um modo que o app não acompanha (Áudio): mantém a última configuração, mas não a repõe ao abrir. */
    suspend fun ultimoModo(conta: Long, modo: String) = if (modo == "audio") q.ultimoModo(conta, modo) else falha("acao")

    // ---------- Histórico ----------
    fun mudouHistorico(conta: Long) = q.verUltimoFeito(conta).distinctUntilChanged()
    suspend fun registrar(conta: Long, texto: String, c: Config) {
        if (!c.valida()) falha("config")
        q.criar(FeitoLinha(0, conta, limparTexto(texto), c.modo, c.modelo, c.modeloNome, c.opcoesJson(), c.quantidade, agora()))
    }
    /** Mais novos primeiro, de cem em cem. `antes` é o último já mostrado. */
    suspend fun historico(conta: Long, busca: String, antes: Long? = null) = q.historico(conta, busca.trim(), antes).map { it.feito() }
    suspend fun limparHistorico(conta: Long) = q.limparHistorico(conta)

    // ---------- Blocos ----------
    val blocos: Flow<List<BlocoLinha>> = q.verBlocos()
    suspend fun salvarBloco(b: BlocoLinha) = b.limpo().let { if (it.id == 0L) q.criar(it) else q.mudar(it) }
    suspend fun excluirBloco(id: Long) = q.excluirBloco(id)
    suspend fun reporBlocos() = banco.withTransaction { exemplos().blocos.forEach { q.criar(it) } }

    // ---------- Etiquetas e fotos ----------
    val etiquetas: Flow<List<Etiqueta>> = q.verEtiquetas()
    fun verMarcas(conta: Long): Flow<Map<String, List<Long>>> = q.verMarcas(conta).map { l -> l.groupBy({ it.chave }, { it.etiquetaId }) }
    fun verFotos(conta: Long): Flow<List<FotoMarcada>> = combine(q.verFotos(conta), verMarcas(conta)) { fotos, marcas ->
        fotos.map { FotoMarcada(it.id, Foto(it.url, it.previa, it.nome), it.criadoEm, marcas[it.chave].orEmpty()) }
    }

    suspend fun salvarEtiqueta(e: Etiqueta): Long {
        val limpa = e.copy(nome = limparNome(e.nome, NOME_ETIQUETA) ?: falha("sem_nome"))
        if (e.cor !in 0..7) falha("acao")
        return if (e.id == 0L) q.criar(limpa) else e.id.also { q.mudar(limpa) }
    }
    suspend fun excluirEtiqueta(id: Long) = banco.withTransaction { q.excluirEtiqueta(id); q.tirarFotosSemEtiqueta() }

    /** Marca ou desmarca uma foto. Foto sem etiqueta sai do banco. */
    suspend fun marcar(conta: Long, f: Foto, etiqueta: Long, marcada: Boolean) = banco.withTransaction {
        if (!doPicsart(f.url)) falha("origem")
        val chave = chaveDe(f.url)
        val velha = q.foto(conta, chave)
        if (marcada) {
            if (q.etiquetas().none { it.id == etiqueta }) falha("sumiu")
            val nova = FotoLinha(velha?.id ?: 0, conta, chave, f.url, f.previa?.takeIf(::doPicsart) ?: velha?.previa, limparNome(f.nome, 200).orEmpty(), velha?.criadoEm ?: agora())
            val id = if (velha == null) q.criar(nova) else velha.id.also { q.mudar(nova) }
            q.marcar(MarcaLinha(id, etiqueta))
        } else if (velha != null) {
            q.desmarcar(velha.id, etiqueta)
            q.tirarFotosSemEtiqueta()
        }
    }

    // ---------- O que a página do site mostra ----------
    /** Muda só com perfis, etiquetas e marcas: a última configuração vem do próprio site e não precisa voltar para ele a cada toque. */
    fun paraOSite(conta: Long): Flow<String> = combine(verPerfis(conta), verInicio(conta), etiquetas, verMarcas(conta)) { perfis, inicio, etiquetas, marcas ->
        JSONObject()
            .put("perfis", JSONArray(perfis.map { it.json() })).put("inicio", inicio ?: JSONObject.NULL)
            .put("etiquetas", JSONArray(etiquetas.map { JSONObject().put("id", it.id).put("nome", it.nome).put("cor", it.cor) }))
            .put("marcas", JSONObject(marcas.mapValues { JSONArray(it.value) })).toString()
    }.distinctUntilChanged().map { s ->
        val u = q.ultima(conta)?.ultima()
        JSONObject(s).put("ultima", u?.config?.json(JSONObject().put("perfil_id", u.perfilId ?: JSONObject.NULL).put("texto", u.texto)) ?: JSONObject.NULL).toString()
    }

    /** Passa os exemplos para o idioma em uso. O que a pessoa mudou, ou já preencheu, fica como está. */
    suspend fun traduzirExemplos() = banco.withTransaction {
        val nova = exemplos()
        for (velha in fabrica.porIdioma.values) {
            for (conta in q.contas().map { it.id }) {
                for (p in q.perfis(conta)) {
                    val i = velha.pacote.perfis.indexOfFirst { it.nome == p.nome && it.config == p.perfil().config }
                    if (i >= 0) q.mudar(p.copy(nome = nova.pacote.perfis[i].nome))
                }
                val comValores = q.valores(conta).map { it.promptId }.toSet()
                for (p in q.prompts(conta)) {
                    val i = velha.pacote.prompts.indexOfFirst { it.titulo == p.titulo && it.texto == p.texto }
                    if (i >= 0 && p.id !in comValores) q.mudar(p.copy(titulo = nova.pacote.prompts[i].titulo, texto = nova.pacote.prompts[i].texto))
                }
            }
            for (b in q.blocos()) velha.blocos.indexOfFirst { it.grupo == b.grupo && it.nome == b.nome && it.texto == b.texto }.takeIf { it >= 0 }
                ?.let { q.mudar(b.copy(nome = nova.blocos[it].nome, texto = nova.blocos[it].texto)) }
            for (e in q.etiquetas()) velha.etiquetas.indexOf(e.nome).takeIf { it >= 0 }?.let { q.mudar(e.copy(nome = nova.etiquetas[it])) }
        }
    }
}

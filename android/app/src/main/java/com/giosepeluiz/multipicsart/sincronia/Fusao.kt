package com.giosepeluiz.multipicsart.sincronia

import com.giosepeluiz.multipicsart.dados.BlocoLinha
import com.giosepeluiz.multipicsart.dados.DaConta
import com.giosepeluiz.multipicsart.dados.Etiqueta
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.dados.Foto
import com.giosepeluiz.multipicsart.dados.FotoMarcada
import com.giosepeluiz.multipicsart.dados.MAX_CONTAS
import com.giosepeluiz.multipicsart.dados.NOME_PERFIL
import com.giosepeluiz.multipicsart.dados.Pacote
import com.giosepeluiz.multipicsart.dados.Perfil
import com.giosepeluiz.multipicsart.dados.Prompt
import com.giosepeluiz.multipicsart.dados.TITULO
import com.giosepeluiz.multipicsart.dados.Tudo
import com.giosepeluiz.multipicsart.dados.chaveDe
import com.giosepeluiz.multipicsart.dados.cortar

/*
 * Junta os dados do PC e do celular, comparando os dois com o que tinham em comum na última vez (a base).
 *
 * - Mudou de um lado só: vale essa mudança. Apagado de um lado e intocado do outro: some dos dois.
 * - Apagado de um lado e mudado do outro: fica o mudado.
 * - Mudado dos dois lados: vale o do PC, menos o texto de um prompt e a configuração de um perfil, que ficam os dois.
 *
 * Aqui dentro todos os números são os do PC. O que só existe no celular ganha um número negativo.
 */

enum class Coisa { PERFIL, PROMPT, FEITO, BLOCO, ETIQUETA }

/** A mesma conta nos dois aparelhos. `marca` e `perfil` mudam quando a conta é removida e outra entra no lugar. */
data class Par(val pc: Long, val marca: String, val aqui: Long, val perfil: String)

/** O que os dois tinham em comum. `daqui`: número no PC e o número da mesma coisa no celular. */
data class Base(val tudo: Tudo, val daqui: Map<Coisa, Map<Long, Long>>, val pares: List<Par>)

class Resultado(
    /** O que o PC deve ter. `null` se ele já está certo. */
    val paraPc: Tudo?,
    private val junto: Tudo, private val pares: List<Pair<DaConta?, DaConta?>>, private val velhos: List<Par>,
    private val aqui: Tudo, private val aquiNeutro: Tudo, private val locais: Map<Coisa, Map<Long, Long>>,
) {
    /** Depois que o PC gravou, com os números que ele deu ao que era novo: o que o celular deve ter. */
    fun paraCa(novos: Map<Long, Long>, marcas: Map<Long, String>): Volta {
        val daqui = locais.mapValues { (_, m) -> m.mapKeys { novos[it.key] ?: it.key } }
        val certo = junto.comNumeros { _, id -> novos[id] ?: id }
        var proximo = 0L
        val vai = Coisa.entries.associateWith { mutableMapOf<Long, Long>() }
        // Número do PC para o daqui. O que é novo para o celular ganha um negativo até ser gravado.
        val local = certo.comNumeros { c, id -> vai.getValue(c).getOrPut(id) { daqui[c]?.get(id) ?: --proximo } }
        val contas = local.contas.mapIndexed { i, c -> pares[i].second?.let { c.copy(lugar = it.lugar, nome = it.nome, marca = it.marca) } ?: c.copy(lugar = --proximo, nome = null, marca = null) }
        val alvo = local.copy(contas = contas).comOriginais(aquiNeutro, aqui)
        return Volta(alvo.takeIf { !it.igual(aqui.so(contas.map { c -> c.lugar })) }) { gravados, perfis ->
            Base(
                certo,
                vai.mapValues { (_, m) -> m.mapValues { gravados[it.value] ?: it.value } },
                velhos + pares.indices.map { i ->
                    val aqui = contas[i].lugar.let { gravados[it] ?: it }
                    val la = junto.contas[i].lugar.let { novos[it] ?: it }
                    Par(la, marcas.getValue(la), aqui, perfis.getValue(aqui))
                },
            )
        }
    }
}

/** `tudo`: o que gravar no celular, ou `null` se já está certo. `base` recebe os números dados ao que era novo e o perfil de cada conta. */
class Volta(val tudo: Tudo?, val base: (Map<Long, Long>, Map<Long, String>) -> Base)

class Fusao(private val fabrica: Fabrica, private val maxAqui: Int = MAX_CONTAS) {
    private var negativo = 0L

    fun juntar(pc: Tudo, aqui: Tudo, base: Base?): Resultado {
        // Um exemplo que ninguém mudou é o mesmo em qualquer idioma: comparado sempre em português, ele não vira mudança.
        val pcN = fabrica.neutro(pc)
        val aquiN = fabrica.neutro(aqui)
        val (pares, velhos) = ligarContas(pcN.contas, aquiN.contas, base?.pares.orEmpty())
        val ligadas = Tudo(pares.map { it.second ?: vazia(0) }, aquiN.blocos, aquiN.etiquetas, aquiN.preferencias)
        val noPc = Tudo(pares.map { it.first ?: vazia(0) }, pcN.blocos, pcN.etiquetas, pcN.preferencias)
        val numeros = numerar(noPc, ligadas, base)
        val ca = ligadas.comNumeros { c, id -> numeros.getValue(c)[id] }
        val b = base?.tudo

        val contas = pares.mapIndexed { i, (p, a) ->
            val daBase = base?.pares?.firstOrNull { it.marca == p?.marca && it.perfil == a?.marca }?.let { par -> b?.contas?.firstOrNull { it.lugar == par.pc } }
            umaConta(daBase, noPc.contas[i].takeIf { p != null }, ca.contas[i].takeIf { a != null }).copy(lugar = p?.lugar ?: --negativo)
        }
        val junto = renumerar(noPc, Tudo(
            contas,
            lista(b?.blocos, noPc.blocos, ca.blocos, { it.id }) { v, p, a -> listOf(BlocoLinha(p.id, vale(v, p, a) { it.grupo }, vale(v, p, a) { it.nome }, vale(v, p, a) { it.texto })) }.distinctBy { Triple(it.grupo, it.nome, it.texto) },
            lista(b?.etiquetas, noPc.etiquetas, ca.etiquetas, { it.id }) { v, p, a -> listOf(Etiqueta(p.id, vale(v, p, a) { it.nome }, vale(v, p, a) { it.cor })) },
            (pc.preferencias.keys + aqui.preferencias.keys).mapNotNull { k ->
                val (v, p, a) = Triple(b?.preferencias?.get(k), pc.preferencias[k], aqui.preferencias[k])
                (if (b != null && p == v) a ?: p else p ?: a)?.let { k to it }
            }.toMap(),
        ))
        val certo = junto.arrumado()
        val alvo = certo.copy(contas = certo.contas.mapIndexed { i, c -> c.copy(nome = pares[i].first?.nome, marca = pares[i].first?.marca) }).comOriginais(pcN, pc)
        return Resultado(alvo.takeIf { !it.igual(pc.so(alvo.contas.map { c -> c.lugar })) }, certo, pares, velhos, aqui, aquiN, numeros.mapValues { (_, m) -> m.entries.associate { (de, para) -> para to de } })
    }

    private fun vazia(lugar: Long) = DaConta(lugar, null, null, null, Pacote())

    // ---------- Contas ----------
    /** Pelo que já estava ligado, depois pelo nome no PicsArt e, sem nome, pelo lugar. A que sobra vai para o outro aparelho. */
    private fun ligarContas(pc: List<DaConta>, aqui: List<DaConta>, base: List<Par>): Pair<List<Pair<DaConta?, DaConta?>>, List<Par>> {
        val pares = mutableListOf<Pair<DaConta?, DaConta?>>()
        val velhos = mutableListOf<Par>()
        fun livre(p: DaConta) = pares.none { it.first === p }
        fun livreAqui(a: DaConta) = pares.none { it.second === a }
        for (par in base) {
            val p = pc.firstOrNull { it.marca == par.marca }
            val a = aqui.firstOrNull { it.marca == par.perfil }
            // Cada lado entrou em uma conta diferente do PicsArt: deixam de ser a mesma.
            if (p != null && a != null) { if (p.nome == null || a.nome == null || p.nome == a.nome) pares += p to a }
            // Removida de um lado: não volta para ele sozinha, nem some do outro.
            else if (p != null || a != null) velhos += par
        }
        for (p in pc) if (livre(p) && p.nome != null) aqui.firstOrNull { it.nome == p.nome && livreAqui(it) }?.let { pares += p to it }
        fun ignorada(marca: String?) = velhos.any { it.marca == marca || it.perfil == marca }
        for (p in pc) if (livre(p) && !ignorada(p.marca)) aqui.firstOrNull { it.lugar == p.lugar && livreAqui(it) && !ignorada(it.marca) && (it.nome == null || p.nome == null) }?.let { pares += p to it }
        val novasAqui = pc.filter { livre(it) && !ignorada(it.marca) }.take((maxAqui - aqui.size).coerceAtLeast(0))
        val novasLa = aqui.filter { livreAqui(it) && !ignorada(it.marca) }.take(MAX_CONTAS - pc.size)
        return (pares + novasAqui.map { it to null } + novasLa.map { null to it }) to velhos.filter { v -> pares.none { it.first?.marca == v.marca || it.second?.marca == v.perfil } }
    }

    private fun umaConta(b: DaConta?, p: DaConta?, a: DaConta?): DaConta {
        if (p == null) return a!!
        if (a == null) return p
        val perfis = lista(b?.pacote?.perfis, p.pacote.perfis, a.pacote.perfis, { it.id!! }) { v, x, y ->
            val nome = vale(v, x, y) { it.nome }
            if (briga(v, x, y) { it.config }) listOf(Perfil(x.id, nome, x.config), Perfil(--negativo, doCelular(nome, NOME_PERFIL), y.config))
            else listOf(Perfil(x.id, nome, vale(v, x, y) { it.config }))
        }
        val prompts = lista(b?.pacote?.prompts, p.pacote.prompts, a.pacote.prompts, { it.id!! }) { v, x, y ->
            val junto = Prompt(x.id, vale(v, x, y) { it.titulo }, vale(v, x, y) { it.texto }, vale(v, x, y) { it.perfilId }, vale(v, x, y) { it.categoria }, vale(v, x, y) { it.favorito }, valores(v, x, y))
            if (briga(v, x, y) { it.texto }) listOf(junto.copy(valores = x.valores), y.copy(id = --negativo, titulo = doCelular(y.titulo, TITULO))) else listOf(junto)
        }
        val historico = lista(b?.historico, p.historico, a.historico, { it.id }) { _, x, _ -> listOf(x) }
        return p.copy(apelido = vale(b, p, a) { it.apelido }, inicio = vale(b, p, a) { it.inicio }, pacote = Pacote(perfis, prompts), historico = historico, fotos = fotos(b, p, a))
    }
    private fun doCelular(nome: String, max: Int) = nome.cortar(max - 10) + " (celular)"

    /** Últimos valores de cada campo: se os dois lados usaram o prompt, ficam os dos dois. */
    private fun valores(b: Prompt?, p: Prompt, a: Prompt): Map<String, List<String>> =
        if (!briga(b, p, a) { it.valores }) vale(b, p, a) { it.valores }
        else (p.valores.keys + a.valores.keys).associateWith { (p.valores[it].orEmpty() + a.valores[it].orEmpty()).distinct().take(10) }

    /** A foto é reconhecida pelo endereço, e cada etiqueta dela é uma escolha separada. */
    private fun fotos(b: DaConta?, p: DaConta, a: DaConta): List<FotoMarcada> {
        fun por(c: DaConta?) = c?.fotos.orEmpty().associateBy { chaveDe(it.foto.url) }
        val (vb, vp, va) = Triple(por(b), por(p), por(a))
        return (vp.keys + va.keys).mapNotNull { k ->
            fun de(m: Map<String, FotoMarcada>) = m[k]?.etiquetas.orEmpty().toSet()
            val marcas = (de(vp) + de(va)).filter { e -> val (x, y) = (e in de(vp)) to (e in de(va)); if (x == y) x else e !in de(vb) }
            (vp[k] ?: va.getValue(k)).copy(etiquetas = marcas).takeIf { marcas.isNotEmpty() }
        }
    }

    // ---------- Três vias ----------
    private fun <T, V> vale(b: T?, p: T, a: T, campo: (T) -> V): V {
        val (x, y) = campo(p) to campo(a)
        return if (b != null && x == campo(b)) y else x
    }
    private fun <T, V> briga(b: T?, p: T, a: T, campo: (T) -> V) = campo(p) != campo(a) && (b == null || (campo(b) != campo(p) && campo(b) != campo(a)))

    private fun <T> lista(base: List<T>?, pc: List<T>, aqui: List<T>, id: (T) -> Long, um: (T?, T, T) -> List<T>): List<T> {
        val (vb, vp, va) = Triple(base.orEmpty().associateBy(id), pc.associateBy(id), aqui.associateBy(id))
        val fica = ordem(base.orEmpty().map(id), pc.map(id), aqui.map(id))
        return fica.flatMap { k ->
            val (b, p, a) = Triple(vb[k], vp[k], va[k])
            when {
                p != null && a != null -> um(b, p, a)
                p != null -> if (p == b) emptyList() else listOf(p)
                a != null -> if (a == b) emptyList() else listOf(a)
                else -> emptyList()
            }
        }
    }
    /** A ordem é uma escolha só: vale a de quem mexeu nela, e a do PC se os dois mexeram. O que só um lado tem entra logo depois do vizinho. */
    private fun ordem(b: List<Long>, p: List<Long>, a: List<Long>): List<Long> {
        val comuns = b.toSet() intersect p.toSet() intersect a.toSet()
        val doPc = b.isNotEmpty() && p.filter { it in comuns } == b.filter { it in comuns } && a.filter { it in comuns } != b.filter { it in comuns }
        val (primeira, segunda) = if (doPc) a to p else p to a
        val saida = primeira.toMutableList()
        val tem = primeira.toMutableSet()
        segunda.forEachIndexed { i, k ->
            if (tem.add(k)) saida.add(if (i == 0) 0 else saida.lastIndexOf(segunda[i - 1]) + 1, k)
        }
        return saida
    }

    // ---------- Números ----------
    /** Número daqui para o do PC: pela base e, no que é novo dos dois lados, por ser idêntico. */
    private fun numerar(pc: Tudo, aqui: Tudo, base: Base?): Map<Coisa, Map<Long, Long>> {
        fun <T> ligar(c: Coisa, la: List<T>, ca: List<T>, id: (T) -> Long, igual: (T) -> Any): Map<Long, Long> {
            val antes = base?.daqui?.get(c).orEmpty().entries.associate { (de, para) -> para to de }
            val usados = antes.values.toMutableSet()
            val soltos = la.filter { id(it) !in usados }.groupByTo(LinkedHashMap(), igual)
            return ca.associate { x -> id(x) to (antes[id(x)] ?: soltos[igual(x)]?.removeFirstOrNull()?.let(id) ?: --negativo) }
        }
        val contas = pc.contas.zip(aqui.contas)
        fun <T> nasContas(c: Coisa, de: (DaConta) -> List<T>, id: (T) -> Long, igual: (T) -> Any) =
            contas.map { (p, a) -> ligar(c, de(p), de(a), id, igual) }.fold(emptyMap<Long, Long>()) { x, y -> x + y }
        return mapOf(
            Coisa.PERFIL to nasContas(Coisa.PERFIL, { it.pacote.perfis }, { it.id!! }) { it.nome to it.config },
            Coisa.PROMPT to nasContas(Coisa.PROMPT, { it.pacote.prompts }, { it.id!! }) { it.titulo to it.texto },
            Coisa.FEITO to nasContas(Coisa.FEITO, { it.historico }, { it.id }) { it.criadoEm to it.texto },
            Coisa.BLOCO to ligar(Coisa.BLOCO, pc.blocos, aqui.blocos, { it.id }) { Triple(it.grupo, it.nome, it.texto) },
            Coisa.ETIQUETA to ligar(Coisa.ETIQUETA, pc.etiquetas, aqui.etiquetas, { it.id }) { it.nome },
        )
    }

    /** O que o PC já apagou, mas mudou aqui, volta para ele como novo. */
    private fun renumerar(pc: Tudo, junto: Tudo): Tudo {
        val tem = mapOf(
            Coisa.PERFIL to pc.contas.flatMap { c -> c.pacote.perfis.map { it.id!! } }.toSet(), Coisa.PROMPT to pc.contas.flatMap { c -> c.pacote.prompts.map { it.id!! } }.toSet(),
            Coisa.FEITO to pc.contas.flatMap { c -> c.historico.map { it.id } }.toSet(), Coisa.BLOCO to pc.blocos.map { it.id }.toSet(), Coisa.ETIQUETA to pc.etiquetas.map { it.id }.toSet(),
        )
        val trocados = mutableMapOf<Pair<Coisa, Long>, Long>()
        return junto.comNumeros { c, id -> if (id < 0 || id in tem.getValue(c)) id else trocados.getOrPut(c to id) { --negativo } }
    }
}

// ---------- Tudo ----------
/** Troca os números de tudo. Um perfil ou etiqueta que não existe mais deixa de ser citado. */
internal fun Tudo.comNumeros(f: (Coisa, Long) -> Long?): Tudo {
    fun <T> novos(l: List<T>, c: Coisa, id: (T) -> Long) = l.associate { id(it) to f(c, id(it))!! }
    val e = novos(etiquetas, Coisa.ETIQUETA) { it.id }
    return copy(
        contas = contas.map { c ->
            val perfis = novos(c.pacote.perfis, Coisa.PERFIL) { it.id!! }
            c.copy(
                inicio = perfis[c.inicio],
                pacote = Pacote(c.pacote.perfis.map { it.copy(id = perfis[it.id]) }, c.pacote.prompts.map { it.copy(id = f(Coisa.PROMPT, it.id!!), perfilId = perfis[it.perfilId]) }),
                historico = c.historico.map { it.copy(id = f(Coisa.FEITO, it.id)!!) },
                fotos = c.fotos.map { x -> x.copy(id = 0, etiquetas = x.etiquetas.mapNotNull { e[it] }) },
            )
        },
        blocos = blocos.map { it.copy(id = f(Coisa.BLOCO, it.id)!!) }, etiquetas = etiquetas.map { it.copy(id = e.getValue(it.id)) },
    )
}
/** Cada coisa que não mudou volta a ser como era naquele aparelho, no idioma dele. */
internal fun Tudo.comOriginais(neutro: Tudo, original: Tudo): Tudo {
    fun <T> por(l: List<T>, o: List<T>, id: (T) -> Any?) = l.map(id).zip(l.zip(o)).toMap()
    fun <T> List<T>.voltar(m: Map<Any?, Pair<T, T>>, id: (T) -> Any?) = map { x -> m[id(x)]?.let { (n, o) -> o.takeIf { n == x } } ?: x }
    val perfis = por(neutro.contas.flatMap { it.pacote.perfis }, original.contas.flatMap { it.pacote.perfis }) { it.id }
    val prompts = por(neutro.contas.flatMap { it.pacote.prompts }, original.contas.flatMap { it.pacote.prompts }) { it.id }
    return copy(
        contas = contas.map { c -> c.copy(pacote = Pacote(c.pacote.perfis.voltar(perfis) { it.id }, c.pacote.prompts.voltar(prompts) { it.id })) },
        blocos = blocos.voltar(por(neutro.blocos, original.blocos) { it.id }) { it.id }, etiquetas = etiquetas.voltar(por(neutro.etiquetas, original.etiquetas) { it.id }) { it.id },
    )
}
/** Fotos do endereço em ordem fixa: a lista delas não tem ordem escolhida pela pessoa. */
internal fun Tudo.arrumado() = copy(contas = contas.map { c -> c.copy(historico = c.historico.sortedBy { it.criadoEm }, fotos = c.fotos.map { it.copy(id = 0, etiquetas = it.etiquetas.sorted()) }.sortedWith(compareBy({ it.criadoEm }, { it.foto.url }))) })
internal fun Tudo.so(lugares: List<Long>) = copy(contas = lugares.mapNotNull { l -> contas.firstOrNull { it.lugar == l } })
/** Mesmo conteúdo. Histórico, blocos e etiquetas são comparados sem olhar a ordem, e da foto só importa qual é. */
internal fun Tudo.igual(o: Tudo): Boolean {
    fun Tudo.forma() = arrumado().let { t -> t.copy(contas = t.contas.map { c -> c.copy(historico = c.historico.sortedBy { it.id }, fotos = c.fotos.map { FotoMarcada(0, Foto(chaveDe(it.foto.url), null, ""), 0, it.etiquetas) }.sortedBy { it.foto.url }) }, blocos = t.blocos.sortedBy { it.id }, etiquetas = t.etiquetas.sortedBy { it.id }) }
    return forma() == o.forma()
}

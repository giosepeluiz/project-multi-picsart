package com.giosepeluiz.multipicsart

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import com.giosepeluiz.multipicsart.dados.Banco
import com.giosepeluiz.multipicsart.dados.Biblioteca
import com.giosepeluiz.multipicsart.dados.BlocoLinha
import com.giosepeluiz.multipicsart.dados.Config
import com.giosepeluiz.multipicsart.dados.Etiqueta
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.dados.Foto
import com.giosepeluiz.multipicsart.dados.Perfil
import com.giosepeluiz.multipicsart.dados.Prompt
import com.giosepeluiz.multipicsart.dados.Tipo
import com.giosepeluiz.multipicsart.dados.Tudo
import com.giosepeluiz.multipicsart.dados.substituir
import com.giosepeluiz.multipicsart.dados.tudo
import com.giosepeluiz.multipicsart.sincronia.Base
import com.giosepeluiz.multipicsart.sincronia.Fusao
import com.giosepeluiz.multipicsart.texto.Textos
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config as Ambiente
import kotlin.random.Random

/** Dois aparelhos de verdade no banco. O "PC" grava com a mesma regra de `tudo.rs`. */
@RunWith(RobolectricTestRunner::class)
@Ambiente(sdk = [35], application = Application::class)
class FusaoTest {
    private val c get() = ApplicationProvider.getApplicationContext<Application>()
    private lateinit var fabrica: Fabrica
    private var relogio = 1_000L

    private inner class Aparelho(val nome: String) {
        val b = Biblioteca(Banco.naMemoria(c), fabrica) { ++relogio }
        suspend fun conta(n: Int = 0) = b.contas.first()[n].id
        suspend fun prompt(titulo: String, conta: Int = 0) = b.prompts(conta(conta)).first { it.titulo == titulo }
        suspend fun perfil(nome: String) = b.perfis(conta()).first { it.nome == nome }
        suspend fun titulos(conta: Int = 0) = b.prompts(conta(conta)).map { it.titulo }
        /** Tudo sem números: cada ligação vira o nome do que está ligado, e os exemplos ficam em português. */
        suspend fun retrato(): String = fabrica.neutro(b.tudo()).run {
            val etiqueta = etiquetas.associate { it.id to it.nome }
            contas.sortedBy { it.nome ?: "~${it.apelido}" }.joinToString("\n") { c ->
                val perfil = c.pacote.perfis.associate { it.id to it.nome }
                "${c.nome} ${c.apelido} ${perfil[c.inicio]}\n" + c.pacote.perfis.joinToString("\n") { "  P ${it.nome} ${it.config.json()}" } + "\n" +
                    c.pacote.prompts.joinToString("\n") { "  T ${it.titulo}|${it.texto}|${perfil[it.perfilId]}|${it.categoria}|${it.favorito}|${it.valores.toSortedMap()}" } + "\n" +
                    c.historico.map { "  H ${it.criadoEm} ${it.texto}" }.sorted().joinToString("\n") + "\n" + c.fotos.map { f -> "  F ${f.foto.url.substringBefore('?')} ${f.etiquetas.map { etiqueta[it] }.sortedBy { it }}" }.sorted().joinToString("\n")
            } + "\n" + blocos.map { "B ${it.grupo} ${it.nome} ${it.texto}" }.sorted().joinToString("\n") + "\n" + etiquetas.map { "E ${it.nome} ${it.cor}" }.sorted().joinToString("\n") + "\n" + preferencias.toSortedMap()
        }
    }
    private lateinit var pc: Aparelho
    private lateinit var cel: Aparelho
    private var base: Base? = null

    @Before fun abrir() {
        Textos.carregar(c)
        fabrica = Fabrica(c.assets.open("fabrica.json").bufferedReader().use { it.readText() })
        pc = Aparelho("pc"); cel = Aparelho("cel")
        runBlocking { pc.b.preparar(); cel.b.preparar() }
    }
    @After fun fechar() { pc.b.banco.close(); cel.b.banco.close() }

    private class Passou(val noPc: Tudo?, val aqui: Tudo?)
    /** Uma rodada, como em `Sincronia`. O PC recebe e devolve texto, como pela rede. */
    private suspend fun juntar(varias: Boolean = true): Passou {
        fun pelaRede(t: Tudo) = Tudo.de(org.json.JSONObject(t.json(sincronia = true).toString()))
        val la = pelaRede(pc.b.tudo())
        val r = Fusao(fabrica, if (varias) 5 else 1).juntar(la, cel.b.tudo(), base)
        val novos = r.paraPc?.let { pc.b.substituir(pelaRede(it)) }.orEmpty()
        val v = r.paraCa(novos, pc.b.contas.first().associate { it.id to it.perfil })
        val gravados = v.tudo?.let { cel.b.substituir(it) }.orEmpty()
        base = v.base(gravados, cel.b.contas.first().associate { it.id to it.perfil })
        return Passou(r.paraPc, v.tudo)
    }
    private suspend fun iguais() {
        assertEquals(pc.retrato(), cel.retrato())
        val outra = juntar()
        assertNull("nada a mandar de novo", outra.noPc)
        assertNull("nada a gravar de novo", outra.aqui)
    }
    private val config = Config("nano", "Nano", mapOf("res" to "2K"), 1)

    @Test fun `primeira vez junta sem duplicar os exemplos`() = runBlocking {
        val quantos = pc.titulos().size
        pc.b.salvarPrompt(pc.conta(), Prompt(null, "do pc", "a"))
        cel.b.salvarPrompt(cel.conta(), Prompt(null, "do celular", "b"))
        juntar(); iguais()
        assertEquals(quantos + 2, cel.titulos().size)
        assertTrue("do pc" in cel.titulos() && "do celular" in pc.titulos())
    }

    @Test fun `exemplos em outro idioma continuam os mesmos`() = runBlocking {
        cel.b.definir("idioma", "en"); cel.b.traduzirExemplos()
        val ingles = cel.titulos()
        val quantos = pc.titulos().size
        juntar()
        // O idioma vale para os dois, e quem traduz é a tela de cada um.
        assertEquals(quantos, cel.titulos().size)
        assertEquals(ingles, cel.titulos())
        iguais()
    }

    @Test fun `cada lado muda uma parte`() = runBlocking {
        pc.b.salvarPerfil(pc.conta(), Perfil(null, "Capa", config))
        val id = pc.b.salvarPrompt(pc.conta(), Prompt(null, "casa", "texto", pc.perfil("Capa").id))
        juntar()
        pc.b.salvarPrompt(pc.conta(), pc.prompt("casa").copy(id = id, texto = "texto novo"))
        cel.b.salvarPrompt(cel.conta(), cel.prompt("casa").copy(favorito = true, categoria = "Obra"))
        juntar(); iguais()
        val p = cel.prompt("casa")
        assertEquals(listOf("texto novo", true, "Obra", cel.perfil("Capa").id), listOf(p.texto, p.favorito, p.categoria, p.perfilId))
    }

    @Test fun `texto mudado dos dois lados fica nos dois`() = runBlocking {
        pc.b.salvarPrompt(pc.conta(), Prompt(null, "casa", "a"))
        pc.b.salvarPerfil(pc.conta(), Perfil(null, "Capa", config))
        juntar()
        pc.b.salvarPrompt(pc.conta(), pc.prompt("casa").copy(texto = "do pc"))
        cel.b.salvarPrompt(cel.conta(), cel.prompt("casa").copy(texto = "do celular"))
        pc.b.atualizarPerfil(pc.conta(), pc.perfil("Capa").id!!, config.copy(quantidade = 2))
        cel.b.atualizarPerfil(cel.conta(), cel.perfil("Capa").id!!, config.copy(quantidade = 3))
        juntar(); iguais()
        assertEquals("do pc" to "do celular", pc.prompt("casa").texto to pc.prompt("casa (celular)").texto)
        assertEquals(2 to 3, cel.perfil("Capa").config.quantidade to cel.perfil("Capa (celular)").config.quantidade)
    }

    @Test fun `apagado some dos dois, mas o que mudou volta`() = runBlocking {
        for (n in listOf("um", "dois", "tres")) pc.b.salvarPrompt(pc.conta(), Prompt(null, n, n))
        juntar()
        cel.b.excluir(cel.conta(), Tipo.PROMPTS, cel.prompt("um").id!!)
        pc.b.excluir(pc.conta(), Tipo.PROMPTS, pc.prompt("dois").id!!)
        cel.b.salvarPrompt(cel.conta(), cel.prompt("dois").copy(texto = "mudado"))
        cel.b.excluir(cel.conta(), Tipo.PROMPTS, cel.prompt("tres").id!!)
        pc.b.salvarPrompt(pc.conta(), pc.prompt("tres").copy(texto = "mudado"))
        juntar(); iguais()
        assertTrue("um" !in pc.titulos() && "um" !in cel.titulos())
        assertEquals("mudado" to "mudado", pc.prompt("dois").texto to cel.prompt("tres").texto)
    }

    @Test fun `contas se ligam pelo nome, e a que falta e criada`() = runBlocking {
        pc.b.adicionarConta()
        pc.b.identificar(pc.conta(0), "@ana", null); pc.b.identificar(pc.conta(1), "@bia", null)
        cel.b.identificar(cel.conta(0), "@bia", null)
        cel.b.salvarPrompt(cel.conta(0), Prompt(null, "da bia", "x"))
        cel.b.creditar(cel.conta(0), 50, null)
        juntar()
        assertTrue("da bia" in pc.titulos(1) && "da bia" !in pc.titulos(0))
        assertEquals(2, cel.b.contas.first().size)
        // O nome e o saldo vêm do site em cada aparelho: não são copiados.
        assertNull(cel.b.contas.first()[1].nome)
        assertNull(pc.b.contas.first()[1].creditos)
        // Removida aqui: some só daqui, e não volta sozinha.
        cel.b.removerConta(cel.conta(1))
        juntar(); juntar()
        assertEquals(1 to 2, cel.b.contas.first().size to pc.b.contas.first().size)
    }

    @Test fun `sem paginas separadas o celular fica com uma conta so`() = runBlocking {
        repeat(2) { pc.b.adicionarConta() }
        juntar(varias = false)
        assertEquals(1, cel.b.contas.first().size)
    }

    @Test fun `etiquetas de uma foto somam e saem uma a uma`() = runBlocking {
        val foto = Foto("https://cdn140.picsart.com/1.png?a=1", null, "f")
        repeat(3) { pc.b.salvarEtiqueta(Etiqueta(0, "nova $it", it)) }
        val (a, b, d) = pc.b.etiquetas.first().take(3).map { it.id }
        pc.b.marcar(pc.conta(), foto, a, true); pc.b.marcar(pc.conta(), foto, b, true)
        juntar()
        val daqui = cel.b.etiquetas.first().map { it.id }
        pc.b.marcar(pc.conta(), foto, a, false)
        cel.b.marcar(cel.conta(), foto.copy(url = foto.url.replace("a=1", "a=2")), daqui[2], true)
        juntar(); iguais()
        assertEquals(setOf(b, d), pc.b.verFotos(pc.conta()).first().single().etiquetas.toSet())
    }

    @Test fun `ordem, preferencia e historico`() = runBlocking {
        juntar()
        val perfis = cel.b.perfis(cel.conta()).map { it.id!! }
        cel.b.ordenar(cel.conta(), Tipo.PERFIS, perfis.reversed())
        cel.b.definirInicio(cel.conta(), perfis[1])
        pc.b.definir("tema", "escuro")
        pc.b.registrar(pc.conta(), "antes", config); cel.b.registrar(cel.conta(), "depois", config)
        juntar(); iguais()
        assertEquals(listOf("depois", "antes"), pc.b.historico(pc.conta(), "").map { it.texto })
        assertEquals("escuro", cel.b.preferencia("tema"))
        cel.b.limparHistorico(cel.conta())
        juntar(); iguais()
        assertEquals(0, pc.b.historico(pc.conta(), "").size)
    }

    /** Mexe à vontade dos dois lados: no fim, os dois iguais, e nada do que ninguém apagou se perde. */
    @Test fun `ao acaso`() = runBlocking {
        for (semente in 1..12) {
            val r = Random(semente)
            abrirDeNovo()
            val vivos = mutableSetOf<String>()
            var n = 0
            repeat(6) {
                val apagados = mutableSetOf<String>()
                val mudados = mutableSetOf<String>()
                for (a in listOf(pc, cel)) repeat(r.nextInt(7)) {
                    val conta = a.conta()
                    val prompts = a.b.prompts(conta)
                    when (r.nextInt(12)) {
                        0, 1 -> { val t = "p$semente-${n++}"; a.b.salvarPrompt(conta, Prompt(null, t, "texto [x]", a.b.perfis(conta).randomOrNull(r)?.id)); vivos += t }
                        2 -> prompts.randomOrNull(r)?.let { a.b.salvarPrompt(conta, it.copy(texto = "mudado ${n++}")); mudados += it.titulo }
                        3 -> prompts.randomOrNull(r)?.let { a.b.excluir(conta, Tipo.PROMPTS, it.id!!); apagados += it.titulo }
                        4 -> a.b.ordenar(conta, Tipo.PROMPTS, prompts.map { it.id!! }.shuffled(r))
                        5 -> a.b.salvarPerfil(conta, Perfil(null, "perfil ${n++}", config.copy(quantidade = 1 + r.nextInt(8))))
                        6 -> a.b.perfis(conta).randomOrNull(r)?.let { a.b.excluir(conta, Tipo.PERFIS, it.id!!) }
                        7 -> prompts.randomOrNull(r)?.let { a.b.usarPrompt(conta, it.id!!, mapOf("x" to "v${r.nextInt(4)}")) }
                        8 -> a.b.registrar(conta, "h${n++}", config)
                        9 -> a.b.salvarEtiqueta(Etiqueta(0, "e${n++}", r.nextInt(8))).let { a.b.marcar(conta, Foto("https://cdn140.picsart.com/${r.nextInt(4)}.png", null, "f"), it, true) }
                        10 -> a.b.blocos.first().randomOrNull(r)?.let { if (r.nextBoolean()) a.b.excluirBloco(it.id) else a.b.salvarBloco(BlocoLinha(it.id, it.grupo, it.nome, "bloco ${n++}")) }
                        else -> { a.b.definir("idioma", Textos.LINGUAS.random(r)); a.b.traduzirExemplos() }
                    }
                }
                juntar()
                for (a in listOf(pc, cel)) { a.b.traduzirExemplos() }
                vivos.removeAll(apagados - mudados)
                val ficaram = pc.titulos().toSet()
                assertEquals("semente $semente", emptySet<String>(), vivos.filter { v -> v !in ficaram && v !in apagados }.toSet())
                vivos.retainAll(ficaram)
                assertEquals("semente $semente", pc.retrato(), cel.retrato())
            }
            iguais()
        }
    }
    private fun abrirDeNovo() { fechar(); base = null; abrir() }
}

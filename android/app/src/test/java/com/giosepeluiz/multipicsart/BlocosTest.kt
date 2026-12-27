package com.giosepeluiz.multipicsart

import android.app.Application
import android.database.sqlite.SQLiteDatabase
import android.graphics.BitmapFactory
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.giosepeluiz.multipicsart.dados.Banco
import com.giosepeluiz.multipicsart.dados.Biblioteca
import com.giosepeluiz.multipicsart.dados.BlocoLinha
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.dados.limpo
import com.giosepeluiz.multipicsart.texto.BlocoCompleto
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.texto.conflitos
import com.giosepeluiz.multipicsart.texto.escolhidos
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.GraphicsMode

/** Blocos de fábrica: as fotos de exemplo e a chegada dos textos detalhados a quem já usava o app. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class BlocosTest {
    private val c = ApplicationProvider.getApplicationContext<Application>()
    private lateinit var fabrica: Fabrica

    @Before fun abrir() {
        Textos.carregar(c)
        fabrica = Fabrica(c.assets.open("fabrica.json").bufferedReader().use { it.readText() })
    }

    @Test fun `cada bloco tem a sua foto`() {
        for (f in fabrica.porIdioma.values) for (b in f.blocos) assertEquals(b.copy(texto = b.limpo().texto), b)
        val fotos = c.assets.list("blocos").orEmpty().toList()
        assertEquals(fabrica.porIdioma.values.first().blocos.map { fabrica.extras.getValue(it.texto).mini }.flatMap { listOfNotNull("$it.webp", "$it-anim.webp".takeIf { _ -> it.startsWith("mov-") }) }.sorted(), fotos.sorted())
        for (f in fotos) assertEquals(f, if ("-anim" in f) 480 to 360 else 800 to 600, c.assets.open("blocos/$f").use(BitmapFactory::decodeStream).let { it.width to it.height })
    }

    @Test fun `contador e alerta como no PC`() {
        val de = { mini: String -> fabrica.extras.entries.first { it.value.mini == mini }.let { (texto, x) -> BlocoCompleto(x.mini.hashCode().toLong(), fabrica.porIdioma.values.first().blocos.first { it.texto == texto }.grupo, texto, x.tipo, x.video) } }
        val (manha, tarde, foto) = listOf("manha", "fim-de-tarde", "fotorrealista").map(de)
        val texto = "um gato, ${foto.video}, ${tarde.texto}, ${manha.texto}"
        val lista = escolhidos(texto, fabrica.extras.values.map { de(it.mini) })
        assertEquals(listOf(foto, tarde, manha), lista)
        assertEquals(mapOf("luz" to listOf(tarde, manha)), conflitos(lista))
        assertTrue(conflitos(listOf("manha", "contraluz", "macro", "de-cima", "mov-orbita", "mov-lenta").map(de)).isEmpty())
        assertEquals(35, fabrica.extras.values.count { it.video != null && "photograph" !in it.video!! })
    }

    @Test fun `quem ja usava recebe os textos detalhados e os blocos novos`() = runBlocking {
        fun biblioteca() = Biblioteca(Banco.abrir(c, "antes.db"), fabrica)
        biblioteca().run { preparar(); banco.close() }
        // Como era: um exemplo com o nome mudado, um com o texto mudado, um da pessoa, e os outros apagados.
        SQLiteDatabase.openDatabase(c.getDatabasePath("antes.db").path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
            db.execSQL("DELETE FROM blocos")
            for ((nome, texto) in listOf("Minha manhã" to "luz suave da manhã", "Janela" to "luz natural, bem clara", "Mármore" to "mármore polido"))
                db.execSQL("INSERT INTO blocos (grupo, nome, texto) VALUES ('luz', ?, ?)", arrayOf(nome, texto))
            db.version = 1
        }
        repeat(2) {
            val b = biblioteca()
            b.preparar()
            val blocos = b.blocos.first()
            assertEquals(3 + 74, blocos.size)
            assertEquals(listOf("Minha manhã", "Janela", "Mármore"), blocos.take(3).map(BlocoLinha::nome))
            assertTrue(blocos[0].texto, blocos[0].texto.startsWith("soft early morning light, "))
            assertEquals(listOf("luz natural, bem clara", "mármore polido"), blocos.subList(1, 3).map(BlocoLinha::texto))
            b.banco.close()
        }
    }
}

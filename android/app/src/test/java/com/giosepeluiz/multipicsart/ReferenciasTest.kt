package com.giosepeluiz.multipicsart

import android.app.Application
import android.graphics.Bitmap
import androidx.test.core.app.ApplicationProvider
import com.giosepeluiz.multipicsart.camera.Espaco
import com.giosepeluiz.multipicsart.camera.Referencias
import com.giosepeluiz.multipicsart.camera.Tomada
import com.giosepeluiz.multipicsart.camera.medidaAte
import com.giosepeluiz.multipicsart.dados.Falha
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.util.Base64

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = Application::class, shadows = [LeitorDeImagem::class])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ReferenciasTest {
    private val r = Referencias(ApplicationProvider.getApplicationContext())
    private val espaco = Espaco("ref:videoUrls:0", true, "VIDEO", 30)

    @Test fun `só a conta certa lê, em partes que somam o arquivo`() = runBlocking {
        val bytes = ByteArray(7_000_001) { (it * 31).toByte() }
        val f = r.novo("mp4").apply { writeBytes(bytes) }
        val p = r.entregar(1, Tomada(f, "a.mp4", "video/mp4"), espaco)
        val id = p.getInt("id")
        assertEquals("ref:videoUrls:0", p.getString("espaco"))
        assertThrows(Falha::class.java) { runBlocking { r.parte(2, id, 0) } }
        assertThrows(Falha::class.java) { runBlocking { r.parte(1, id, bytes.size.toLong()) } }
        assertThrows(Falha::class.java) { runBlocking { r.parte(1, id, -1) } }
        var junto = ByteArray(0)
        while (junto.size < bytes.size) junto += Base64.getDecoder().decode(r.parte(1, id, junto.size.toLong()))
        assertArrayEquals(bytes, junto)
        r.fim(2, id)
        assertTrue(f.exists())
        r.fim(1, id)
        assertFalse(f.exists())
        assertThrows(Falha::class.java) { runBlocking { r.parte(1, id, 0) } }
        Unit
    }

    @Test fun `a foto vira JPEG e a original some`() = runBlocking {
        val f = r.novo("tmp").apply { outputStream().use { Bitmap.createBitmap(5000, 2500, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 90, it) } }
        val t = r.arrumar(f)
        assertTrue(!f.exists() && t.tipo == "image/jpeg" && t.nome.endsWith(".jpg"))
    }

    @Test fun `a medida cabe no limite sem esticar nem aumentar`() {
        assertEquals(4096 to 2048, medidaAte(5000, 2500, 4096))
        assertEquals(3072 to 4096, medidaAte(6000, 8000, 4096))
        assertEquals(4096 to 1, medidaAte(90_000, 2, 4096))
        assertEquals(640 to 480, medidaAte(640, 480, 4096))
    }
}

package com.giosepeluiz.multipicsart

import android.content.ComponentCallbacks2
import android.graphics.Color
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.giosepeluiz.multipicsart.dados.Banco
import com.giosepeluiz.multipicsart.dados.Biblioteca
import com.giosepeluiz.multipicsart.dados.Fabrica
import com.giosepeluiz.multipicsart.imagem.Imagens
import com.giosepeluiz.multipicsart.imagem.Nativo
import com.giosepeluiz.multipicsart.tela.MultiPicsArt
import com.giosepeluiz.multipicsart.texto.Textos
import com.giosepeluiz.multipicsart.web.Paginas
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val central: Central by viewModels {
        viewModelFactory {
            initializer {
                val c = applicationContext
                val fabrica = Fabrica(c.assets.open("fabrica.json").bufferedReader().use { it.readText() })
                Central(c, Biblioteca(Banco.abrir(c), fabrica), fabrica, Imagens(c, Nativo))
            }
        }
    }
    private var paginas: Paginas? = null

    override fun onCreate(estado: Bundle?) {
        super.onCreate(estado)
        Textos.carregar(this)
        Textos.mudar("sistema")
        val p = if (WebView.getCurrentWebViewPackage() == null) null else Paginas(this, central)
        paginas = p
        if (p != null) central.ligar(p)
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { central.sincronizar() } }
        setContent {
            val escolhas by central.preferencias.collectAsState()
            val escuro = when (escolhas["tema"]) { "claro" -> false; "escuro" -> true; else -> isSystemInDarkTheme() }
            LaunchedEffect(escuro) {
                val barras = if (escuro) SystemBarStyle.dark(Color.TRANSPARENT) else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                enableEdgeToEdge(barras, barras)
            }
            // Sem mais nada para voltar, o app vai para o fundo com as páginas vivas.
            MultiPicsArt(central, p?.area) { moveTaskToBack(true) }
        }
    }

    override fun onTrimMemory(nivel: Int) {
        super.onTrimMemory(nivel)
        @Suppress("DEPRECATION")
        if (nivel == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL || nivel >= ComponentCallbacks2.TRIM_MEMORY_MODERATE) central.fecharOutras()
    }

    override fun onDestroy() {
        paginas?.let { central.desligar(it); it.destruir() }
        super.onDestroy()
    }
}

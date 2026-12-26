package com.giosepeluiz.multipicsart

import android.app.Application
import android.net.http.HttpResponseCache
import java.io.File
import java.io.IOException

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        // Prévias das listas: ficam até 30 MB na pasta temporária, para não baixar de novo.
        try { HttpResponseCache.install(File(cacheDir, "previas"), 30L * 1024 * 1024) } catch (_: IOException) { }
    }
}

package com.giosepeluiz.multipicsart

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.util.ReflectionHelpers
import java.io.File
import java.io.IOException

/** O ImageDecoder do Android não existe no Windows, onde os testes rodam: lê pelo leitor antigo, no tamanho original. */
@Implements(ImageDecoder::class)
class LeitorDeImagem {
    companion object {
        @Suppress("unused") @Implementation @JvmStatic
        fun decodeBitmap(origem: ImageDecoder.Source, @Suppress("UNUSED_PARAMETER") f: ImageDecoder.OnHeaderDecodedListener?): Bitmap =
            ReflectionHelpers.getField<File>(origem, "mFile").readBytes().let { BitmapFactory.decodeByteArray(it, 0, it.size) } ?: throw IOException()
    }
}

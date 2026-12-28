package com.giosepeluiz.multipicsart.camera

import android.annotation.SuppressLint
import android.content.Context
import android.view.MotionEvent
import android.view.ViewGroup
import android.view.Window
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.lifecycle.awaitInstance
import androidx.camera.video.FallbackStrategy
import androidx.camera.video.FileOutputOptions
import androidx.camera.video.Quality
import androidx.camera.video.QualitySelector
import androidx.camera.video.Recording
import androidx.camera.video.VideoRecordEvent
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.camera.view.video.AudioConfig
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LiveData
import com.giosepeluiz.multipicsart.dados.Falha
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.suspendCancellableCoroutine
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

enum class Flash { DESLIGADO, AUTOMATICO, LIGADO }

/** A câmera como os controles da tela a veem. Nos testes de tela, uma de mentira. */
interface Lente {
    /** Já mostra imagem e aceita comandos. */
    val pronta: Boolean
    /** Não abriu, ou outro app a tomou. */
    val falhou: Boolean
    val temOutra: Boolean
    /** Os modos de flash que esta câmera tem. Vazio quando não tem nenhum. */
    val flashes: List<Flash>
    val temLanterna: Boolean
    val zooms: ClosedFloatingPointRange<Float>
    val zoom: Float
    /** Passos de luz, com zero no meio. Vazio quando a câmera não regula. */
    val luzes: IntRange
    val luz: Int
    /** Onde a pessoa tocou para focar, em pixels da imagem. */
    val foco: Offset?
    val gravando: Boolean
    val pausada: Boolean
    /** Milissegundos já gravados. */
    val tempo: Long

    @Composable fun Vista(modifier: Modifier)
    suspend fun abrir()
    fun modo(video: Boolean)
    fun trocar()
    fun ampliar(vezes: Float)
    fun clarear(passo: Int)
    fun clarao(f: Flash)
    fun lanterna(acesa: Boolean)
    suspend fun fotografar(destino: File)
    /** Para sozinha em `segundos`. `aoTerminar` diz se o arquivo ficou bom. */
    fun gravar(destino: File, som: Boolean, segundos: Int, aoTerminar: (Boolean) -> Unit)
    fun pausar(sim: Boolean)
    fun parar()
    fun soltar()
}

/** A câmera de verdade. O zoom com dois dedos e o foco no toque são da própria CameraX. */
class LenteDoAparelho(private val c: Context, private val vida: LifecycleOwner, janela: Window?) : Lente {
    override var pronta by mutableStateOf(false); private set
    override var falhou by mutableStateOf(false); private set
    override var temOutra by mutableStateOf(false); private set
    override var flashes by mutableStateOf(emptyList<Flash>()); private set
    override var temLanterna by mutableStateOf(false); private set
    override var zooms: ClosedFloatingPointRange<Float> by mutableStateOf(1f..1f); private set
    override var zoom by mutableStateOf(1f); private set
    override var luzes by mutableStateOf(IntRange.EMPTY); private set
    override var luz by mutableStateOf(0); private set
    override var foco by mutableStateOf<Offset?>(null); private set
    override var gravando by mutableStateOf(false); private set
    override var pausada by mutableStateOf(false); private set
    override var tempo by mutableStateOf(0L); private set

    private val fila = ContextCompat.getMainExecutor(c)
    private val telaAcende = janela != null
    private var frontal = false
    private var flash = Flash.DESLIGADO
    private var gravacao: Recording? = null
    private var vista0: CameraInfo? = null
    private var estado: LiveData<CameraState>? = null
    private var toque = Offset.Zero

    private val controle = LifecycleCameraController(c).apply {
        imageCaptureMode = ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY
        // Referência não precisa de mais que isto, e um arquivo menor sobe mais rápido.
        videoCaptureQualitySelector = QualitySelector.fromOrderedList(listOf(Quality.HD, Quality.SD), FallbackStrategy.higherQualityOrLowerThan(Quality.SD))
        setEnabledUseCases(CameraController.IMAGE_CAPTURE)
    }
    @SuppressLint("ClickableViewAccessibility") // Só anota o lugar: quem trata o toque é a própria vista.
    private val vista = PreviewView(c).apply {
        implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        // O que aparece é o que sai: a foto é cortada no formato desta vista.
        scaleType = PreviewView.ScaleType.FILL_CENTER
        if (janela != null) setScreenFlashWindow(janela)
        controller = controle
        setOnTouchListener { _, e -> if (e.actionMasked == MotionEvent.ACTION_UP) toque = Offset(e.x, e.y); false }
    }

    @Composable override fun Vista(modifier: Modifier) = AndroidView({ (vista.parent as? ViewGroup)?.removeView(vista); vista }, modifier)

    override suspend fun abrir() {
        falhou = false
        try {
            val p = ProcessCameraProvider.awaitInstance(c)
            val (tras, frente) = p.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) to p.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA)
            if (!tras && !frente) { falhou = true; return }
            temOutra = tras && frente
            if (vista0 == null) { frontal = !tras; escolher() }
            controle.zoomState.observe(vida) { z -> if (z != null) { mudou(); zooms = z.minZoomRatio..z.maxZoomRatio; zoom = z.zoomRatio } }
            controle.tapToFocusState.observe(vida) { foco = if (it == CameraController.TAP_TO_FOCUS_STARTED || it == CameraController.TAP_TO_FOCUS_FOCUSED) toque else null }
            controle.bindToLifecycle(vida)
        } catch (e: CancellationException) { throw e } catch (_: Exception) { falhou = true }
    }

    private fun escolher() { controle.cameraSelector = if (frontal) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA }

    /** Outra câmera, ou a mesma aberta de novo: lê o que ela tem. */
    private fun mudou() {
        val i = controle.cameraInfo ?: return
        if (i === vista0) return
        vista0 = i
        temLanterna = i.hasFlashUnit()
        // Sem luz própria, a câmera da frente usa a tela, que não sabe medir se está escuro.
        flashes = if (temLanterna) Flash.entries else if (frontal && telaAcende) listOf(Flash.DESLIGADO, Flash.LIGADO) else emptyList()
        i.exposureState.let { luzes = if (it.isExposureCompensationSupported) it.exposureCompensationRange.lower..it.exposureCompensationRange.upper else IntRange.EMPTY; luz = it.exposureCompensationIndex }
        clarao(flash)
        estado?.removeObservers(vida)
        estado = i.cameraState.also { l -> l.observe(vida) { s -> falhou = s.error != null && s.type != CameraState.Type.OPEN; if (s.type == CameraState.Type.OPEN) pronta = true } }
    }

    override fun modo(video: Boolean) {
        val casos = if (video) CameraController.VIDEO_CAPTURE else CameraController.IMAGE_CAPTURE
        lanterna(false)
        try { controle.setEnabledUseCases(casos) } catch (_: IllegalStateException) { falhou = true }
    }

    override fun trocar() {
        if (!temOutra || gravando) return
        // O clarão da tela só existe na câmera da frente: sai antes da troca e volta em `mudou`.
        controle.imageCaptureFlashMode = ImageCapture.FLASH_MODE_OFF
        frontal = !frontal
        foco = null
        try { escolher() } catch (_: RuntimeException) { falhou = true }
    }

    override fun ampliar(vezes: Float) { controle.setZoomRatio(vezes.coerceIn(zooms)) }
    override fun clarear(passo: Int) { if (!luzes.isEmpty()) { luz = passo.coerceIn(luzes); controle.cameraControl?.setExposureCompensationIndex(luz) } }

    override fun clarao(f: Flash) {
        flash = f
        val daTela = !temLanterna && frontal && telaAcende
        controle.imageCaptureFlashMode = when {
            f == Flash.DESLIGADO || f !in flashes -> ImageCapture.FLASH_MODE_OFF
            daTela -> ImageCapture.FLASH_MODE_SCREEN
            f == Flash.AUTOMATICO -> ImageCapture.FLASH_MODE_AUTO
            else -> ImageCapture.FLASH_MODE_ON
        }
    }
    override fun lanterna(acesa: Boolean) { if (temLanterna) controle.enableTorch(acesa) }

    override suspend fun fotografar(destino: File) = suspendCancellableCoroutine { k ->
        // Sem espelhar a câmera da frente: um texto na roupa continua legível.
        val saida = ImageCapture.OutputFileOptions.Builder(destino).setMetadata(ImageCapture.Metadata().apply { isReversedHorizontal = false }).build()
        controle.takePicture(saida, fila, object : ImageCapture.OnImageSavedCallback {
            override fun onImageSaved(r: ImageCapture.OutputFileResults) { if (k.isActive) k.resume(Unit) else destino.delete() }
            override fun onError(e: ImageCaptureException) { destino.delete(); if (k.isActive) k.resumeWithException(Falha("camera_foto")) }
        })
    }

    @SuppressLint("MissingPermission") // Com som, a tela só chama depois de a pessoa permitir o microfone.
    override fun gravar(destino: File, som: Boolean, segundos: Int, aoTerminar: (Boolean) -> Unit) {
        if (gravando) return
        gravando = true; pausada = false; tempo = 0
        val saida = FileOutputOptions.Builder(destino).apply { setDurationLimitMillis(segundos * 1000L); setFileSizeLimit(MAX_VIDEO) }.build()
        gravacao = controle.startRecording(saida, if (som) AudioConfig.create(true) else AudioConfig.AUDIO_DISABLED, fila) { e ->
            when (e) {
                is VideoRecordEvent.Pause -> pausada = true
                is VideoRecordEvent.Resume -> pausada = false
                is VideoRecordEvent.Finalize -> {
                    gravando = false; pausada = false; gravacao = null
                    // Parar no limite, ou porque o app saiu da frente, deixa um vídeo inteiro.
                    val certo = destino.length() > 0 && e.error in listOf(VideoRecordEvent.Finalize.ERROR_NONE, VideoRecordEvent.Finalize.ERROR_DURATION_LIMIT_REACHED, VideoRecordEvent.Finalize.ERROR_FILE_SIZE_LIMIT_REACHED, VideoRecordEvent.Finalize.ERROR_SOURCE_INACTIVE)
                    if (!certo) destino.delete()
                    aoTerminar(certo)
                }
                else -> {}
            }
            tempo = e.recordingStats.recordedDurationNanos / 1_000_000
        }
    }
    override fun pausar(sim: Boolean) { gravacao?.let { if (sim) it.pause() else it.resume() } }
    override fun parar() { gravacao?.stop() }

    override fun soltar() {
        gravacao?.stop()
        controle.zoomState.removeObservers(vida)
        controle.tapToFocusState.removeObservers(vida)
        estado?.removeObservers(vida)
        controle.unbind()
    }
}

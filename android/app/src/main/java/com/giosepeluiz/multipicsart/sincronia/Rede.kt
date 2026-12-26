package com.giosepeluiz.multipicsart.sincronia

import android.annotation.SuppressLint
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import com.giosepeluiz.multipicsart.dados.MAX_ARQUIVO
import com.giosepeluiz.multipicsart.dados.falha
import org.json.JSONException
import org.json.JSONObject
import java.io.Closeable
import java.io.DataInputStream
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.net.SocketTimeoutException
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.util.Base64
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager

// A outra ponta é `src-tauri/src/sincronia.rs`, que explica o protocolo.
private const val PORTA = 47653
private const val LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
private val PERGUNTA = "MPS?".toByteArray()
private val RESPOSTA = "MPS!".toByteArray()

internal fun resumo(b: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(b)
internal fun assinar(chave: ByteArray, vararg partes: ByteArray): ByteArray = Mac.getInstance("HmacSHA256").run { init(SecretKeySpec(chave, "HmacSHA256")); partes.forEach(::update); doFinal() }
internal fun ByteArray.base64(): String = Base64.getEncoder().encodeToString(this)
internal fun String.deBase64(): ByteArray = try { Base64.getDecoder().decode(this) } catch (_: IllegalArgumentException) { ByteArray(0) }
private fun sorteio(n: Int) = ByteArray(n).also(SecureRandom()::nextBytes)

/** O que o PC mostra para ler ou digitar: 20 letras com o endereço dele, o segredo e a porta. */
class Codigo(val ip: InetAddress, val segredo: ByteArray, val porta: Int) {
    companion object {
        fun ler(texto: String): Codigo? {
            val letras = texto.uppercase().removePrefix("MULTIPICSART:").filter { it.isLetterOrDigit() }
            if (letras.length != 20 || letras.any { it !in LETRAS }) return null
            // 100 bits: 32 do endereço, 64 do segredo e 4 da porta.
            val n = letras.fold(java.math.BigInteger.ZERO) { v, l -> v.shiftLeft(5).or(LETRAS.indexOf(l).toBigInteger()) }
            fun parte(desde: Int, bytes: Int) = ByteArray(bytes) { i -> n.shiftRight(desde + (bytes - 1 - i) * 8).toInt().toByte() }
            return Codigo(InetAddress.getByAddress(parte(68, 4)), parte(4, 8), PORTA + (n.toInt() and 15))
        }
    }
}

/** O PC já pareado. `impressao` é a do certificado dele: outro computador no mesmo endereço não passa. */
data class Pc(val nome: String, val impressao: ByteArray, val chave: ByteArray, val ip: String, val porta: Int) {
    fun json(): String = JSONObject().put("nome", nome).put("impressao", impressao.base64()).put("chave", chave.base64()).put("ip", ip).put("porta", porta).toString()
    companion object {
        fun ler(s: String?): Pc? = try { s?.let(::JSONObject)?.let { Pc(it.getString("nome"), it.getString("impressao").deBase64(), it.getString("chave").deBase64(), it.getString("ip"), it.getInt("porta")) } } catch (_: JSONException) { null }
    }
}

/** Rede local em uso. Com o Wi-Fi sem internet, o Android manda tudo pelos dados móveis, e o PC só existe no Wi-Fi. */
class RedeLocal(contexto: Context, private val aoChegar: () -> Unit) {
    private val gerente = contexto.getSystemService(ConnectivityManager::class.java)
    @Volatile var rede: Network? = null
        private set
    private val ouvinte = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { rede = network; aoChegar() }
        override fun onLost(network: Network) { if (rede == network) rede = null }
    }
    fun ouvir() = gerente.registerNetworkCallback(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).addTransportType(NetworkCapabilities.TRANSPORT_ETHERNET).build(), ouvinte)
    fun parar() = gerente.unregisterNetworkCallback(ouvinte)
}

/** Confia só no certificado esperado. Ao parear ainda não há um: quem garante é a prova com o código, logo depois. */
@SuppressLint("CustomX509TrustManager")
private class SoEste(private val esperada: ByteArray?) : X509TrustManager {
    lateinit var vista: ByteArray
    override fun checkServerTrusted(cadeia: Array<X509Certificate>, tipo: String) {
        vista = resumo(cadeia[0].encoded)
        if (esperada != null && !MessageDigest.isEqual(vista, esperada)) throw CertificateException("outro computador")
    }
    override fun checkClientTrusted(cadeia: Array<X509Certificate>, tipo: String): Unit = throw CertificateException()
    override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}

/** Uma conversa cifrada com o PC. Bloqueia: chamar fora da tela. */
class Conversa private constructor(private val s: SSLSocket, val impressao: ByteArray) : Closeable {
    private val entrada = DataInputStream(s.inputStream.buffered())

    fun pedir(j: JSONObject): JSONObject {
        val b = j.toString().toByteArray()
        if (b.size > MAX_ARQUIVO) falha("grande")
        s.outputStream.run { write(byteArrayOf((b.size shr 24).toByte(), (b.size shr 16).toByte(), (b.size shr 8).toByte(), b.size.toByte()) + b); flush() }
        val n = entrada.readInt()
        if (n !in 0..MAX_ARQUIVO + 1024) throw IOException("resposta grande demais")
        return try { JSONObject(ByteArray(n).also(entrada::readFully).decodeToString()) } catch (e: JSONException) { throw IOException(e) }
    }
    override fun close() = try { s.close() } catch (_: IOException) { }

    companion object {
        fun abrir(ip: InetAddress, porta: Int, esperada: ByteArray?, rede: Network?): Conversa {
            val tcp = rede?.socketFactory?.createSocket() ?: Socket()
            try {
                tcp.connect(InetSocketAddress(ip, porta), 2500)
                tcp.tcpNoDelay = true
                tcp.soTimeout = 15_000
                val quem = SoEste(esperada)
                val tls = SSLContext.getInstance("TLSv1.3").apply { init(null, arrayOf(quem), null) }
                val s = tls.socketFactory.createSocket(tcp, ip.hostAddress, porta, true) as SSLSocket
                s.enabledProtocols = arrayOf("TLSv1.3")
                s.startHandshake()
                return Conversa(s, quem.vista)
            } catch (e: IOException) { tcp.close(); throw e }
        }

        /** Primeiro o endereço conhecido; se ele ou a porta mudou, pergunta na rede quem é o PC. */
        fun achar(ip: InetAddress, porta: Int, esperada: ByteArray?, chave: ByteArray, rede: Network?): Pair<Conversa, InetSocketAddress> =
            try { abrir(ip, porta, esperada, rede) to InetSocketAddress(ip, porta) } catch (e: IOException) {
                val onde = procurar(ip, chave, rede) ?: throw e
                abrir(onde.address, onde.port, esperada, rede) to onde
            }

        private fun procurar(ultimo: InetAddress, chave: ByteArray, rede: Network?): InetSocketAddress? = DatagramSocket().use { u ->
            rede?.bindSocket(u)
            u.broadcast = true
            u.soTimeout = 700
            val nonce = sorteio(16)
            val pergunta = PERGUNTA + nonce + assinar(chave, nonce)
            val todos = NetworkInterface.getNetworkInterfaces().asSequence().filter { it.isUp && !it.isLoopback }.flatMap { it.interfaceAddresses }.mapNotNull { it.broadcast } + InetAddress.getByName("255.255.255.255") + ultimo
            val alvos = todos.toSet()
            repeat(2) {
                for (a in alvos) try { u.send(DatagramPacket(pergunta, pergunta.size, a, PORTA)) } catch (_: IOException) { }
                val b = DatagramPacket(ByteArray(64), 64)
                try {
                    while (true) {
                        u.receive(b)
                        val r = b.data.copyOf(b.length)
                        val certa = r.size == 38 && r.copyOf(4).contentEquals(RESPOSTA) && MessageDigest.isEqual(r.copyOfRange(6, 38), assinar(chave, RESPOSTA, nonce, r.copyOfRange(4, 6)))
                        if (certa && b.address is Inet4Address) return@use InetSocketAddress(b.address, ((r[4].toInt() and 255) shl 8) or (r[5].toInt() and 255))
                    }
                } catch (_: SocketTimeoutException) { }
            }
            null
        }

        /** Os dois provam que conhecem o código e que veem o mesmo certificado. O código em si nunca é enviado. */
        fun parear(codigo: Codigo, nome: String, rede: Network?): Pc {
            val (c, onde) = achar(codigo.ip, codigo.porta, null, codigo.segredo, rede)
            c.use {
                val meu = sorteio(16)
                val r = c.pedir(JSONObject().put("tipo", "parear").put("nonce", meu.base64()).put("nome", nome))
                if (r.has("erro")) falha("codigo")
                val dele = r.getString("nonce").deBase64()
                if (!MessageDigest.isEqual(r.getString("prova").deBase64(), assinar(codigo.segredo, "pc".toByteArray(), c.impressao, meu, dele))) falha("codigo")
                val fim = c.pedir(JSONObject().put("tipo", "provar").put("prova", assinar(codigo.segredo, "celular".toByteArray(), c.impressao, meu, dele).base64()))
                if (fim.has("erro")) falha("codigo")
                return Pc(r.getString("nome").take(60), c.impressao, fim.getString("chave").deBase64(), onde.address.hostAddress.orEmpty(), onde.port)
            }
        }
    }
}

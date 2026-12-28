package com.giosepeluiz.multipicsart.web

import com.giosepeluiz.multipicsart.Central
import com.giosepeluiz.multipicsart.camera.Espaco
import com.giosepeluiz.multipicsart.camera.Espacos
import com.giosepeluiz.multipicsart.dados.Config
import com.giosepeluiz.multipicsart.dados.Falha
import com.giosepeluiz.multipicsart.dados.Foto
import com.giosepeluiz.multipicsart.dados.Ultima
import com.giosepeluiz.multipicsart.dados.falha
import com.giosepeluiz.multipicsart.dados.limparNome
import com.giosepeluiz.multipicsart.dados.limparTexto
import com.giosepeluiz.multipicsart.tela.Aba
import kotlinx.coroutines.CancellationException
import org.json.JSONException
import org.json.JSONObject

/** Tudo o que a página do site pode pedir ao app. É esta lista e mais nada, e sempre dentro da própria conta. */
class Ponte(private val central: Central) {
    private val b get() = central.biblioteca
    private val imagens get() = central.imagens

    /** Recebe `{n, comando, dados}` e devolve `{n, certo}` ou `{n, erro}`. `null` para o que não tem essa forma. */
    suspend fun receber(conta: Long, mensagem: String): String? {
        val j = try { JSONObject(mensagem) } catch (_: JSONException) { return null }
        val r = JSONObject().put("n", j.optInt("n"))
        try {
            val certo = atender(conta, j.optString("comando"), j.optJSONObject("dados") ?: JSONObject())
            r.put("certo", if (certo == null || certo is Unit) JSONObject.NULL else certo)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Falha) {
            r.put("erro", e.codigo)
        } catch (_: JSONException) {
            r.put("erro", "acao")
        } catch (_: Exception) {
            r.put("erro", "interno")
        }
        return r.toString()
    }

    private suspend fun atender(conta: Long, comando: String, d: JSONObject): Any? = when (comando) {
        // Quem está na conta
        "identidade" -> if (b.identificar(conta, d.getString("nome"), d.texto("foto"))) central.avisar(conta, "outraPessoa", JSONObject().put("nome", d.getString("nome"))) else Unit
        "creditos" -> b.creditar(conta, d.getLong("saldo"), d.texto("renova"))
        // Configuração e histórico
        "geracao_ler" -> central.dadosDoSite(conta)
        "geracao_ultima" -> b.gravarUltima(conta, Ultima(d.numero("perfilId"), config(d), d.getString("texto")))
        "geracao_modo" -> b.ultimoModo(conta, d.getString("modo"))
        "geracao_feita" -> b.registrar(conta, d.getString("texto"), config(d))
        "geracao_andamento" -> central.andamento(conta, d.getBoolean("andando"), d.getBoolean("acabou"))
        "perfil_atualizar" -> b.atualizarPerfil(conta, d.getLong("id"), config(d))
        "lateral" -> central.abrirPainel(conta, if (d.optString("aba") == "novo-perfil") null else Aba.entries.firstOrNull { it.chave == d.optString("aba") } ?: falha("acao"))
        "foto_salvar" -> {
            val texto = limparTexto(d.optString("texto"))
            val config = Config.de(d.optJSONObject("config"))?.takeIf { it.valida() }
            if (texto.isBlank() && config == null) falha("sem_texto")
            central.salvarDaFoto(conta, texto, config)
        }
        "foto_marcar" -> {
            val f = d.getJSONObject("foto")
            val foto = Foto(f.getString("url"), f.texto("previa"), limparNome(f.optString("nome"), 200).orEmpty())
            val etiqueta = d.numero("etiqueta")
            if (etiqueta == null) central.novaEtiqueta(conta, foto) else b.marcar(conta, foto, etiqueta, d.getBoolean("marcada"))
        }
        // Imagens
        "entrega_inicio" -> imagens.iniciar(conta, d.getString("url"), d.optString("nome"), d.numero("bytes"))
        "entrega_parte" -> imagens.parte(conta, d.getInt("id"), d.getString("dados"))
        "entrega_fim" -> imagens.terminar(conta, d.getInt("id")).medidas
        "entrega_cancelar" -> imagens.cancelar(conta, d.getInt("id"))
        "arquivo_inicio" -> imagens.iniciarArquivo(conta, d.optString("nome"), d.getLong("bytes"))
        "arquivo_fim" -> imagens.salvarArquivo(conta, d.getInt("id"), d.optString("tipo"))
        "copiar" -> imagens.original(conta, d.getString("url")).let { o -> d.reducao().let { if (it == 0) o else imagens.reduzida(o, it) } }.let { imagens.copiar(it, d.texto("previa")); it.medidas }
        "baixar" -> central.baixar(conta, imagens.original(conta, d.getString("url")), d.texto("formato"), d.reducao())
        "video_baixar" -> central.baixarVideo(d.getString("url"), limparNome(d.getString("nome"), 200) ?: "PicsArt.mp4")
        "compartilhar" -> central.compartilhar(imagens.original(conta, d.getString("url")))
        "visor_abrir" -> d.getJSONArray("urls").let { u -> central.verImagens(List(u.length().coerceAtMost(2)) { imagens.original(conta, u.getString(it)) }) }
        // Câmera e galeria: a página diz onde cabe e lê só o arquivo que a pessoa acabou de escolher para ela
        "referencia_espacos" -> central.espacosDaPagina(conta, espacos(d))
        "referencia_parte" -> central.referencias.parte(conta, d.getInt("id"), d.getLong("inicio"))
        "referencia_fim" -> central.referencias.fim(conta, d.getInt("id"))
        else -> falha("acao")
    }

    private fun espacos(d: JSONObject): Espacos {
        val l = d.getJSONArray("espacos")
        return Espacos(List(l.length().coerceAtMost(20)) { l.getJSONObject(it) }.map { e ->
            Espaco(e.getString("id").take(100), e.getString("tipo") == "video", limparNome(e.optString("nome"), 30).orEmpty(), e.numero("segundos")?.toInt()?.takeIf { it in 1..600 })
        }, d.getBoolean("campo"))
    }
    private fun config(d: JSONObject) = Config.de(d.optJSONObject("config")) ?: falha("config")
    private fun JSONObject.texto(k: String) = if (isNull(k)) null else getString(k)
    private fun JSONObject.numero(k: String) = if (isNull(k)) null else getLong(k)
    /** Quanto reduzir, em %. Zero deixa como veio. Quem recusa um número fora da faixa é o código em Rust. */
    private fun JSONObject.reducao() = if (isNull("reducao")) 0 else getInt("reducao")
}

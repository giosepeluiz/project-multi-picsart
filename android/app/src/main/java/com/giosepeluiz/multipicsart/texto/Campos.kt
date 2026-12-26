package com.giosepeluiz.multipicsart.texto

// Campos dos prompts, com as mesmas regras de `ui/campos.js`: acha no texto o que muda a cada uso e devolve o texto pronto.
// `[nome]` pede um valor. `NOME: [valor]` e `[NOME: valor]` são variáveis: o nome fica no prompt e só o valor muda.

const val VALOR_MAXIMO = 500
private const val MARCA = "(?:(?:[-*•]|\\d+[.)])\\s+)?"
private val PARES = listOf("true" to "false", "yes" to "no", "on" to "off", "sim" to "não", "sí" to "no", "verdadeiro" to "falso")
private val NUMERO = Regex("^(auto|none|null|default|[-+]?\\d+([.,]\\d+)?\\s*(%|\\p{L}{1,3})?|\\d+\\s*[:x×/]\\s*\\d+)$", RegexOption.IGNORE_CASE)
private val COLCHETES = Regex("\\[([^\\[\\]]{1,570})]")
private val TITULO_DE_GRUPO = Regex("^\\s*#{1,6}\\s+(\\S.*)$")
private val ROTULO = Regex("([^,;|(){}\\[\\]:=]*)[:=][\"'`*]*\\s*$")
private val POR_DENTRO = Regex("^([^:=]+?)(\\s*[:=]\\s*)(.*)$")
private val SOZINHO = Regex("^\\s*$MARCA$")
private val LINHA_DE_VARIAVEL = Regex("^(\\s*$MARCA)([^\\[\\]:=]{1,60}?)(\\s*[:=]\\s*)([^\\[\\]]{1,$VALOR_MAXIMO}?)(\\s*)$")

enum class Forma { VALOR, LINHA, NOME }

data class Parte(
    val forma: Forma, val nome: String, val valor: String, val manter: String, val antigo: String?, val campo: String,
    val ini: Int, val fim: Int, val nomeIni: Int, val nomeFim: Int,
)

class Campo(val nome: String, val rotulo: String, val grupo: String, var valor: String = "", var antigo: String? = null, val partes: MutableList<Parte> = mutableListOf()) {
    val opcoes get() = opcoesDe(valor)
    val inicial get() = if ('|' in valor) opcoes.firstOrNull() ?: valor else valor
}

class Leitura(val partes: List<Parte>, val campos: List<Campo>)

/** Uma troca no texto: do início ao fim, pelo novo. */
data class Troca(val ini: Int, val fim: Int, val novo: String)

/** Escolhas de um valor: `a|b|c`, ou o par de um sim ou não, com as mesmas maiúsculas. */
fun opcoesDe(valor: String): List<String> {
    if ('|' in valor) return valor.split('|').map { it.trim() }.filter { it.isNotEmpty() }.distinct().takeIf { it.size > 1 }.orEmpty()
    val par = PARES.firstOrNull { valor.lowercase() == it.first || valor.lowercase() == it.second } ?: return emptyList()
    val inicial = valor[0].isUpperCase()
    return par.toList().map { if (inicial && valor.length > 1 && valor == valor.uppercase()) it.uppercase() else if (inicial) it.replaceFirstChar(Char::uppercase) else it }
}

private fun ehValor(s: String) = NUMERO.matches(s) || opcoesDe(s).isNotEmpty()

/** Nome com cara de variável: DOOR_NUMBER, wideAngle, HDR. */
private fun ehVariavel(s: String) = s.any(Char::isLetter) &&
    ((s.all { it.isLetterOrDigit() || it in "_.-" } && ('_' in s || s.zipWithNext().any { (a, b) -> a.isLowerCase() && b.isUpperCase() })) || (s.length > 1 && s == s.uppercase()))

private fun serveDeNome(s: String) = s.isNotEmpty() && s.length <= 60 && s.any(Char::isLetter)

/** Nome digitado pela pessoa, sem o que quebraria o campo. */
fun limparNomeDeCampo(s: String) = s.replace(Regex("[\\[\\]:=\\s]+"), " ").trim().take(60).trim()
fun limparValor(s: String) = s.replace(Regex("[\\[\\]]"), "").replace(Regex("\\s+"), " ").trim().take(VALOR_MAXIMO)

private fun analisar(linha: String, m: MatchResult): Parte? {
    val cru = m.groupValues[1]
    val dentro = cru.trim().ifEmpty { return null }
    val antes = linha.substring(0, m.range.first)
    val depois = linha.substring(m.range.last + 1)
    val iniDentro = m.range.first + 1 + cru.indexOf(dentro)
    val rotulo = ROTULO.find(antes.takeLast(90))?.groupValues?.get(1).orEmpty()
        .replace(Regex("^(?:[\\s>#*•\"'`-]+|\\d+[.)]\\s+)+"), "").replace(Regex("[\\s\"'`*]+$"), "")
    fun parte(forma: Forma, nome: String, valor: String, manter: String, nomeIni: Int, antigo: String? = null) =
        Parte(forma, nome, valor, manter, antigo, nome, m.range.first, m.range.last + 1, nomeIni, nomeIni + nome.length)
    if (serveDeNome(rotulo) && dentro[0] !in "\"'{" && dentro.length <= VALOR_MAXIMO && (ehVariavel(rotulo) || ehValor(dentro) || dentro == rotulo)) {
        val vazio = dentro.equals(rotulo, ignoreCase = true)
        return parte(Forma.VALOR, rotulo, if (vazio) "" else dentro, "", antes.lastIndexOf(rotulo), if (ehValor(dentro)) null else dentro)
    }
    POR_DENTRO.find(dentro)?.destructured?.let { (nome, sinal, valor) ->
        if (serveDeNome(nome) && !valor.startsWith("//") && valor.length <= VALOR_MAXIMO) {
            val sozinho = SOZINHO.matches(antes) && Regex("^\\s*[.,;]?\\s*$").matches(depois)
            val manter = if (ehVariavel(nome) || sozinho) nome + (if (sinal.trim() == sinal && valor.isEmpty()) "$sinal " else sinal) else ""
            return parte(Forma.LINHA, nome, valor, manter, iniDentro)
        }
    }
    return if (dentro.length <= 60) parte(Forma.NOME, dentro, "", "", iniDentro) else null
}

/**
 * Lê os campos na ordem em que aparecem. O mesmo nome em dois lugares é um campo só, a menos que os valores sejam diferentes.
 * Um título `# assim` dá nome ao grupo dos campos que vêm depois.
 */
fun lerCampos(texto: String): Leitura {
    val campos = LinkedHashMap<String, Campo>()
    val partes = mutableListOf<Parte>()
    var grupo = ""
    var inicio = 0
    for (linha in texto.split('\n')) {
        if ('[' !in linha) TITULO_DE_GRUPO.find(linha)?.let { grupo = it.groupValues[1].replace(Regex("[\\s#:]+$"), "").take(80) }
        for (m in COLCHETES.findAll(linha)) {
            val a = analisar(linha, m) ?: continue
            var chave = a.nome
            var n = 2
            while (campos[chave]?.valor.let { !it.isNullOrEmpty() && a.valor.isNotEmpty() && it != a.valor }) chave = "${a.nome.take(57)} ${n++}"
            val parte = a.copy(campo = chave, ini = inicio + a.ini, fim = inicio + a.fim, nomeIni = inicio + a.nomeIni, nomeFim = inicio + a.nomeFim)
            partes += parte
            campos.getOrPut(chave) { Campo(chave, a.nome, grupo) }.apply {
                if (valor.isEmpty()) valor = a.valor
                if (antigo == null) antigo = a.antigo
                this.partes += parte
            }
        }
        inicio += linha.length + 1
    }
    return Leitura(partes, campos.values.toList())
}

/** Valores já usados. Prompts de antes da 0.7.0 guardavam pelo que estava entre colchetes. */
fun lembrados(valores: Map<String, List<String>>, c: Campo) = valores[c.nome] ?: c.antigo?.let { valores[it] } ?: emptyList()

/** O que aparece ao usar: o último valor, ou o que está no texto. */
fun sugerido(valores: Map<String, List<String>>, c: Campo) =
    lembrados(valores, c).firstOrNull()?.takeIf { it.isNotEmpty() && (c.opcoes.isEmpty() || it in c.opcoes) } ?: c.inicial

fun trocar(texto: String, trocas: List<Troca>) = trocas.sortedByDescending { it.ini }.fold(texto) { s, t -> s.replaceRange(t.ini, t.fim, t.novo) }

/** Texto pronto. Campo em branco usa o valor do texto; sem valor nenhum, fica como está. */
fun preencher(texto: String, respostas: Map<String, String>): String {
    val l = lerCampos(texto)
    val porNome = l.campos.associateBy { it.nome }
    return trocar(texto, l.partes.mapNotNull { p ->
        val v = respostas[p.campo].orEmpty().ifEmpty { porNome.getValue(p.campo).inicial }
        if (v.isEmpty()) null else Troca(p.ini, p.fim, p.manter + v)
    })
}

/** Trocas no texto para um campo mudar de nome ou de valor inicial. */
fun mudarCampo(texto: String, c: Campo, nome: String = c.rotulo, valor: String = c.valor) = c.partes.map { p ->
    when {
        p.forma == Forma.NOME -> Troca(p.nomeIni, p.nomeFim, nome)
        p.forma == Forma.LINHA -> Troca(p.ini, p.fim, "[$nome${if (p.manter.isNotEmpty()) p.manter.substring(p.nome.length) else ": "}$valor]")
        // Sem cara de variável, `Luz: [suave]` seria lido como um campo chamado "suave": o nome passa para dentro.
        valor.isNotEmpty() && !ehVariavel(nome) && !ehValor(valor) -> Troca(p.nomeIni, p.fim, "[$nome: $valor]")
        else -> Troca(p.nomeIni, p.fim, "$nome${texto.substring(p.nomeFim, p.ini)}[${valor.ifEmpty { nome }}]")
    }
}

/** Trocas para um campo voltar a ser texto comum. */
fun desfazerCampo(c: Campo, valor: String) = c.partes.map { p ->
    Troca(p.ini, p.fim, if (p.forma == Forma.LINHA) p.manter + p.valor.ifEmpty { valor } else valor.ifEmpty { p.valor.ifEmpty { p.nome } })
}

/**
 * Trecho escolhido vira campo. Em `NOME: valor`, só o valor entra nos colchetes; com várias linhas, cada variável vira o seu campo.
 * `null` quando não há variável: o trecho inteiro é um campo.
 */
fun variaveisEm(trecho: String): String? {
    var achou = false
    val novas = trecho.split('\n').map { l ->
        val g = LINHA_DE_VARIAVEL.find(l)?.groupValues
        if (g == null || !serveDeNome(g[2]) || !(ehVariavel(g[2]) || ehValor(g[4]))) l
        else { achou = true; "${g[1]}${g[2]}${g[3]}[${g[4]}]${g[5]}" }
    }
    return if (achou) novas.joinToString("\n") else null
}

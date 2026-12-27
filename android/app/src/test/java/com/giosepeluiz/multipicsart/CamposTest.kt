package com.giosepeluiz.multipicsart

import com.giosepeluiz.multipicsart.texto.desfazerCampo
import com.giosepeluiz.multipicsart.texto.lerCampos
import com.giosepeluiz.multipicsart.texto.mudarCampo
import com.giosepeluiz.multipicsart.texto.opcoesDe
import com.giosepeluiz.multipicsart.texto.preencher
import com.giosepeluiz.multipicsart.texto.sugerido
import com.giosepeluiz.multipicsart.texto.temBloco
import com.giosepeluiz.multipicsart.texto.trocar
import com.giosepeluiz.multipicsart.texto.variaveisEm
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Os mesmos casos de `testes/simulado/campos.mjs`: um prompt tem de dar o mesmo resultado no PC e no celular. */
class CamposTest {
    private fun nomes(t: String) = lerCampos(t).campos.map { it.nome }
    private fun resumo(t: String) = lerCampos(t).campos.map { it.nome to it.valor }
    private fun campo(t: String, nome: String) = lerCampos(t).campos.first { it.nome == nome }

    private val fora = "# House numbers\nDOOR_NUMBER: [false]\nCAR_GATE_NUMBER: [false]\nPEDESTRIAN_GATE_NUMER: [false]\n\n# Camera\nWIDE_ANGLE_CAMERA: [true]"
    private val dentro = "[DOOR_NUMBER: false]\n[CAR_GATE_NUMBER: false]\n[PEDESTRIAN_GATE_NUMER: false]"

    @Test fun `valores iguais em variaveis diferentes`() {
        assertEquals(listOf("DOOR_NUMBER" to "false", "CAR_GATE_NUMBER" to "false", "PEDESTRIAN_GATE_NUMER" to "false", "WIDE_ANGLE_CAMERA" to "true"), resumo(fora))
        assertEquals(listOf("House numbers", "House numbers", "House numbers", "Camera"), lerCampos(fora).campos.map { it.grupo })
        assertEquals(fora.replace("CAR_GATE_NUMBER: [false]", "CAR_GATE_NUMBER: true").replace(Regex("\\[(\\w+)]"), "$1"), preencher(fora, mapOf("CAR_GATE_NUMBER" to "true")))
    }

    @Test fun `linha inteira entre colchetes`() {
        assertEquals(listOf("DOOR_NUMBER" to "false", "CAR_GATE_NUMBER" to "false", "PEDESTRIAN_GATE_NUMER" to "false"), resumo(dentro))
        assertEquals("DOOR_NUMBER: true\nCAR_GATE_NUMBER: false\nPEDESTRIAN_GATE_NUMER: false", preencher(dentro, mapOf("DOOR_NUMBER" to "true")))
    }

    @Test fun `nome repetido dentro`() {
        val t = "DOOR_NUMBER: [DOOR_NUMBER]\nCAR_GATE_NUMBER: [CAR_GATE_NUMBER]"
        assertEquals(listOf("DOOR_NUMBER" to "", "CAR_GATE_NUMBER" to ""), resumo(t))
        assertEquals("DOOR_NUMBER: true\nCAR_GATE_NUMBER: [CAR_GATE_NUMBER]", preencher(t, mapOf("DOOR_NUMBER" to "true")))
    }

    @Test fun `campos em frases`() {
        val t = "Bancada em [material], luz [hora do dia]. [outro] [ fim"
        assertEquals(listOf("material", "hora do dia", "outro"), nomes(t))
        assertEquals("Bancada em [hora do dia], luz tarde ção. [outro] [ fim", preencher(t, mapOf("material" to "[hora do dia]", "hora do dia" to "tarde ção")))
        assertEquals("[hora][tarde ção]", preencher("[ material ][[hora]]", mapOf("material" to "[hora]", "hora" to "tarde ção")))
        assertEquals("é]ç[", preencher("é]ç[", emptyMap()))
        assertEquals(listOf("hora do dia", "cor"), nomes("Luz: [hora do dia]\nCor: [cor]"))
        assertEquals(listOf("\"vermelho\",\"azul\""), nomes("\"cores\": [\"vermelho\",\"azul\"]"))
        assertEquals(listOf("https://exemplo.com/a", "16:9"), nomes("veja [https://exemplo.com/a] e [16:9]"))
        assertEquals(0, nomes("[" + "a".repeat(61) + "]").size)
    }

    @Test fun `valor sugerido no meio da frase`() {
        val t = "Bancada em [material: mármore], luz da manhã"
        assertEquals(listOf("material" to "mármore"), resumo(t))
        assertEquals("Bancada em mármore, luz da manhã", preencher(t, emptyMap()))
        assertEquals("Bancada em granito, luz da manhã", preencher(t, mapOf("material" to "granito")))
        assertEquals("- Luz: manhã", preencher("- [Luz: tarde]", mapOf("Luz" to "manhã")))
    }

    @Test fun `rotulos com marcador, aspas, negrito e varios na linha`() {
        assertEquals(
            listOf("HDR" to "true", "SKY" to "blue", "door_number" to "false", "SIZE" to "10", "A_1" to "x", "B_1" to "y", "Estilo" to "auto", "3D_LOOK" to "on"),
            resumo("- HDR: [true]\n1. **SKY**: [blue]\n\"door_number\": [false]\nSIZE = [10]\nA_1: [x], B_1: [y]\nEstilo: [auto]\n3D_LOOK: [on]"),
        )
        assertEquals("\"door_number\": true", preencher("\"door_number\": [false]", mapOf("door_number" to "true")))
        assertEquals(listOf("RATIO" to "16:9"), resumo("RATIO: [16:9]"))
    }

    @Test fun `mesmo nome`() {
        assertEquals(listOf("SIZE" to "1"), resumo("SIZE: [1]\nSIZE: [1]\nuse [SIZE]"))
        assertEquals("SIZE: 3\nuse 3", preencher("SIZE: [1]\nuse [SIZE]", mapOf("SIZE" to "3")))
        assertEquals(listOf("SIZE" to "1", "SIZE 2" to "2"), resumo("# Carro\nSIZE: [1]\n# Casa\nSIZE: [2]"))
        assertEquals("SIZE: 1\nSIZE: 9", preencher("SIZE: [1]\nSIZE: [2]", mapOf("SIZE 2" to "9")))
    }

    @Test fun opcoes() {
        assertEquals(listOf("true", "false"), opcoesDe("false"))
        assertEquals(listOf("TRUE", "FALSE"), opcoesDe("TRUE"))
        assertEquals(listOf("Sim", "Não"), opcoesDe("Não"))
        assertEquals(listOf("auto", "true", "false"), opcoesDe("auto | true|false|"))
        assertEquals(emptyList<String>(), opcoesDe("azul"))
        val c = campo("Luz: [suave|dura]", "Luz")
        assertEquals("suave" to listOf("suave", "dura"), c.inicial to c.opcoes)
        assertEquals("Luz: suave", preencher("Luz: [suave|dura]", emptyMap()))
    }

    @Test fun `o que aparece ao usar`() {
        val c = campo("A_B: [false]", "A_B")
        assertEquals("false", sugerido(emptyMap(), c))
        assertEquals("true", sugerido(mapOf("A_B" to listOf("true")), c))
        assertEquals("valor que saiu das opções", "false", sugerido(mapOf("A_B" to listOf("talvez")), c))
        assertEquals("valor da versão antiga, sem dono", "false", sugerido(mapOf("false" to listOf("true")), c))
        assertEquals("nome antigo entre colchetes", "azul", sugerido(mapOf("porta" to listOf("azul")), campo("A_B: [porta]", "A_B")))
    }

    @Test fun `mudar nome e valor no texto`() {
        fun nome(t: String, c: String, novo: String) = trocar(t, mudarCampo(t, campo(t, c), nome = novo))
        fun valor(t: String, c: String, novo: String) = trocar(t, mudarCampo(t, campo(t, c), valor = novo))
        assertEquals("- A_B: [true], ok", valor("- A_B: [false], ok", "A_B", "true"))
        assertEquals("A_B: [auto|true]", valor("A_B: [A_B]", "A_B", "auto|true"))
        assertEquals("A_B: [A_B]", valor("A_B: [x]", "A_B", ""))
        assertEquals("C_D: [x]\n[C_D]", nome("A_B: [x]\n[A_B]", "A_B", "C_D"))
        assertEquals("[C:y]", "[A_B:x]".let { t -> trocar(t, mudarCampo(t, campo(t, "A_B"), "C", "y")) })
        assertEquals("[Estilo: suave]", valor("Estilo: [auto]", "Estilo", "suave"))
        assertEquals(listOf("Estilo" to "suave"), resumo("[Estilo: suave]"))
        assertEquals("Foto de [coisa]", nome("Foto de [objeto]", "objeto", "coisa"))
    }

    @Test fun `voltar a ser texto`() {
        fun volta(t: String, nome: String, v: String = "") = trocar(t, desfazerCampo(campo(t, nome), v))
        assertEquals("A_B: false", volta("A_B: [false]", "A_B"))
        assertEquals("A_B: false", volta("[A_B: false]", "A_B"))
        assertEquals("Foto de xícara", volta("Foto de [objeto]", "objeto", "xícara"))
        assertEquals("Foto de objeto", volta("Foto de [objeto]", "objeto"))
    }

    @Test fun `trecho vira campo`() {
        assertEquals(
            "# Casa\nDOOR_NUMBER: [false]\n\n- HDR: [true] \nTexto comum: explica tudo\nJA: [x]",
            variaveisEm("# Casa\nDOOR_NUMBER: false\n\n- HDR: true \nTexto comum: explica tudo\nJA: [x]"),
        )
        assertNull(variaveisEm("xícara azul"))
        assertNull(variaveisEm("Foto: uma casa"))
    }

    @Test(timeout = 3000) fun `texto longo nao trava`() {
        lerCampos("palavra ".repeat(2400) + "[a]".repeat(200))
    }

    @Test fun `bloco inteiro no texto`() {
        assertTrue(temBloco("casa, luz suave, mármore", "luz suave"))
        assertFalse(temBloco("casa, luz suave da manhã", "luz suave"))
        assertTrue(temBloco("casa, sombra leve, luz suave.", "luz suave, sombra leve"))
        assertFalse(temBloco("casa, f/2.8, 16:9", "f/2") || temBloco("16:9", "16") || temBloco("casa", ""))
    }
}

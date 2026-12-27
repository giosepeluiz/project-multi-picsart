package com.giosepeluiz.multipicsart.dados

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.ForeignKey.Companion.CASCADE
import androidx.room.ForeignKey.Companion.SET_NULL
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Update
import androidx.room.Upsert
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

// Mesmas tabelas e regras do PC (`src-tauri/migracoes`). Toda consulta leva o número da conta, para uma nunca alcançar os dados de outra.

@Entity(tableName = "contas")
data class Conta(
    @PrimaryKey val id: Long, val perfil: String, val apelido: String? = null, val nome: String? = null, val foto: String? = null,
    val creditos: Long? = null, val creditosEm: Long? = null, val renova: String? = null,
)

@Entity(tableName = "preferencias")
data class Preferencia(@PrimaryKey val chave: String, val valor: String)

@Entity(tableName = "perfis", foreignKeys = [ForeignKey(Conta::class, ["id"], ["contaId"], CASCADE)], indices = [Index("contaId")])
data class PerfilLinha(
    @PrimaryKey(autoGenerate = true) val id: Long, val contaId: Long, val nome: String, val modo: String, val modelo: String, val modeloNome: String,
    val opcoes: String, val quantidade: Int, val ordem: Int,
)

@Entity(
    tableName = "prompts", indices = [Index("contaId"), Index("perfilId")],
    foreignKeys = [ForeignKey(Conta::class, ["id"], ["contaId"], CASCADE), ForeignKey(PerfilLinha::class, ["id"], ["perfilId"], SET_NULL)],
)
data class PromptLinha(
    @PrimaryKey(autoGenerate = true) val id: Long, val contaId: Long, val titulo: String, val texto: String, val perfilId: Long?, val categoria: String?,
    val favorito: Boolean, val ordem: Int, val usadoEm: Long? = null,
)

@Entity(tableName = "valores", primaryKeys = ["promptId", "campo", "valor"], foreignKeys = [ForeignKey(PromptLinha::class, ["id"], ["promptId"], CASCADE)])
data class ValorLinha(val promptId: Long, val campo: String, val valor: String, val usadoEm: Long)

@Entity(
    tableName = "ultima", indices = [Index("perfilId")],
    foreignKeys = [ForeignKey(Conta::class, ["id"], ["contaId"], CASCADE), ForeignKey(PerfilLinha::class, ["id"], ["perfilId"], SET_NULL)],
)
data class UltimaLinha(
    @PrimaryKey val contaId: Long, val perfilId: Long?, val modo: String, val modelo: String, val modeloNome: String, val opcoes: String,
    val quantidade: Int, val texto: String, val gravadoEm: Long,
)

@Entity(
    tableName = "inicio", indices = [Index("perfilId")],
    foreignKeys = [ForeignKey(Conta::class, ["id"], ["contaId"], CASCADE), ForeignKey(PerfilLinha::class, ["id"], ["perfilId"], CASCADE)],
)
data class InicioLinha(@PrimaryKey val contaId: Long, val perfilId: Long)

@Entity(tableName = "historico", foreignKeys = [ForeignKey(Conta::class, ["id"], ["contaId"], CASCADE)], indices = [Index("contaId", "id")])
data class FeitoLinha(
    @PrimaryKey(autoGenerate = true) val id: Long, val contaId: Long, val texto: String, val modo: String, val modelo: String, val modeloNome: String,
    val opcoes: String, val quantidade: Int, val criadoEm: Long,
)

@Entity(tableName = "blocos", indices = [Index("grupo", "nome", "texto", unique = true)])
data class BlocoLinha(@PrimaryKey(autoGenerate = true) val id: Long, val grupo: String, val nome: String, val texto: String)

@Entity(tableName = "etiquetas")
data class Etiqueta(@PrimaryKey(autoGenerate = true) val id: Long, val nome: String, val cor: Int)

@Entity(tableName = "fotos", foreignKeys = [ForeignKey(Conta::class, ["id"], ["contaId"], CASCADE)], indices = [Index("contaId", "chave", unique = true)])
data class FotoLinha(
    @PrimaryKey(autoGenerate = true) val id: Long, val contaId: Long, val chave: String, val url: String, val previa: String?, val nome: String, val criadoEm: Long,
)

@Entity(
    tableName = "marcas", primaryKeys = ["fotoId", "etiquetaId"], indices = [Index("etiquetaId")],
    foreignKeys = [ForeignKey(FotoLinha::class, ["id"], ["fotoId"], CASCADE), ForeignKey(Etiqueta::class, ["id"], ["etiquetaId"], CASCADE)],
)
data class MarcaLinha(val fotoId: Long, val etiquetaId: Long)

data class MarcaDaFoto(val chave: String, val etiquetaId: Long)

@Dao
interface Consultas {
    @Query("SELECT * FROM contas ORDER BY id") fun verContas(): Flow<List<Conta>>
    @Query("SELECT * FROM contas ORDER BY id") suspend fun contas(): List<Conta>
    @Insert suspend fun criar(c: Conta)
    @Query("DELETE FROM contas WHERE id=:id") suspend fun removerConta(id: Long)
    @Query("UPDATE contas SET apelido=:apelido WHERE id=:id") suspend fun apelidar(id: Long, apelido: String?)
    // Outra pessoa na conta: o saldo anterior não vale mais.
    @Query("""UPDATE contas SET creditos=CASE WHEN nome IS :nome THEN creditos END, renova=CASE WHEN nome IS :nome THEN renova END, nome=:nome, foto=:foto
        WHERE id=:id AND (nome IS NOT :nome OR foto IS NOT :foto)""") suspend fun identificar(id: Long, nome: String, foto: String?)
    @Query("UPDATE contas SET creditos=:saldo, renova=:renova, creditosEm=:em WHERE id=:id") suspend fun creditar(id: Long, saldo: Long, renova: String?, em: Long)

    @Query("SELECT * FROM preferencias") fun verPreferencias(): Flow<List<Preferencia>>
    @Query("SELECT valor FROM preferencias WHERE chave=:chave") suspend fun preferencia(chave: String): String?
    @Upsert suspend fun definir(p: Preferencia)

    @Query("SELECT * FROM perfis WHERE contaId=:conta ORDER BY ordem, id") fun verPerfis(conta: Long): Flow<List<PerfilLinha>>
    @Query("SELECT * FROM perfis WHERE contaId=:conta ORDER BY ordem, id") suspend fun perfis(conta: Long): List<PerfilLinha>
    @Query("SELECT coalesce(max(ordem),0)+1 FROM perfis WHERE contaId=:conta") suspend fun ordemDePerfil(conta: Long): Int
    @Insert suspend fun criar(p: PerfilLinha): Long
    @Update suspend fun mudar(p: PerfilLinha)
    @Query("DELETE FROM perfis WHERE id=:id AND contaId=:conta") suspend fun excluirPerfil(conta: Long, id: Long)
    @Query("UPDATE perfis SET ordem=:ordem WHERE id=:id AND contaId=:conta") suspend fun ordenarPerfil(conta: Long, id: Long, ordem: Int)

    @Query("SELECT * FROM prompts WHERE contaId=:conta ORDER BY favorito DESC, ordem, id") fun verPrompts(conta: Long): Flow<List<PromptLinha>>
    @Query("SELECT * FROM prompts WHERE contaId=:conta ORDER BY favorito DESC, ordem, id") suspend fun prompts(conta: Long): List<PromptLinha>
    @Query("SELECT coalesce(max(ordem),0)+1 FROM prompts WHERE contaId=:conta") suspend fun ordemDePrompt(conta: Long): Int
    @Insert suspend fun criar(p: PromptLinha): Long
    @Update suspend fun mudar(p: PromptLinha)
    @Query("DELETE FROM prompts WHERE id=:id AND contaId=:conta") suspend fun excluirPrompt(conta: Long, id: Long)
    @Query("UPDATE prompts SET ordem=:ordem WHERE id=:id AND contaId=:conta") suspend fun ordenarPrompt(conta: Long, id: Long, ordem: Int)
    @Query("UPDATE prompts SET usadoEm=:em WHERE id=:id") suspend fun usado(id: Long, em: Long)

    @Query("SELECT v.* FROM valores v JOIN prompts p ON p.id=v.promptId WHERE p.contaId=:conta ORDER BY v.usadoEm DESC, v.rowid DESC") fun verValores(conta: Long): Flow<List<ValorLinha>>
    @Query("SELECT v.* FROM valores v JOIN prompts p ON p.id=v.promptId WHERE p.contaId=:conta ORDER BY v.usadoEm DESC, v.rowid DESC") suspend fun valores(conta: Long): List<ValorLinha>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun guardar(v: ValorLinha)
    @Query("DELETE FROM valores WHERE promptId=:prompt") suspend fun esquecerValores(prompt: Long)
    @Query("""DELETE FROM valores WHERE promptId=:prompt AND campo=:campo AND valor NOT IN
        (SELECT valor FROM valores WHERE promptId=:prompt AND campo=:campo ORDER BY usadoEm DESC, rowid DESC LIMIT 10)""") suspend fun soDezValores(prompt: Long, campo: String)

    @Query("SELECT * FROM ultima WHERE contaId=:conta") fun verUltima(conta: Long): Flow<UltimaLinha?>
    @Query("SELECT * FROM ultima WHERE contaId=:conta") suspend fun ultima(conta: Long): UltimaLinha?
    @Upsert suspend fun gravar(u: UltimaLinha)
    @Query("UPDATE ultima SET modo=:modo WHERE contaId=:conta") suspend fun ultimoModo(conta: Long, modo: String)
    @Query("SELECT perfilId FROM inicio WHERE contaId=:conta") fun verInicio(conta: Long): Flow<Long?>
    @Query("SELECT perfilId FROM inicio WHERE contaId=:conta") suspend fun inicio(conta: Long): Long?
    @Upsert suspend fun gravar(i: InicioLinha)
    @Query("DELETE FROM inicio WHERE contaId=:conta") suspend fun semInicio(conta: Long)

    @Insert suspend fun criar(f: FeitoLinha): Long
    @Query("""SELECT h.* FROM historico h LEFT JOIN historico a ON a.id=:antes WHERE h.contaId=:conta AND instr(lower(h.texto), lower(:busca))>0
        AND (:antes IS NULL OR h.criadoEm<a.criadoEm OR (h.criadoEm=a.criadoEm AND h.id<a.id)) ORDER BY h.criadoEm DESC, h.id DESC LIMIT 100""") suspend fun historico(conta: Long, busca: String, antes: Long?): List<FeitoLinha>
    @Query("SELECT * FROM historico WHERE contaId=:conta ORDER BY id") suspend fun historicoInteiro(conta: Long): List<FeitoLinha>
    @Query("SELECT count(*) || '-' || coalesce(max(id),0) FROM historico WHERE contaId=:conta") fun verUltimoFeito(conta: Long): Flow<String>
    @Query("DELETE FROM historico WHERE id=:id") suspend fun excluirFeito(id: Long)
    @Query("DELETE FROM historico WHERE contaId=:conta") suspend fun limparHistorico(conta: Long)

    @Query("SELECT * FROM blocos ORDER BY id") fun verBlocos(): Flow<List<BlocoLinha>>
    @Query("SELECT * FROM blocos ORDER BY id") suspend fun blocos(): List<BlocoLinha>
    @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun criar(b: BlocoLinha): Long
    @Update(onConflict = OnConflictStrategy.REPLACE) suspend fun mudar(b: BlocoLinha)
    @Query("DELETE FROM blocos WHERE id=:id") suspend fun excluirBloco(id: Long)

    @Query("SELECT * FROM etiquetas ORDER BY id") fun verEtiquetas(): Flow<List<Etiqueta>>
    @Query("SELECT * FROM etiquetas ORDER BY id") suspend fun etiquetas(): List<Etiqueta>
    @Insert suspend fun criar(e: Etiqueta): Long
    @Update suspend fun mudar(e: Etiqueta)
    @Query("DELETE FROM etiquetas WHERE id=:id") suspend fun excluirEtiqueta(id: Long)

    @Query("SELECT chave, etiquetaId FROM fotos JOIN marcas ON fotoId=id WHERE contaId=:conta ORDER BY etiquetaId") fun verMarcas(conta: Long): Flow<List<MarcaDaFoto>>
    @Query("SELECT chave, etiquetaId FROM fotos JOIN marcas ON fotoId=id WHERE contaId=:conta ORDER BY etiquetaId") suspend fun marcas(conta: Long): List<MarcaDaFoto>
    @Query("SELECT * FROM fotos WHERE contaId=:conta ORDER BY id DESC") fun verFotos(conta: Long): Flow<List<FotoLinha>>
    @Query("SELECT * FROM fotos WHERE contaId=:conta ORDER BY id DESC") suspend fun fotos(conta: Long): List<FotoLinha>
    @Query("SELECT * FROM fotos WHERE contaId=:conta AND chave=:chave") suspend fun foto(conta: Long, chave: String): FotoLinha?
    @Query("DELETE FROM fotos WHERE id=:id") suspend fun excluirFoto(id: Long)
    @Insert suspend fun criar(f: FotoLinha): Long
    @Update suspend fun mudar(f: FotoLinha)
    @Insert(onConflict = OnConflictStrategy.IGNORE) suspend fun marcar(m: MarcaLinha)
    @Query("DELETE FROM marcas WHERE fotoId=:foto AND etiquetaId=:etiqueta") suspend fun desmarcar(foto: Long, etiqueta: Long)
    @Query("DELETE FROM fotos WHERE id NOT IN (SELECT fotoId FROM marcas)") suspend fun tirarFotosSemEtiqueta()
}

@Database(
    entities = [
        Conta::class, Preferencia::class, PerfilLinha::class, PromptLinha::class, ValorLinha::class, UltimaLinha::class, InicioLinha::class,
        FeitoLinha::class, BlocoLinha::class, Etiqueta::class, FotoLinha::class, MarcaLinha::class,
    ],
    version = 2,
)
abstract class Banco : RoomDatabase() {
    abstract fun consultas(): Consultas

    companion object {
        fun abrir(contexto: Context, nome: String = "multi-picsart.db") = Room.databaseBuilder(contexto, Banco::class.java, nome).addMigrations(BlocosDetalhados(contexto)).build()
        fun naMemoria(contexto: Context) = Room.inMemoryDatabaseBuilder(contexto, Banco::class.java).build()
    }
}

/** A mesma mudança do PC: `005.sql` marca os blocos de exemplo que ninguém mudou, e `Biblioteca.preparar` põe o texto detalhado e os novos. As tabelas não mudam. */
private class BlocosDetalhados(private val contexto: Context) : Migration(1, 2) {
    override fun migrate(db: SupportSQLiteDatabase) {
        contexto.assets.open("005.sql").bufferedReader().useLines { l -> l.filter { it.startsWith("UPDATE ") }.forEach(db::execSQL) }
        db.execSQL("INSERT OR REPLACE INTO preferencias (chave, valor) VALUES ('$BLOCOS_NOVOS', 'faltam')")
    }
}

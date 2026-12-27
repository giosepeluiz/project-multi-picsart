//! Exemplos que vêm com o app (perfis, prompts, blocos e etiquetas), no idioma em uso.
use crate::{
    banco,
    biblioteca::{Config, Pacote},
    blocos::Bloco,
};
use rusqlite::{params, Connection};
use serde_json::Value;
use std::{collections::HashMap, sync::LazyLock};

const LINGUAS: [&str; 4] = ["pt-BR", "pt-PT", "en", "es"];

/// Os 24 primeiros blocos já vinham antes da versão 5 do banco. Os outros chegaram nela.
const BLOCOS_ANTIGOS: usize = 24;

pub struct Fabrica {
    pub pacote: Pacote,
    pub blocos: Vec<Bloco>,
    etiquetas: Vec<String>,
}

/// Idioma do app. "Automático" segue o do sistema, com a mesma regra das telas.
fn lingua(c: &Connection) -> &'static str {
    let escolha = banco::preferencia(c, "idioma").ok().flatten().filter(|v| v != "sistema");
    let qual = escolha.unwrap_or_else(do_sistema);
    let parecida = if qual.starts_with("pt") { "pt-PT" } else if qual.starts_with("es") { "es" } else { "en" };
    LINGUAS.into_iter().find(|l| *l == qual).unwrap_or(parecida)
}
/// Nos testes, sempre pt-BR: o resultado não pode depender do PC.
fn do_sistema() -> String {
    if cfg!(test) { "pt-BR".into() } else { sys_locale::get_locale().unwrap_or_default() }
}

/// Uma lista com quatro textos vira o do idioma pedido.
fn escolher(v: &mut Value, i: usize) {
    match v {
        Value::Array(a) if a.len() == LINGUAS.len() && a.iter().all(Value::is_string) => {
            let texto = a[i].take();
            *v = texto;
        }
        Value::Array(a) => a.iter_mut().for_each(|x| escolher(x, i)),
        Value::Object(o) => o.values_mut().for_each(|x| escolher(x, i)),
        _ => {}
    }
}
const CERTO: &str = "fabrica.json é conferido em teste";
fn bruta(lingua: &str) -> Value {
    let mut v: Value = serde_json::from_str(include_str!("../fabrica.json")).expect(CERTO);
    escolher(&mut v, LINGUAS.iter().position(|l| *l == lingua).unwrap_or(0));
    v
}
/// O que só os blocos de fábrica têm.
pub struct Extra {
    /// Nome da miniatura, em `ui/blocos/`.
    pub mini: String,
    /// Dois do mesmo tipo pedem coisas diferentes para a mesma parte. Vazio combina com tudo; sem ele, vale o grupo.
    pub tipo: Option<String>,
    /// O texto para o modo Vídeo, quando o de imagem fala de foto.
    pub video: Option<String>,
}
/// Do texto de cada bloco de fábrica, que é o mesmo em todos os idiomas, para o que ele tem a mais.
pub fn extras() -> &'static HashMap<String, Extra> {
    static EXTRAS: LazyLock<HashMap<String, Extra>> = LazyLock::new(|| {
        let texto = |v: &Value| v.as_str().map(str::to_string);
        let um = |b: &Value| {
            let imagem = texto(&b["texto"]).expect(CERTO);
            // Em `video` ficam só as frases que mudam: [de, para].
            let troca = |f: &str, pares: &[Value]| pares.iter().find(|p| p[0] == *f).map_or_else(|| f.to_string(), |p| texto(&p[1]).expect(CERTO));
            let video = b["video"].as_array().map(|pares| imagem.split(", ").map(|f| troca(f, pares)).collect::<Vec<_>>().join(", "));
            (imagem, Extra { mini: texto(&b["mini"]).expect(CERTO), tipo: texto(&b["tipo"]), video })
        };
        bruta(LINGUAS[0])["blocos"].as_array().expect(CERTO).iter().map(um).collect()
    });
    &EXTRAS
}
fn em(lingua: &str) -> Fabrica {
    let mut v = bruta(lingua);
    Fabrica {
        etiquetas: serde_json::from_value(v["etiquetas"].take()).expect(CERTO),
        blocos: serde_json::from_value(v["blocos"].take()).expect(CERTO),
        pacote: serde_json::from_value(v).expect(CERTO),
    }
}
/// Os exemplos no idioma em uso.
pub fn atual(c: &Connection) -> Fabrica {
    em(lingua(c))
}

/// Para quem já usava o app: os exemplos antigos que `005.sql` marcou ganham o texto detalhado, e os novos chegam. Os que a pessoa apagou não voltam.
pub fn detalhar(c: &Connection) -> rusqlite::Result<()> {
    for (texto, x) in extras() {
        c.execute("UPDATE OR REPLACE blocos SET texto = ?1 WHERE texto = 'fabrica:' || ?2", [texto, &x.mini])?;
    }
    crate::blocos::juntar(c, &atual(c).blocos[BLOCOS_ANTIGOS..])
}

/// Passa os exemplos para o idioma em uso. O que a pessoa mudou, ou já preencheu, fica como está.
pub fn traduzir(c: &Connection) -> rusqlite::Result<()> {
    let nova = atual(c);
    let opcoes = |x: &Config| Value::Object(x.opcoes.clone()).to_string();
    let t = c.unchecked_transaction()?;
    for velha in LINGUAS.map(em) {
        for (a, b) in velha.pacote.perfis.iter().zip(&nova.pacote.perfis) {
            let q = "UPDATE perfis SET nome=?2 WHERE nome=?1 AND modelo=?3 AND quantidade=?4 AND json(opcoes)=json(?5)";
            t.execute(q, params![a.nome, b.nome, a.config.modelo, a.config.quantidade, opcoes(&a.config)])?;
        }
        for (a, b) in velha.pacote.prompts.iter().zip(&nova.pacote.prompts) {
            let q = "UPDATE prompts SET titulo=?3, texto=?4 WHERE titulo=?1 AND texto=?2
                     AND NOT EXISTS (SELECT 1 FROM valores WHERE prompt_id = prompts.id)";
            t.execute(q, params![a.titulo, a.texto, b.titulo, b.texto])?;
        }
        for (a, b) in velha.blocos.iter().zip(&nova.blocos) {
            let q = "UPDATE OR IGNORE blocos SET nome=?4, texto=?5 WHERE grupo=?1 AND nome=?2 AND texto=?3";
            t.execute(q, params![a.grupo, a.nome, a.texto, b.nome, b.texto])?;
        }
        for (a, b) in velha.etiquetas.iter().zip(&nova.etiquetas) {
            t.execute("UPDATE OR IGNORE etiquetas SET nome=?2 WHERE nome=?1", params![a, b])?;
        }
    }
    t.commit()
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::{biblioteca as bib, blocos, fotos};

    #[test]
    fn quatro_idiomas_completos() {
        for l in LINGUAS {
            let f = em(l);
            assert_eq!((f.pacote.perfis.len(), f.pacote.prompts.len(), f.blocos.len(), f.etiquetas.len()), (4, 3, 98, 2));
            assert!(f.blocos.into_iter().all(|b| b.clone().limpo() == Ok(b)));
            assert!(bib::conferir(f.pacote).is_some());
        }
    }

    #[test]
    fn traduz_so_o_que_ninguem_mudou() {
        let mut c = banco::abrir(std::path::Path::new(":memory:")).unwrap();
        banco::adicionar(&mut c, "a").unwrap();
        let mut meu = bib::perfis(&c, 1).unwrap().remove(1);
        meu.config.quantidade = 3;
        bib::salvar_perfil(&c, 1, &meu).unwrap();
        let usado = bib::prompts(&c, 1).unwrap()[1].id.unwrap();
        bib::usar_prompt(&mut c, 1, usado, &[("personagem".into(), "gato".into())]).unwrap();
        let nomes = |c: &Connection| {
            let perfis: Vec<_> = bib::perfis(c, 1).unwrap().into_iter().map(|p| p.nome).collect();
            let prompts: Vec<_> = bib::prompts(c, 1).unwrap().into_iter().map(|p| p.titulo).collect();
            (perfis, prompts, blocos::listar(c).unwrap()[0].nome.clone(), fotos::etiquetas(c).unwrap().len())
        };
        let antes = nomes(&c);
        banco::definir(&c, "idioma", "en").unwrap();
        traduzir(&c).unwrap();
        let (perfis, prompts, bloco, _) = nomes(&c);
        assert_eq!(perfis, ["Default", "Máxima 8K", "Fast", "No background"]);
        assert_eq!(prompts, ["Realistic countertop", "Personagem corpo inteiro", "Sticker sheet"]);
        assert_eq!(bloco, "Photorealistic");
        banco::definir(&c, "idioma", "pt-BR").unwrap();
        traduzir(&c).unwrap();
        assert_eq!(nomes(&c), antes);
        // Repor no idioma novo não duplica o que já está lá.
        blocos::fabrica(&c).unwrap();
        assert_eq!(blocos::listar(&c).unwrap().len(), 98);
    }

    #[test]
    fn versao_de_video_troca_so_o_que_fala_de_foto() {
        let videos: Vec<_> = extras().iter().filter_map(|(t, x)| x.video.as_ref().map(|v| (t, v))).collect();
        assert_eq!(videos.len(), 35);
        for (imagem, video) in videos {
            assert_ne!(imagem, video);
            assert_eq!(imagem.split(", ").count(), video.split(", ").count(), "{video}");
            assert!(video.len() <= 600 && !video.contains("photograph") && !video.contains("snapshot"), "{video}");
        }
    }

    #[test]
    fn cada_miniatura_tem_o_seu_arquivo() {
        let pasta = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../ui/blocos");
        let mut nomes: Vec<_> = extras().values().map(|x| format!("{}.webp", x.mini)).collect();
        // As de movimento também têm o minivídeo.
        nomes.extend(extras().values().filter(|x| x.mini.starts_with("mov-")).map(|x| format!("{}-anim.webp", x.mini)));
        nomes.sort();
        nomes.dedup();
        let mut arquivos: Vec<_> = std::fs::read_dir(pasta).unwrap().map(|f| f.unwrap().file_name().into_string().unwrap()).collect();
        arquivos.sort();
        assert_eq!(nomes, arquivos);
    }
}

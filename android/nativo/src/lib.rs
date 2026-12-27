//! Porta de entrada do Android para o código de imagem do PC. Só recebe caminhos de arquivos do próprio app.
#[path = "../../../src-tauri/src/formatos.rs"]
#[allow(dead_code)]
mod formatos;
#[path = "../../../src-tauri/src/imagem.rs"]
#[allow(dead_code)]
mod imagem;
#[path = "../../../src-tauri/src/jxl.rs"]
#[allow(dead_code)]
mod jxl;
#[path = "../../../src-tauri/src/reducao.rs"]
mod reducao;

use formatos::{Aviso, Formato};
use reducao::{medidas, Reducao};
use jni::{
    objects::{JClass, JString},
    sys::{jint, jlong, jstring},
    JNIEnv,
};
use serde_json::json;

const FALHA: &str = "converter";

/// Lê e confere um arquivo recebido da página. Devolve nome seguro, tipo e medidas.
fn conferir(caminho: &str, nome: &str, esperado: i64) -> Result<serde_json::Value, &'static str> {
    let bytes = std::fs::read(caminho).map_err(|_| "gravar")?;
    let o = imagem::conferir(String::new(), nome, bytes, u64::try_from(esperado).ok().filter(|n| *n > 0))?;
    Ok(json!({ "nome": o.nome, "extensao": imagem::extensao(o.formato), "largura": o.largura, "altura": o.altura, "bytes": o.bytes.len() }))
}

/// Grava em `destino` a versão pedida. `original` quando o próprio arquivo já serve. `menos`: quanto reduzir, em %, ou 0.
fn converter(origem: &str, destino: &str, formato: &str, menos: u32) -> Result<serde_json::Value, &'static str> {
    let f = Formato::de(formato).ok_or("acao")?;
    let reducao = if menos == 0 { None } else { Some(Reducao::try_from(menos)?) };
    let bytes = std::fs::read(origem).map_err(|_| "entrega")?;
    let o = imagem::conferir(String::new(), "", bytes, None)?;
    let feito = f.converter(&o, reducao)?;
    let aviso = match &feito {
        Some((_, Aviso::FundoBranco)) => "salvoBranco",
        Some((_, Aviso::OitoBits)) => "salvoOito",
        _ => "salvo",
    };
    if let Some((b, _)) = &feito {
        std::fs::write(destino, b).map_err(|_| "gravar")?;
    }
    let (largura, altura) = medidas(&o, reducao);
    Ok(json!({ "original": feito.is_none(), "extensao": f.extensao(&o), "aviso": aviso, "largura": largura, "altura": altura }))
}

/// Resposta em texto: o resultado, ou `{"erro": "..."}`. Uma falha aqui nunca derruba o app.
fn responder(env: &mut JNIEnv, f: impl FnOnce() -> Result<serde_json::Value, &'static str>) -> jstring {
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)).unwrap_or(Err(FALHA));
    let texto = r.unwrap_or_else(|e| json!({ "erro": e })).to_string();
    env.new_string(texto).map_or(std::ptr::null_mut(), |s| s.into_raw())
}
fn texto(env: &mut JNIEnv, s: &JString) -> String {
    env.get_string(s).map(Into::into).unwrap_or_default()
}

#[no_mangle]
pub extern "system" fn Java_com_giosepeluiz_multipicsart_imagem_Nativo_conferir(mut env: JNIEnv, _: JClass, caminho: JString, nome: JString, esperado: jlong) -> jstring {
    let (c, n) = (texto(&mut env, &caminho), texto(&mut env, &nome));
    responder(&mut env, || conferir(&c, &n, esperado))
}

#[no_mangle]
pub extern "system" fn Java_com_giosepeluiz_multipicsart_imagem_Nativo_converter(mut env: JNIEnv, _: JClass, origem: JString, destino: JString, formato: JString, menos: jint) -> jstring {
    let (o, d, f) = (texto(&mut env, &origem), texto(&mut env, &destino), texto(&mut env, &formato));
    responder(&mut env, || converter(&o, &d, &f, u32::try_from(menos).map_err(|_| "acao")?))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn confere_e_converte_pelos_mesmos_caminhos_do_android() {
        let pasta = std::env::temp_dir().join(format!("mp-nativo-{}", std::process::id()));
        std::fs::create_dir_all(&pasta).unwrap();
        let em = |n: &str| pasta.join(n).to_string_lossy().into_owned();
        image::RgbaImage::from_fn(64, 48, |x, y| image::Rgba([x as u8, y as u8, 9, if x < 9 { 0 } else { 255 }])).save_with_format(em("a.bin"), image::ImageFormat::Png).unwrap();
        let v = conferir(&em("a.bin"), "../foto ação.jpeg", 0).unwrap();
        assert_eq!((v["nome"].as_str(), v["largura"].as_u64(), v["altura"].as_u64()), (Some("foto ação.png"), Some(64), Some(48)));
        assert_eq!(conferir(&em("a.bin"), "x", 3).unwrap_err(), "tamanho");
        for (f, ext, aviso) in [("jpeg-alta", "jpg", "salvoBranco"), ("webp", "webp", "salvo"), ("pdf", "pdf", "salvoBranco"), ("jxl", "jxl", "salvo")] {
            let v = converter(&em("a.bin"), &em(f), f, 0).unwrap();
            assert_eq!((v["extensao"].as_str(), v["aviso"].as_str(), v["original"].as_bool()), (Some(ext), Some(aviso), Some(false)));
            assert!(std::fs::metadata(em(f)).unwrap().len() > 50);
        }
        assert_eq!(converter(&em("a.bin"), &em("png"), "png", 0).unwrap()["original"], true);
        assert!(!std::path::Path::new(&em("png")).exists());
        let v = converter(&em("a.bin"), &em("menor"), "original", 25).unwrap();
        assert_eq!((v["extensao"].as_str(), v["largura"].as_u64(), v["altura"].as_u64(), v["original"].as_bool()), (Some("png"), Some(48), Some(36), Some(false)));
        assert_eq!(conferir(&em("menor"), "x", 0).unwrap()["largura"], 48);
        assert_eq!(converter(&em("a.bin"), &em("x"), "png", 95).unwrap_err(), "acao");
        assert_eq!(converter(&em("a.bin"), &em("x"), "exe", 0).unwrap_err(), "acao");
        std::fs::write(em("b.bin"), b"nada").unwrap();
        assert_eq!(conferir(&em("b.bin"), "x", 0).unwrap_err(), "formato");
        std::fs::remove_dir_all(pasta).unwrap();
    }
}

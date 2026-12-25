//! Validação e leitura da imagem original. Tudo o que vem da página é tratado como não confiável.
use image::{metadata::Orientation, DynamicImage, ImageDecoder, ImageFormat, ImageReader, Limits};
use std::io::Cursor;
use tauri::Url;

pub const MAX_BYTES: usize = 400_000_000;
const MAX_LADO: u32 = 20_000;
const MAX_PIXELS: u64 = 200_000_000;

/// Original já conferido e guardado só na memória.
pub struct Original {
    pub url: String,
    pub nome: String,
    pub bytes: Vec<u8>,
    pub formato: ImageFormat,
    pub largura: u32,
    pub altura: u32,
}

/// Domínio do PicsArt, só HTTPS, sem porta nem usuário na URL.
pub fn url_picsart(u: &Url) -> bool {
    u.scheme() == "https"
        && u.port().is_none()
        && u.username().is_empty()
        && u.password().is_none()
        && u.host_str().is_some_and(|h| h == "picsart.com" || h.ends_with(".picsart.com"))
}

pub fn validar_url(texto: &str) -> Result<Url, &'static str> {
    if texto.len() > 4096 {
        return Err("endereco");
    }
    Url::parse(texto).ok().filter(url_picsart).ok_or("endereco")
}

pub fn extensao(f: ImageFormat) -> &'static str {
    match f {
        ImageFormat::Png => "png",
        ImageFormat::WebP => "webp",
        _ => "jpg",
    }
}

/// Nome seguro para o Windows, sem caminho, sem caracteres proibidos e com a extensão real.
pub fn nome_seguro(nome: &str, f: ImageFormat) -> String {
    let base = nome.rsplit(['/', '\\']).next().unwrap_or("");
    let base = match base.rsplit_once('.') {
        Some((b, e)) if ["jpg", "jpeg", "png", "webp"].contains(&e.to_lowercase().as_str()) => b,
        _ => base,
    };
    // Além dos proibidos, tira marcas invisíveis que invertem o texto e disfarçam a extensão.
    let limpo: String = base
        .chars()
        .filter(|c| !c.is_control() && !"<>:\"|?*".contains(*c))
        .filter(|c| !matches!(*c, '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}'))
        .take(100)
        .collect();
    let limpo = limpo.trim_matches([' ', '.']);
    let raiz = limpo.split('.').next().unwrap_or("").trim().to_uppercase();
    let reservado = ["CON", "PRN", "AUX", "NUL"].contains(&raiz.as_str())
        || (raiz.chars().count() == 4 && (raiz.starts_with("COM") || raiz.starts_with("LPT")));
    let base = if limpo.is_empty() || reservado { "imagem-picsart" } else { limpo };
    format!("{base}.{}", extensao(f))
}

/// Confere tamanho, tipo real (pelo conteúdo) e dimensões antes de aceitar o arquivo.
pub fn conferir(url: String, nome: &str, bytes: Vec<u8>, esperado: Option<u64>) -> Result<Original, &'static str> {
    if bytes.is_empty() || bytes.len() > MAX_BYTES || esperado.is_some_and(|e| e != bytes.len() as u64) {
        return Err("tamanho");
    }
    let formato = image::guess_format(&bytes).map_err(|_| "formato")?;
    if !matches!(formato, ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::WebP) {
        return Err("formato");
    }
    let (mut largura, mut altura) = ImageReader::with_format(Cursor::new(&bytes), formato)
        .into_dimensions()
        .map_err(|_| "formato")?;
    if largura > MAX_LADO || altura > MAX_LADO || largura as u64 * altura as u64 > MAX_PIXELS {
        return Err("tamanho");
    }
    if gira(orientacao(&bytes, formato)) {
        std::mem::swap(&mut largura, &mut altura);
    }
    Ok(Original { nome: nome_seguro(nome, formato), url, bytes, formato, largura, altura })
}

pub fn orientacao(bytes: &[u8], f: ImageFormat) -> Orientation {
    ImageReader::with_format(Cursor::new(bytes), f)
        .into_decoder()
        .and_then(|mut d| d.orientation())
        .unwrap_or(Orientation::NoTransforms)
}

fn gira(o: Orientation) -> bool {
    matches!(o, Orientation::Rotate90 | Orientation::Rotate270 | Orientation::Rotate90FlipH | Orientation::Rotate270FlipH)
}

/// Pixels prontos para uso, já com a rotação EXIF aplicada, e o perfil de cor quando existe.
pub fn decodificar(o: &Original) -> Result<(DynamicImage, Option<Vec<u8>>), &'static str> {
    let mut leitor = ImageReader::with_format(Cursor::new(&o.bytes), o.formato);
    let mut limites = Limits::default();
    limites.max_alloc = Some(1_700_000_000);
    leitor.limits(limites);
    let mut d = leitor.into_decoder().map_err(|_| "formato")?;
    let giro = d.orientation().unwrap_or(Orientation::NoTransforms);
    let icc = d.icc_profile().ok().flatten();
    let mut img = DynamicImage::from_decoder(d).map_err(|_| "formato")?;
    img.apply_orientation(giro);
    Ok((img, icc))
}

#[cfg(test)]
mod testes {
    use super::*;

    pub fn png(l: u32, a: u32) -> Vec<u8> {
        let mut v = Vec::new();
        DynamicImage::new_rgba8(l, a).write_to(&mut Cursor::new(&mut v), ImageFormat::Png).unwrap();
        v
    }

    #[test]
    fn so_aceita_https_do_picsart() {
        assert!(validar_url("https://gcdn.picsart.com/a.png?x=1").is_ok());
        for mau in [
            "http://gcdn.picsart.com/a.png", "https://picsart.com.evil.example/a", "https://evilpicsart.com/a",
            "https://picsart.com@evil.example/a", "https://gcdn.picsart.com:8443/a", "javascript:alert(1)",
            "file:///C:/Windows/win.ini", "http://169.254.169.254/", "https://u:p@picsart.com/", "",
        ] {
            assert!(validar_url(mau).is_err(), "{mau}");
        }
    }

    #[test]
    fn limpa_nomes_perigosos() {
        let f = ImageFormat::Png;
        assert_eq!(nome_seguro("../../etc/passwd", f), "passwd.png");
        assert_eq!(nome_seguro(r"C:\Windows\win.ini", f), "win.ini.png");
        for r in ["CON", "nul.txt", "com1", "", " .. ", "<>|?*", "AUX.jpg"] {
            assert_eq!(nome_seguro(r, f), "imagem-picsart.png", "{r}");
        }
        assert_eq!(nome_seguro("bancada ação.JPG", ImageFormat::Jpeg), "bancada ação.jpg");
        assert_eq!(nome_seguro("a\u{202e}gpj.exe", f), "agpj.exe.png");
        assert!(nome_seguro(&"é".repeat(5000), f).chars().count() <= 104);
    }

    #[test]
    fn recusa_arquivo_falso_ou_cortado() {
        let u = || "https://gcdn.picsart.com/a".to_string();
        assert_eq!(conferir(u(), "a", b"MZ\x90\0 programa".to_vec(), None).err(), Some("formato"));
        assert_eq!(conferir(u(), "a", vec![], None).err(), Some("tamanho"));
        let p = png(8, 4);
        assert_eq!(conferir(u(), "a", p.clone(), Some(p.len() as u64 + 1)).err(), Some("tamanho"));
        let o = conferir(u(), "a.jpg", p.clone(), Some(p.len() as u64)).unwrap();
        assert_eq!((o.largura, o.altura, o.nome.as_str()), (8, 4, "a.png"));
        assert_eq!(o.bytes, p);
    }

    #[test]
    fn recusa_dimensao_exagerada_sem_decodificar() {
        let mut p = png(1, 1);
        p[16..20].copy_from_slice(&50_000u32.to_be_bytes());
        assert!(conferir("https://picsart.com/a".into(), "a", p, None).is_err());
    }
}

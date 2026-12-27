//! Os formatos do Download. Sempre a partir do original, nunca da prévia.
use crate::{
    imagem::{extensao, orientacao, Original},
    jxl,
    reducao::{abrir, medidas, Reducao},
};
use image::{
    codecs::{jpeg::JpegEncoder, png::PngEncoder, webp::WebPEncoder},
    metadata::Orientation,
    DynamicImage, ExtendedColorType, ImageEncoder, ImageFormat,
};
use serde::{Deserialize, Serialize};

const FALHA: &str = "converter";
const MAX_WEBP: u32 = 16_383;
const DPI: f64 = 300.0;

#[derive(Clone, Copy, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Formato {
    Original,
    Png,
    JpegBaixa,
    JpegMedia,
    JpegAlta,
    Webp,
    Pdf,
    Jxl,
}

/// O que a pessoa precisa saber depois de salvar.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Aviso {
    Nenhum,
    FundoBranco,
    OitoBits,
}

impl Formato {
    pub fn de(texto: &str) -> Option<Self> {
        serde_json::from_value(texto.into()).ok()
    }

    pub fn extensao(self, o: &Original) -> &'static str {
        match self {
            Self::Original => extensao(o.formato),
            Self::Png => "png",
            Self::JpegBaixa | Self::JpegMedia | Self::JpegAlta => "jpg",
            Self::Webp => "webp",
            Self::Pdf => "pdf",
            Self::Jxl => "jxl",
        }
    }

    /// Recusa antes de perguntar onde salvar.
    pub fn cabe(self, o: &Original, reducao: Option<Reducao>) -> Result<(), &'static str> {
        let (l, a) = medidas(o, reducao);
        let intacto = o.formato == ImageFormat::WebP && reducao.is_none();
        if self == Self::Webp && !intacto && l.max(a) > MAX_WEBP { Err("webp") } else { Ok(()) }
    }

    /// Reduzido, o "Original" é o formato dele, com a maior qualidade.
    fn de_fato(self, o: &Original) -> Self {
        match (self, o.formato) {
            (Self::Original, ImageFormat::Png) => Self::Png,
            (Self::Original, ImageFormat::WebP) => Self::Webp,
            (Self::Original, _) => Self::JpegAlta,
            _ => self,
        }
    }

    /// `None` quando o próprio original serve, sem tocar em nenhum byte.
    pub fn converter(self, o: &Original, reducao: Option<Reducao>) -> Result<Option<(Vec<u8>, Aviso)>, &'static str> {
        self.cabe(o, reducao)?;
        match (self, o.formato) {
            _ if reducao.is_some() => return self.de_fato(o).gravar(o, reducao).map(Some),
            (Self::Original, _)
            | (Self::Png, ImageFormat::Png)
            | (Self::JpegAlta, ImageFormat::Jpeg)
            | (Self::Webp, ImageFormat::WebP) => return Ok(None),
            (Self::Jxl, ImageFormat::Jpeg) => {
                if let Ok(b) = jxl::de_jpeg(&o.bytes) {
                    return Ok(Some((b, Aviso::Nenhum)));
                }
            }
            (Self::Pdf, ImageFormat::Jpeg) => {
                if let Some(cores) = cores_do_jpeg(&o.bytes) {
                    let icc = perfil(decodificar_perfil(o), if cores == 1 { b"GRAY" } else { b"RGB " });
                    let giro = orientacao(&o.bytes, o.formato);
                    return Ok(Some((pdf(&o.bytes, (o.largura, o.altura), giro, cores, icc), Aviso::Nenhum)));
                }
            }
            _ => {}
        }
        self.gravar(o, None).map(Some)
    }

    fn gravar(self, o: &Original, reducao: Option<Reducao>) -> Result<(Vec<u8>, Aviso), &'static str> {
        let (img, icc) = abrir(o, reducao)?;
        let icc = perfil(icc, if img.color().has_color() { b"RGB " } else { b"GRAY" });
        let feito = match self {
            Self::JpegBaixa => jpeg(img, icc, 60)?,
            Self::JpegMedia => jpeg(img, icc, 85)?,
            Self::JpegAlta => jpeg(img, icc, 95)?,
            Self::Pdf => {
                let (b, aviso) = jpeg(img, icc.clone(), 95)?;
                (pdf(&b, medidas(o, reducao), Orientation::NoTransforms, 3, icc.filter(|p| p.get(16..20) == Some(b"RGB "))), aviso)
            }
            Self::Webp => webp(img, icc)?,
            Self::Jxl => (em_jxl(img, icc)?, Aviso::Nenhum),
            _ => {
                let mut b = Vec::new();
                let mut c = PngEncoder::new(&mut b);
                if let Some(p) = icc {
                    let _ = c.set_icc_profile(p);
                }
                img.write_with_encoder(c).map_err(|_| FALHA)?;
                (b, Aviso::Nenhum)
            }
        };
        Ok(feito)
    }
}

/// Só leva o perfil de cor quando ele combina com os canais da imagem.
fn perfil(icc: Option<Vec<u8>>, cor: &[u8; 4]) -> Option<Vec<u8>> {
    icc.filter(|p| p.get(16..20) == Some(cor))
}

fn decodificar_perfil(o: &Original) -> Option<Vec<u8>> {
    use image::{ImageDecoder, ImageReader};
    ImageReader::with_format(std::io::Cursor::new(&o.bytes), o.formato).into_decoder().ok()?.icc_profile().ok()?
}

/// Põe fundo branco onde havia transparência.
fn sem_alfa(img: DynamicImage) -> (image::RgbImage, Aviso) {
    if !img.color().has_alpha() {
        return (img.into_rgb8(), Aviso::Nenhum);
    }
    let rgba = img.into_rgba8();
    let transparente = rgba.pixels().any(|p| p.0[3] < 255);
    let mut rgb = image::RgbImage::new(rgba.width(), rgba.height());
    for (d, o) in rgb.as_chunks_mut::<3>().0.iter_mut().zip(rgba.as_chunks::<4>().0) {
        let a = o[3] as u32;
        for i in 0..3 {
            d[i] = ((o[i] as u32 * a + 255 * (255 - a) + 127) / 255) as u8;
        }
    }
    (rgb, if transparente { Aviso::FundoBranco } else { Aviso::Nenhum })
}

fn jpeg(img: DynamicImage, icc: Option<Vec<u8>>, qualidade: u8) -> Result<(Vec<u8>, Aviso), &'static str> {
    let (rgb, aviso) = sem_alfa(img);
    let mut b = Vec::new();
    let mut c = JpegEncoder::new_with_quality(&mut b, qualidade);
    if let Some(p) = icc.filter(|p| p.get(16..20) == Some(b"RGB ")) {
        let _ = c.set_icc_profile(p);
    }
    c.encode(&rgb, rgb.width(), rgb.height(), ExtendedColorType::Rgb8).map_err(|_| FALHA)?;
    Ok((b, aviso))
}

fn webp(img: DynamicImage, icc: Option<Vec<u8>>) -> Result<(Vec<u8>, Aviso), &'static str> {
    let fundo = img.color().bytes_per_pixel() / img.color().channel_count() > 1;
    let img: DynamicImage = if img.color().has_alpha() { img.into_rgba8().into() } else { img.into_rgb8().into() };
    let mut b = Vec::new();
    let mut c = WebPEncoder::new_lossless(&mut b);
    if let Some(p) = icc.filter(|p| p.get(16..20) == Some(b"RGB ")) {
        let _ = c.set_icc_profile(p);
    }
    img.write_with_encoder(c).map_err(|_| FALHA)?;
    Ok((b, if fundo { Aviso::OitoBits } else { Aviso::Nenhum }))
}

fn em_jxl(img: DynamicImage, icc: Option<Vec<u8>>) -> Result<Vec<u8>, &'static str> {
    let c = img.color();
    jxl::de_pixels(&jxl::Pixels {
        largura: img.width(),
        altura: img.height(),
        canais: c.channel_count() as u32,
        bits: c.bytes_per_pixel() as u32 / c.channel_count() as u32 * 8,
        dados: img.as_bytes(),
        icc: icc.as_deref(),
    })
}

/// 1 (cinza) ou 3 (cor). `None` para JPEG que um leitor de PDF pode mostrar errado, como CMYK.
fn cores_do_jpeg(b: &[u8]) -> Option<u8> {
    let mut i = 2;
    while b.get(i) == Some(&0xFF) {
        let tipo = *b.get(i + 1)?;
        if matches!(tipo, 0xC0..=0xC2) {
            let (bits, cores) = (*b.get(i + 4)?, *b.get(i + 9)?);
            return (bits == 8 && matches!(cores, 1 | 3)).then_some(cores);
        }
        if tipo == 0xFF {
            i += 1; // preenchimento permitido entre marcadores
            continue;
        }
        i += 2 + u16::from_be_bytes([*b.get(i + 2)?, *b.get(i + 3)?]) as usize;
    }
    None
}

/// Uma página a 300 dpi com o JPEG intacto dentro. O giro do EXIF vira posição na página.
fn pdf(jpeg: &[u8], (l, a): (u32, u32), giro: Orientation, cores: u8, icc: Option<Vec<u8>>) -> Vec<u8> {
    let (w, h) = (l as f64 * 72.0 / DPI, a as f64 * 72.0 / DPI);
    let deitado = matches!(giro, Orientation::Rotate90 | Orientation::Rotate270 | Orientation::Rotate90FlipH | Orientation::Rotate270FlipH);
    let (pl, pa) = if deitado { (a, l) } else { (l, a) };
    let m = match giro {
        Orientation::NoTransforms => [w, 0.0, 0.0, h, 0.0, 0.0],
        Orientation::FlipHorizontal => [-w, 0.0, 0.0, h, w, 0.0],
        Orientation::Rotate180 => [-w, 0.0, 0.0, -h, w, h],
        Orientation::FlipVertical => [w, 0.0, 0.0, -h, 0.0, h],
        Orientation::Rotate90 => [0.0, -h, w, 0.0, 0.0, h],
        Orientation::Rotate270 => [0.0, h, -w, 0.0, w, 0.0],
        Orientation::Rotate90FlipH => [0.0, -h, -w, 0.0, w, h],
        Orientation::Rotate270FlipH => [0.0, h, w, 0.0, 0.0, 0.0],
    }
    .map(|v| format!("{v:.4}"))
    .join(" ");
    let simples = if cores == 1 { "/DeviceGray" } else { "/DeviceRGB" };
    let cor = if icc.is_some() { "[/ICCBased 6 0 R]" } else { simples };
    let desenho = format!("q {m} cm /I Do Q");
    let mut b = b"%PDF-1.5\n%\xE2\xE3\xCF\xD3\n".to_vec();
    let mut lugares = Vec::new();
    let mut por = |cabeca: String, dados: Option<&[u8]>| {
        lugares.push(b.len());
        b.extend(format!("{} 0 obj\n{cabeca}\n", lugares.len()).bytes());
        if let Some(d) = dados {
            b.extend(b"stream\n");
            b.extend(d);
            b.extend(b"\nendstream\n");
        }
        b.extend(b"endobj\n");
    };
    por("<</Type/Catalog/Pages 2 0 R>>".into(), None);
    por("<</Type/Pages/Kids[3 0 R]/Count 1>>".into(), None);
    por(format!("<</Type/Page/Parent 2 0 R/MediaBox[0 0 {w:.4} {h:.4}]/Contents 4 0 R/Resources<</XObject<</I 5 0 R>>>>>>"), None);
    por(format!("<</Length {}>>", desenho.len()), Some(desenho.as_bytes()));
    por(
        format!("<</Type/XObject/Subtype/Image/Width {pl}/Height {pa}/BitsPerComponent 8/ColorSpace {cor}/Filter/DCTDecode/Length {}>>", jpeg.len()),
        Some(jpeg),
    );
    if let Some(p) = &icc {
        por(format!("<</N {cores}/Alternate {simples}/Length {}>>", p.len()), Some(p));
    }
    let (inicio, n) = (b.len(), lugares.len() + 1);
    b.extend(format!("xref\n0 {n}\n0000000000 65535 f \n").bytes());
    for l in lugares {
        b.extend(format!("{l:010} 00000 n \n").bytes());
    }
    b.extend(format!("trailer\n<</Size {n}/Root 1 0 R>>\nstartxref\n{inicio}\n%%EOF\n").bytes());
    b
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::imagem::conferir;
    use image::{Rgba, RgbaImage};

    fn figura(alfa: bool) -> DynamicImage {
        let f = RgbaImage::from_fn(97, 61, |x, y| Rgba([(x * 2) as u8, (y * 4) as u8, ((x * y) % 251) as u8, if alfa && x < 40 { 0 } else { 255 }]));
        if alfa { f.into() } else { DynamicImage::from(f).into_rgb8().into() }
    }
    fn original(img: &DynamicImage, f: ImageFormat) -> Original {
        let mut c = std::io::Cursor::new(Vec::new());
        img.write_to(&mut c, f).unwrap();
        conferir("https://cdn.picsart.com/a".into(), "a", c.into_inner(), None).unwrap()
    }

    #[test]
    fn mesmo_formato_nao_toca_nos_bytes() {
        let img = figura(false);
        for (f, de) in [(Formato::Original, ImageFormat::WebP), (Formato::Png, ImageFormat::Png), (Formato::JpegAlta, ImageFormat::Jpeg), (Formato::Webp, ImageFormat::WebP)] {
            assert!(f.converter(&original(&img, de), None).unwrap().is_none());
        }
    }

    #[test]
    fn png_e_webp_sem_perda() {
        let img = figura(true);
        for (f, de) in [(Formato::Webp, ImageFormat::Png), (Formato::Png, ImageFormat::WebP)] {
            let (b, aviso) = f.converter(&original(&img, de), None).unwrap().unwrap();
            assert_eq!(image::load_from_memory(&b).unwrap().into_rgba8(), img.to_rgba8());
            assert_eq!(aviso, Aviso::Nenhum);
        }
    }

    #[test]
    fn jxl_devolve_o_jpeg_byte_a_byte_e_os_pixels_do_png() {
        let o = original(&figura(false), ImageFormat::Jpeg);
        let (b, _) = Formato::Jxl.converter(&o, None).unwrap().unwrap();
        assert_eq!(jxl::volta::jpeg(&b, o.bytes.len() + 4096), o.bytes);
        for alfa in [false, true] {
            let img = figura(alfa);
            let (b, _) = Formato::Jxl.converter(&original(&img, ImageFormat::Png), None).unwrap().unwrap();
            assert_eq!(jxl::volta::pixels(&b, img.color().channel_count() as u32, img.as_bytes().len()), img.as_bytes());
        }
    }

    #[test]
    fn transparencia_vira_branco_com_aviso() {
        let o = original(&figura(true), ImageFormat::Png);
        for f in [Formato::JpegBaixa, Formato::JpegMedia, Formato::JpegAlta] {
            let (b, aviso) = f.converter(&o, None).unwrap().unwrap();
            assert_eq!(aviso, Aviso::FundoBranco);
            assert!(image::load_from_memory(&b).unwrap().into_rgb8().get_pixel(5, 5).0.iter().all(|c| *c > 245));
        }
        assert_eq!(Formato::Pdf.converter(&o, None).unwrap().unwrap().1, Aviso::FundoBranco);
    }

    #[test]
    fn pdf_leva_o_jpeg_intacto_com_indice_certo() {
        let o = original(&figura(false), ImageFormat::Jpeg);
        let (b, _) = Formato::Pdf.converter(&o, None).unwrap().unwrap();
        assert!(b.windows(o.bytes.len()).any(|j| j == o.bytes));
        let acha = |t: &[u8]| b.windows(t.len()).rposition(|j| j == t).unwrap();
        let inicio: usize = std::str::from_utf8(&b[acha(b"startxref") + 10..acha(b"%%EOF")]).unwrap().trim().parse().unwrap();
        assert_eq!(&b[inicio..inicio + 4], b"xref");
        for i in 0..5 {
            let linha = inicio + 9 + 20 * (i + 1);
            let lugar: usize = std::str::from_utf8(&b[linha..linha + 10]).unwrap().parse().unwrap();
            assert!(b[lugar..].starts_with(format!("{} 0 obj", i + 1).as_bytes()));
        }
    }

    #[test]
    fn reduzida_sai_na_medida_e_no_formato_pedidos() {
        let menos = Reducao::try_from(25).ok();
        for de in [ImageFormat::Png, ImageFormat::Jpeg, ImageFormat::WebP] {
            let o = original(&figura(false), de);
            for f in [Formato::Original, Formato::Png, Formato::JpegAlta, Formato::Webp] {
                let (b, _) = f.converter(&o, menos).unwrap().unwrap();
                let menor = conferir("https://cdn.picsart.com/a".into(), "a", b, None).unwrap();
                assert_eq!((menor.largura, menor.altura, extensao(menor.formato)), (73, 46, f.extensao(&o)), "{f:?} de {de:?}");
            }
        }
        let (b, _) = Formato::Pdf.converter(&original(&figura(false), ImageFormat::Jpeg), menos).unwrap().unwrap();
        assert!(b.windows(19).any(|t| t == b"/Width 73/Height 46"));
    }

    #[test]
    fn webp_grande_demais_e_recusado_antes() {
        let mut o = original(&figura(false), ImageFormat::Png);
        o.largura = 16_384;
        assert_eq!(Formato::Webp.cabe(&o, None), Err("webp"));
        assert!(Formato::Webp.cabe(&o, Reducao::try_from(50).ok()).is_ok());
        assert!(Formato::Jxl.cabe(&o, None).is_ok());
    }
}

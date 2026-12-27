//! Imagem em medida menor, com a mesma proporção, as mesmas cores e a transparência do original.
use crate::imagem::{decodificar, Original};
use fast_image_resize::Resizer;
use image::DynamicImage;
use serde::Deserialize;

/// Quanto sai de cada lado, em %. Só reduz: aumentar inventaria pixels.
#[derive(Clone, Copy, PartialEq, Debug, Deserialize)]
#[serde(try_from = "u32")]
pub struct Reducao(u32);

impl TryFrom<u32> for Reducao {
    type Error = &'static str;
    fn try_from(n: u32) -> Result<Self, Self::Error> {
        if (1..=90).contains(&n) { Ok(Self(n)) } else { Err("acao") }
    }
}

impl Reducao {
    /// A página faz a mesma conta para mostrar a medida antes do clique.
    fn lado(self, n: u32) -> u32 {
        ((n as u64 * (100 - self.0) as u64 + 50) / 100).max(1) as u32
    }

    /// Lanczos3, na profundidade de cor do original e sem manchar a borda do que é transparente.
    fn aplicar(self, img: DynamicImage) -> Result<DynamicImage, &'static str> {
        let mut menor = DynamicImage::new(self.lado(img.width()), self.lado(img.height()), img.color());
        Resizer::new().resize(&img, &mut menor, None).map_err(|_| "converter")?;
        Ok(menor)
    }
}

/// Medida com que a imagem sai.
pub fn medidas(o: &Original, reducao: Option<Reducao>) -> (u32, u32) {
    reducao.map_or((o.largura, o.altura), |r| (r.lado(o.largura), r.lado(o.altura)))
}

/// Pixels prontos, já na medida pedida, e o perfil de cor quando existe.
pub fn abrir(o: &Original, reducao: Option<Reducao>) -> Result<(DynamicImage, Option<Vec<u8>>), &'static str> {
    let (img, icc) = decodificar(o)?;
    Ok((if let Some(r) = reducao { r.aplicar(img)? } else { img }, icc))
}

#[cfg(test)]
mod testes {
    use super::*;
    use image::{Rgba, RgbaImage};

    #[test]
    fn so_aceita_reduzir_e_arredonda_como_a_pagina() {
        for n in [0, 91, 100, 1000] {
            assert!(Reducao::try_from(n).is_err(), "{n}");
        }
        let r = |p, n| Reducao::try_from(p).unwrap().lado(n);
        assert_eq!((r(10, 10_000), r(10, 8000)), (9000, 7200));
        assert_eq!((r(25, 9984), r(50, 6656), r(50, 2731), r(90, 1)), (7488, 3328, 1366, 1));
    }

    #[test]
    fn mantem_o_tipo_de_cor_e_nao_mancha_a_borda_transparente() {
        // Verde escondido na parte transparente: numa redução descuidada ele vaza para a borda do vermelho.
        let img = RgbaImage::from_fn(200, 100, |x, _| Rgba(if x < 100 { [255, 0, 0, 255] } else { [0, 255, 0, 0] }));
        let menor = Reducao::try_from(25).unwrap().aplicar(img.into()).unwrap().into_rgba8();
        assert_eq!(menor.dimensions(), (150, 75));
        assert_eq!((menor[(10, 10)], menor[(140, 10)].0[3]), (Rgba([255, 0, 0, 255]), 0));
        assert!(menor.pixels().filter(|p| p.0[3] > 0).all(|p| p.0[1] < 8), "verde na borda");
        for img in [DynamicImage::new_luma8(40, 30), DynamicImage::new_luma_a8(40, 30), DynamicImage::new_rgb8(40, 30), DynamicImage::new_rgb16(40, 30), DynamicImage::new_rgba16(40, 30)] {
            let (cor, menor) = (img.color(), Reducao::try_from(50).unwrap().aplicar(img).unwrap());
            assert_eq!((menor.color(), menor.width(), menor.height()), (cor, 20, 15));
        }
    }
}

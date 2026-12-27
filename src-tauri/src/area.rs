//! Área de transferência. No Windows vão o PNG e o bitmap com transparência (CF_DIBV5); no Linux, o PNG; no Mac, a imagem.
use crate::{
    imagem::Original,
    reducao::{abrir, Reducao},
};
use image::RgbaImage;
#[cfg(not(target_os = "macos"))]
use image::{codecs::png, ExtendedColorType, ImageEncoder, ImageFormat};
use std::borrow::Cow;
use tauri::AppHandle;

/// Imagem aberta e o PNG dela. Original em PNG vai com os mesmos bytes; os outros e os reduzidos viram PNG sem perda.
#[cfg(not(target_os = "macos"))]
fn preparar(o: &Original, reducao: Option<Reducao>) -> Result<(RgbaImage, Cow<'_, [u8]>), &'static str> {
    let (img, icc) = abrir(o, reducao)?;
    let transparente = img.color().has_alpha();
    let rgba = img.into_rgba8();
    if o.formato == ImageFormat::Png && reducao.is_none() {
        return Ok((rgba, Cow::Borrowed(&o.bytes)));
    }
    let (l, a) = rgba.dimensions();
    let mut v = Vec::new();
    let mut e = png::PngEncoder::new_with_quality(&mut v, png::CompressionType::Fast, png::FilterType::Adaptive);
    if let Some(icc) = icc {
        let _ = e.set_icc_profile(icc);
    }
    if transparente {
        e.write_image(rgba.as_raw(), l, a, ExtendedColorType::Rgba8)
    } else {
        let rgb: Vec<u8> = rgba.as_raw().as_chunks::<4>().0.iter().flat_map(|p| [p[0], p[1], p[2]]).collect();
        e.write_image(&rgb, l, a, ExtendedColorType::Rgb8)
    }
    .map_err(|_| "formato")?;
    Ok((rgba, Cow::Owned(v)))
}

/// O GTK pede os bytes na hora de colar, e só na linha principal: eles ficam guardados aqui até a próxima cópia.
#[cfg(target_os = "linux")]
pub fn copiar(app: &AppHandle, o: &Original, reducao: Option<Reducao>) -> Result<(), &'static str> {
    let png = preparar(o, reducao)?.1.into_owned();
    let (diz, ouve) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let area = gtk::Clipboard::get(&gtk::gdk::SELECTION_CLIPBOARD);
        let tipo = [gtk::TargetEntry::new("image/png", gtk::TargetFlags::empty(), 0)];
        let _ = diz.send(area.set_with_data(&tipo, move |_, s, _| s.set(&s.target(), 8, &png)));
    })
    .map_err(|_| "area")?;
    ouve.recv_timeout(std::time::Duration::from_secs(5)).ok().filter(|ok| *ok).map(|_| ()).ok_or("area")
}

#[cfg(target_os = "macos")]
pub fn copiar(_: &AppHandle, o: &Original, reducao: Option<Reducao>) -> Result<(), &'static str> {
    let rgba: RgbaImage = abrir(o, reducao)?.0.into_rgba8();
    let (width, height) = (rgba.width() as usize, rgba.height() as usize);
    let img = arboard::ImageData { width, height, bytes: Cow::Owned(rgba.into_raw()) };
    arboard::Clipboard::new().and_then(|mut a| a.set_image(img)).map_err(|_| "area")
}

#[cfg(windows)]
pub use janelas::copiar;

#[cfg(windows)]
mod janelas;

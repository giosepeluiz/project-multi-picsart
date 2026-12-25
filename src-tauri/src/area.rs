//! Área de transferência do Windows: PNG e bitmap com transparência (CF_DIBV5).
use crate::imagem::{decodificar, Original};
use image::{codecs::png, ExtendedColorType, ImageEncoder, ImageFormat, RgbaImage};
use windows::core::w;
use windows::Win32::{
    Foundation::{GlobalFree, HANDLE, HGLOBAL, HWND},
    Graphics::Gdi::{BITMAPV5HEADER, BI_BITFIELDS},
    System::{
        DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard, RegisterClipboardFormatW, SetClipboardData},
        Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE},
    },
};

const CF_DIBV5: u32 = 17;
const LCS_SRGB: u32 = 0x7352_4742;
const CABECALHO: usize = std::mem::size_of::<BITMAPV5HEADER>();

/// Bloco de memória global que se libera sozinho se o Windows não ficar com ele.
struct Bloco(HGLOBAL);
impl Bloco {
    /// Reserva `n` bytes e deixa `preencher` escrever direto neles, sem cópia intermediária.
    fn novo(n: usize, preencher: impl FnOnce(&mut [u8])) -> Result<Self, &'static str> {
        // SAFETY: o ponteiro vem de GlobalLock, vale por `n` bytes, é zerado antes do uso e só vive neste trecho.
        unsafe {
            let b = Bloco(GlobalAlloc(GMEM_MOVEABLE, n).map_err(|_| "memoria")?);
            let p = GlobalLock(b.0) as *mut u8;
            if p.is_null() {
                return Err("memoria");
            }
            std::ptr::write_bytes(p, 0, n);
            preencher(std::slice::from_raw_parts_mut(p, n));
            let _ = GlobalUnlock(b.0);
            Ok(b)
        }
    }
    fn entregar(self, formato: u32) -> Result<(), &'static str> {
        // SAFETY: a área está aberta; se der certo, o dono da memória passa a ser o Windows.
        unsafe { SetClipboardData(formato, Some(HANDLE(self.0 .0))) }.map_err(|_| "area")?;
        std::mem::forget(self);
        Ok(())
    }
}
impl Drop for Bloco {
    fn drop(&mut self) {
        // SAFETY: só chega aqui o bloco que ainda é nosso.
        unsafe {
            let _ = GlobalFree(Some(self.0));
        }
    }
}

struct Aberta;
impl Drop for Aberta {
    fn drop(&mut self) {
        // SAFETY: só existe depois de OpenClipboard ter dado certo.
        unsafe {
            let _ = CloseClipboard();
        }
    }
}

/// Escreve o bitmap: cabeçalho V5, 32 bits, BGRA, de baixo para cima.
fn escrever_dib(rgba: &RgbaImage, destino: &mut [u8]) {
    let (l, a) = rgba.dimensions();
    let h = BITMAPV5HEADER {
        bV5Size: CABECALHO as u32,
        bV5Width: l as i32,
        bV5Height: a as i32,
        bV5Planes: 1,
        bV5BitCount: 32,
        bV5Compression: BI_BITFIELDS,
        bV5SizeImage: l * a * 4,
        bV5RedMask: 0x00FF_0000,
        bV5GreenMask: 0x0000_FF00,
        bV5BlueMask: 0x0000_00FF,
        bV5AlphaMask: 0xFF00_0000,
        bV5CSType: LCS_SRGB,
        bV5Intent: 4,
        ..Default::default()
    };
    // SAFETY: BITMAPV5HEADER é uma estrutura C simples, lida como bytes.
    let cab = unsafe { std::slice::from_raw_parts(&h as *const _ as *const u8, CABECALHO) };
    destino[..CABECALHO].copy_from_slice(cab);
    let passo = l as usize * 4;
    let linhas = rgba.as_raw().chunks_exact(passo).rev();
    for (d, o) in destino[CABECALHO..].chunks_exact_mut(passo).zip(linhas) {
        for (p, q) in d.as_chunks_mut::<4>().0.iter_mut().zip(o.as_chunks::<4>().0) {
            p.copy_from_slice(&[q[2], q[1], q[0], q[3]]);
        }
    }
}

/// Prepara tudo antes e só então abre a área, para prendê-la o mínimo possível.
pub fn copiar(o: &Original, dono: isize) -> Result<(), &'static str> {
    let (img, icc) = decodificar(o)?;
    let transparente = img.color().has_alpha();
    let rgba = img.into_rgba8();
    let (l, a) = rgba.dimensions();
    // Original em PNG vai com os mesmos bytes. Os outros viram PNG sem perda.
    let png = if o.formato == ImageFormat::Png {
        None
    } else {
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
        Some(v)
    };
    let png = png.as_deref().unwrap_or(&o.bytes);
    let bloco_png = Bloco::novo(png.len(), |d| d.copy_from_slice(png))?;
    let bloco_dib = Bloco::novo(CABECALHO + rgba.as_raw().len(), |d| escrever_dib(&rgba, d))?;
    let nao1 = Bloco::novo(4, |_| ())?;
    let nao2 = Bloco::novo(4, |_| ())?;

    // SAFETY: chamadas da API com a janela do app como dona; `Aberta` fecha a área em qualquer saída.
    unsafe {
        let dono = HWND(dono as *mut _);
        let abriu = (0..20).any(|_| {
            let ok = OpenClipboard(Some(dono)).is_ok();
            if !ok {
                std::thread::sleep(std::time::Duration::from_millis(50));
            }
            ok
        });
        if !abriu {
            return Err("area");
        }
        let _aberta = Aberta;
        EmptyClipboard().map_err(|_| "area")?;
        bloco_png.entregar(RegisterClipboardFormatW(w!("PNG")))?;
        bloco_dib.entregar(CF_DIBV5)?;
        // Fora do histórico (Win+V) e da nuvem.
        nao1.entregar(RegisterClipboardFormatW(w!("CanIncludeInClipboardHistory")))?;
        nao2.entregar(RegisterClipboardFormatW(w!("CanUploadToCloudClipboard")))?;
    }
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn bitmap_de_baixo_para_cima_em_bgra() {
        let img = RgbaImage::from_raw(1, 2, vec![1, 2, 3, 4, 5, 6, 7, 8]).unwrap();
        let mut d = vec![0; CABECALHO + 8];
        escrever_dib(&img, &mut d);
        assert_eq!(d[CABECALHO..], [7, 6, 5, 8, 3, 2, 1, 4]);
        assert_eq!(d[0], 124);
    }
}

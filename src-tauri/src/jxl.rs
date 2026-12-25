//! Ligação mínima com a libjxl (BSD-3). JPEG entra de forma reversível; pixels entram sem perda.
use std::{
    ffi::{c_int, c_void},
    ptr,
};

type Rodar = unsafe extern "C" fn();

#[repr(C)]
struct Formato {
    canais: u32,
    tipo: c_int,
    ordem: c_int,
    alinhamento: usize,
}

/// Mesma ordem e tamanho do `JxlBasicInfo` da libjxl 0.13.
#[repr(C)]
struct Info {
    container: c_int,
    largura: u32,
    altura: u32,
    bits: u32,
    expoente: u32,
    intensidade: f32,
    nits: f32,
    relativo: c_int,
    linear: f32,
    perfil_original: c_int,
    previa: c_int,
    animacao: c_int,
    orientacao: c_int,
    cores: u32,
    extras: u32,
    alfa_bits: u32,
    alfa_expoente: u32,
    alfa_multiplicado: c_int,
    resto: [u32; 8],
    folga: [u8; 100],
}

extern "C" {
    fn JxlEncoderCreate(memoria: *const c_void) -> *mut c_void;
    fn JxlEncoderDestroy(e: *mut c_void);
    fn JxlEncoderSetParallelRunner(e: *mut c_void, r: Rodar, dados: *mut c_void) -> c_int;
    fn JxlEncoderFrameSettingsCreate(e: *mut c_void, base: *const c_void) -> *mut c_void;
    fn JxlEncoderFrameSettingsSetOption(q: *mut c_void, opcao: c_int, valor: i64) -> c_int;
    fn JxlEncoderStoreJPEGMetadata(e: *mut c_void, guardar: c_int) -> c_int;
    fn JxlEncoderAddJPEGFrame(q: *const c_void, dados: *const u8, n: usize) -> c_int;
    fn JxlEncoderInitBasicInfo(i: *mut Info);
    fn JxlEncoderSetBasicInfo(e: *mut c_void, i: *const Info) -> c_int;
    fn JxlEncoderSetColorEncoding(e: *mut c_void, c: *const c_void) -> c_int;
    fn JxlEncoderSetICCProfile(e: *mut c_void, dados: *const u8, n: usize) -> c_int;
    fn JxlColorEncodingSetToSRGB(c: *mut c_void, cinza: c_int);
    fn JxlEncoderSetFrameLossless(q: *mut c_void, sim: c_int) -> c_int;
    fn JxlEncoderAddImageFrame(q: *const c_void, f: *const Formato, dados: *const c_void, n: usize) -> c_int;
    fn JxlEncoderCloseInput(e: *mut c_void);
    fn JxlEncoderProcessOutput(e: *mut c_void, saida: *mut *mut u8, resta: *mut usize) -> c_int;
    fn JxlThreadParallelRunner();
    fn JxlThreadParallelRunnerCreate(memoria: *const c_void, n: usize) -> *mut c_void;
    fn JxlThreadParallelRunnerDestroy(r: *mut c_void);
}

const FALHA: &str = "converter";
const ESFORCO: c_int = 0;
const MAIS_SAIDA: c_int = 2;

fn certo(r: c_int) -> Result<(), &'static str> {
    if r == 0 { Ok(()) } else { Err(FALHA) }
}

struct Codificador {
    e: *mut c_void,
    linhas: *mut c_void,
}

impl Codificador {
    fn novo() -> Result<Self, &'static str> {
        // Deixa parte do processador livre para o site e o resto do PC.
        let n = std::thread::available_parallelism().map_or(1, |n| n.get().div_ceil(2)).min(8);
        // SAFETY: criação sem alocador próprio; nulo é conferido e `Drop` libera os dois.
        unsafe {
            let c = Self { e: JxlEncoderCreate(ptr::null()), linhas: JxlThreadParallelRunnerCreate(ptr::null(), n) };
            if c.e.is_null() || c.linhas.is_null() {
                return Err("memoria");
            }
            certo(JxlEncoderSetParallelRunner(c.e, JxlThreadParallelRunner, c.linhas))?;
            Ok(c)
        }
    }

    fn terminar(self) -> Result<Vec<u8>, &'static str> {
        let mut saida = Vec::new();
        let mut parte = vec![0u8; 1 << 20];
        // SAFETY: a libjxl escreve no máximo `resta` bytes a partir de `p`, dentro de `parte`.
        unsafe {
            JxlEncoderCloseInput(self.e);
            loop {
                let (mut p, mut resta) = (parte.as_mut_ptr(), parte.len());
                let r = JxlEncoderProcessOutput(self.e, &mut p, &mut resta);
                saida.extend_from_slice(&parte[..parte.len() - resta]);
                if r != MAIS_SAIDA {
                    return certo(r).map(|_| saida);
                }
            }
        }
    }
}

impl Drop for Codificador {
    fn drop(&mut self) {
        // SAFETY: ponteiros criados em `novo`, liberados uma vez só.
        unsafe {
            if !self.e.is_null() {
                JxlEncoderDestroy(self.e);
            }
            if !self.linhas.is_null() {
                JxlThreadParallelRunnerDestroy(self.linhas);
            }
        }
    }
}

/// O JPEG inteiro, menor e reversível: dá para recuperar o arquivo original byte a byte.
pub fn de_jpeg(bytes: &[u8]) -> Result<Vec<u8>, &'static str> {
    let c = Codificador::novo()?;
    // SAFETY: codificador vivo; `bytes` é lido só durante a chamada.
    unsafe {
        certo(JxlEncoderStoreJPEGMetadata(c.e, 1))?;
        let q = JxlEncoderFrameSettingsCreate(c.e, ptr::null());
        certo(JxlEncoderAddJPEGFrame(q, bytes.as_ptr(), bytes.len()))?;
    }
    c.terminar()
}

pub struct Pixels<'a> {
    pub largura: u32,
    pub altura: u32,
    pub canais: u32,
    pub bits: u32,
    pub dados: &'a [u8],
    pub icc: Option<&'a [u8]>,
}

pub fn de_pixels(p: &Pixels) -> Result<Vec<u8>, &'static str> {
    let bytes = p.largura as usize * p.altura as usize * p.canais as usize * (p.bits as usize / 8);
    if p.dados.len() != bytes || !(1..=4).contains(&p.canais) || !matches!(p.bits, 8 | 16) {
        return Err(FALHA);
    }
    let alfa = p.canais.is_multiple_of(2);
    let c = Codificador::novo()?;
    // SAFETY: estruturas no formato da libjxl 0.13, inteiras zeradas antes; tamanho de `dados` conferido acima.
    unsafe {
        let mut i: Info = std::mem::zeroed();
        JxlEncoderInitBasicInfo(&mut i);
        (i.largura, i.altura, i.bits, i.perfil_original) = (p.largura, p.altura, p.bits, 1);
        i.cores = if p.canais < 3 { 1 } else { 3 };
        (i.extras, i.alfa_bits) = if alfa { (1, p.bits) } else { (0, 0) };
        certo(JxlEncoderSetBasicInfo(c.e, &i))?;
        let com_perfil = p.icc.is_some_and(|x| JxlEncoderSetICCProfile(c.e, x.as_ptr(), x.len()) == 0);
        if !com_perfil {
            let mut cor = [0u64; 32]; // maior que o JxlColorEncoding
            JxlColorEncodingSetToSRGB(cor.as_mut_ptr().cast(), (p.canais < 3) as c_int);
            certo(JxlEncoderSetColorEncoding(c.e, cor.as_ptr().cast()))?;
        }
        let q = JxlEncoderFrameSettingsCreate(c.e, ptr::null());
        certo(JxlEncoderSetFrameLossless(q, 1))?;
        certo(JxlEncoderFrameSettingsSetOption(q, ESFORCO, 3))?;
        let f = Formato { canais: p.canais, tipo: if p.bits == 8 { 2 } else { 3 }, ordem: 0, alinhamento: 0 };
        certo(JxlEncoderAddImageFrame(q, &f, p.dados.as_ptr().cast(), p.dados.len()))?;
    }
    c.terminar()
}

#[cfg(test)]
pub mod volta {
    //! Leitor só dos testes: prova que nada se perdeu.
    use super::*;
    extern "C" {
        fn JxlDecoderCreate(memoria: *const c_void) -> *mut c_void;
        fn JxlDecoderDestroy(d: *mut c_void);
        fn JxlDecoderSubscribeEvents(d: *mut c_void, quais: c_int) -> c_int;
        fn JxlDecoderSetInput(d: *mut c_void, dados: *const u8, n: usize) -> c_int;
        fn JxlDecoderCloseInput(d: *mut c_void);
        fn JxlDecoderProcessInput(d: *mut c_void) -> c_int;
        fn JxlDecoderSetJPEGBuffer(d: *mut c_void, dados: *mut u8, n: usize) -> c_int;
        fn JxlDecoderReleaseJPEGBuffer(d: *mut c_void) -> usize;
        fn JxlDecoderSetImageOutBuffer(d: *mut c_void, f: *const Formato, dados: *mut c_void, n: usize) -> c_int;
    }
    const PEDE_SAIDA: c_int = 5;
    const IMAGEM: c_int = 0x1000;
    const JPEG: c_int = 0x2000;

    pub fn jpeg(jxl: &[u8], max: usize) -> Vec<u8> {
        let mut s = vec![0u8; max];
        unsafe {
            let d = JxlDecoderCreate(ptr::null());
            assert_eq!(JxlDecoderSubscribeEvents(d, JPEG | IMAGEM), 0);
            assert_eq!(JxlDecoderSetInput(d, jxl.as_ptr(), jxl.len()), 0);
            JxlDecoderCloseInput(d);
            assert_eq!(JxlDecoderProcessInput(d), JPEG);
            assert_eq!(JxlDecoderSetJPEGBuffer(d, s.as_mut_ptr(), s.len()), 0);
            assert_eq!(JxlDecoderProcessInput(d), IMAGEM);
            let resta = JxlDecoderReleaseJPEGBuffer(d);
            s.truncate(max - resta);
            JxlDecoderDestroy(d);
        }
        s
    }

    pub fn pixels(jxl: &[u8], canais: u32, n: usize) -> Vec<u8> {
        let mut s = vec![0u8; n];
        unsafe {
            let d = JxlDecoderCreate(ptr::null());
            assert_eq!(JxlDecoderSubscribeEvents(d, IMAGEM), 0);
            assert_eq!(JxlDecoderSetInput(d, jxl.as_ptr(), jxl.len()), 0);
            JxlDecoderCloseInput(d);
            assert_eq!(JxlDecoderProcessInput(d), PEDE_SAIDA);
            let f = Formato { canais, tipo: 2, ordem: 0, alinhamento: 0 };
            assert_eq!(JxlDecoderSetImageOutBuffer(d, &f, s.as_mut_ptr().cast(), n), 0);
            assert_eq!(JxlDecoderProcessInput(d), IMAGEM);
            JxlDecoderDestroy(d);
        }
        s
    }
}

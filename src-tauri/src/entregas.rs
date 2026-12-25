//! Recebe o original em partes, vindo da própria página, e guarda os últimos só na memória.
use crate::imagem::{conferir, validar_url, Original, MAX_BYTES};
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{collections::HashMap, sync::Arc};

const MAX_ABERTAS: usize = 3;
const MAX_GUARDADOS: usize = 4;
const MAX_PARTE: usize = 6_000_000;

struct Entrega {
    dono: String,
    url: String,
    nome: String,
    esperado: Option<u64>,
    bytes: Vec<u8>,
}

#[derive(Default)]
pub struct Entregas {
    abertas: HashMap<u32, Entrega>,
    prontos: Vec<(String, Arc<Original>)>,
    proximo: u32,
}

impl Entregas {
    /// Abre uma entrega. `None` significa que o original já está guardado para esta conta.
    pub fn iniciar(&mut self, dono: &str, url: &str, nome: &str, esperado: Option<u64>) -> Result<Option<u32>, &'static str> {
        validar_url(url)?;
        if esperado.is_some_and(|e| e == 0 || e > MAX_BYTES as u64) {
            return Err("tamanho");
        }
        if self.pronto(dono, url).is_some() {
            return Ok(None);
        }
        if self.abertas.values().filter(|e| e.dono == dono).count() >= MAX_ABERTAS {
            return Err("ocupado");
        }
        self.proximo = self.proximo.wrapping_add(1);
        let nome = nome.chars().take(300).collect();
        let e = Entrega { dono: dono.into(), url: url.into(), nome, esperado, bytes: Vec::new() };
        self.abertas.insert(self.proximo, e);
        Ok(Some(self.proximo))
    }

    pub fn parte(&mut self, dono: &str, id: u32, dados: &str) -> Result<(), &'static str> {
        let e = self.abertas.get_mut(&id).filter(|e| e.dono == dono).ok_or("entrega")?;
        let limite = e.esperado.map_or(MAX_BYTES, |x| x as usize);
        let ok = dados.len() <= MAX_PARTE
            && STANDARD.decode(dados).is_ok_and(|b| {
                let cabe = e.bytes.len() + b.len() <= limite;
                if cabe {
                    e.bytes.extend_from_slice(&b);
                }
                cabe
            });
        if !ok {
            self.abertas.remove(&id);
            return Err("tamanho");
        }
        Ok(())
    }

    pub fn terminar(&mut self, dono: &str, id: u32) -> Result<Arc<Original>, &'static str> {
        if self.abertas.get(&id).is_none_or(|e| e.dono != dono) {
            return Err("entrega");
        }
        let e = self.abertas.remove(&id).ok_or("entrega")?;
        let o = Arc::new(conferir(e.url, &e.nome, e.bytes, e.esperado)?);
        self.prontos.push((dono.into(), o.clone()));
        while self.prontos.len() > MAX_GUARDADOS
            || (self.prontos.len() > 1 && self.prontos.iter().map(|p| p.1.bytes.len()).sum::<usize>() > MAX_BYTES)
        {
            self.prontos.remove(0);
        }
        Ok(o)
    }

    pub fn cancelar(&mut self, dono: &str, id: u32) {
        if self.abertas.get(&id).is_some_and(|e| e.dono == dono) {
            self.abertas.remove(&id);
        }
    }

    pub fn pronto(&self, dono: &str, url: &str) -> Option<Arc<Original>> {
        self.prontos.iter().find(|p| p.0 == dono && p.1.url == url).map(|p| p.1.clone())
    }

    /// Página recarregada: as entregas pela metade não vão mais terminar.
    pub fn abandonar(&mut self, dono: &str) {
        self.abertas.retain(|_, e| e.dono != dono);
    }

    /// Conta removida: esquece tudo dela.
    pub fn esquecer(&mut self, dono: &str) {
        self.abandonar(dono);
        self.prontos.retain(|p| p.0 != dono);
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use std::io::Cursor;
    const U: &str = "https://gcdn.picsart.com/o";

    #[test]
    fn uma_conta_nao_alcanca_a_imagem_da_outra() {
        let mut png = Vec::new();
        image::DynamicImage::new_rgb8(3, 2).write_to(&mut Cursor::new(&mut png), image::ImageFormat::Png).unwrap();
        let mut e = Entregas::default();
        let id = e.iniciar("conta-1", U, "x", Some(png.len() as u64)).unwrap().unwrap();
        assert_eq!(e.parte("conta-2", id, "AAAA"), Err("entrega"));
        assert!(e.terminar("conta-2", id).is_err());
        let (a, b) = png.split_at(20);
        e.parte("conta-1", id, &STANDARD.encode(a)).unwrap();
        e.parte("conta-1", id, &STANDARD.encode(b)).unwrap();
        assert_eq!(e.terminar("conta-1", id).unwrap().bytes, png);
        assert!(e.pronto("conta-1", U).is_some());
        assert!(e.pronto("conta-2", U).is_none());
        assert_eq!(e.iniciar("conta-1", U, "x", None), Ok(None));
        e.esquecer("conta-1");
        assert!(e.pronto("conta-1", U).is_none());
    }

    #[test]
    fn recusa_excesso_lixo_e_muitas_abertas() {
        let mut e = Entregas::default();
        let id = e.iniciar("c", U, "x", Some(2)).unwrap().unwrap();
        assert_eq!(e.parte("c", id, "AAAA"), Err("tamanho"));
        assert_eq!(e.parte("c", id, "AAAA"), Err("entrega"));
        let id = e.iniciar("c", U, "x", None).unwrap().unwrap();
        assert!(e.parte("c", id, "não é base64").is_err());
        for _ in 0..3 {
            e.iniciar("c", U, "x", None).unwrap();
        }
        assert_eq!(e.iniciar("c", U, "x", None), Err("ocupado"));
        e.abandonar("c");
        assert!(e.iniciar("c", U, "x", None).is_ok());
        assert!(e.iniciar("c", "https://evil.example/o", "x", None).is_err());
        assert!(e.iniciar("c", U, "x", Some(u64::MAX)).is_err());
    }
}

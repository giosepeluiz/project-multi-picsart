fn main() {
    jpegxl_src::build();
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        // A biblioteca padrão do C++ vai junto: assim o app leva um arquivo só.
        println!("cargo:rustc-link-arg-cdylib=-lc++_static");
        println!("cargo:rustc-link-arg-cdylib=-lc++abi");
        // Páginas de 16 KB, exigidas por aparelhos novos.
        println!("cargo:rustc-link-arg-cdylib=-Wl,-z,max-page-size=16384");
    }
}

-- Grupos novos de blocos. A lista de grupos fica só no app, em blocos.rs.
CREATE TABLE blocos_novos (
  id INTEGER PRIMARY KEY,
  grupo TEXT NOT NULL,
  nome TEXT NOT NULL,
  texto TEXT NOT NULL,
  UNIQUE (grupo, nome, texto)
) STRICT;
INSERT INTO blocos_novos SELECT id, grupo, nome, texto FROM blocos;
DROP TABLE blocos;
ALTER TABLE blocos_novos RENAME TO blocos;
-- Os exemplos que ninguém mudou ficam marcados com o nome da miniatura. O app troca a marca pelo texto detalhado: veja `detalhar`, em fabrica.rs.
UPDATE OR REPLACE blocos SET texto = 'fabrica:fotorrealista' WHERE texto IN ('foto realista com texturas nítidas', 'fotografia realista com texturas nítidas', 'realistic photo with sharp textures', 'foto realista con texturas nítidas');
UPDATE OR REPLACE blocos SET texto = 'fabrica:produto' WHERE texto IN ('foto de produto em fundo limpo', 'fotografia de produto em fundo limpo', 'product photo on a clean background', 'foto de producto sobre fondo limpio');
UPDATE OR REPLACE blocos SET texto = 'fabrica:editorial' WHERE texto IN ('estilo de revista, composição editorial', 'magazine style, editorial composition', 'estilo de revista, composición editorial');
UPDATE OR REPLACE blocos SET texto = 'fabrica:cinema' WHERE texto IN ('aparência de cinema, cores de filme', 'aspeto de cinema, cores de filme', 'cinematic look, film colors', 'aspecto de cine, colores de película');
UPDATE OR REPLACE blocos SET texto = 'fabrica:minimalista' WHERE texto IN ('composição minimalista, poucos elementos', 'minimalist composition, few elements', 'composición minimalista, pocos elementos');
UPDATE OR REPLACE blocos SET texto = 'fabrica:aquarela' WHERE texto IN ('aquarela em papel texturizado', 'aguarela em papel texturado', 'watercolor on textured paper', 'acuarela sobre papel texturizado');
UPDATE OR REPLACE blocos SET texto = 'fabrica:ilustracao' WHERE texto IN ('ilustração vetorial de formas simples', 'vector illustration with simple shapes', 'ilustración vectorial de formas simples');
UPDATE OR REPLACE blocos SET texto = 'fabrica:3d' WHERE texto IN ('render 3D com materiais realistas', '3D render with realistic materials', 'render 3D con materiales realistas');
UPDATE OR REPLACE blocos SET texto = 'fabrica:manha' WHERE texto IN ('luz suave da manhã', 'soft morning light', 'luz suave de la mañana');
UPDATE OR REPLACE blocos SET texto = 'fabrica:fim-de-tarde' WHERE texto IN ('luz dourada de fim de tarde', 'golden late afternoon light', 'luz dorada del atardecer');
UPDATE OR REPLACE blocos SET texto = 'fabrica:janela' WHERE texto IN ('luz natural de janela lateral', 'natural light from a side window', 'luz natural de ventana lateral');
UPDATE OR REPLACE blocos SET texto = 'fabrica:estudio' WHERE texto IN ('luz de estúdio com softbox', 'studio light with softbox', 'luz de estudio con softbox');
UPDATE OR REPLACE blocos SET texto = 'fabrica:dramatica' WHERE texto IN ('luz dramática com sombras marcadas', 'dramatic light with strong shadows', 'luz dramática con sombras marcadas');
UPDATE OR REPLACE blocos SET texto = 'fabrica:contraluz' WHERE texto IN ('contraluz com contorno brilhante', 'backlight with a glowing outline', 'contraluz con contorno brillante');
UPDATE OR REPLACE blocos SET texto = 'fabrica:nublado' WHERE texto IN ('luz difusa de dia nublado', 'diffuse light of an overcast day', 'luz difusa de día nublado');
UPDATE OR REPLACE blocos SET texto = 'fabrica:neon' WHERE texto IN ('luz neon colorida', 'luz néon colorida', 'colorful neon light', 'luz de neón colorida');
UPDATE OR REPLACE blocos SET texto = 'fabrica:close' WHERE texto IN ('close nos detalhes', 'grande plano dos detalhes', 'close-up of the details', 'primer plano de los detalles');
UPDATE OR REPLACE blocos SET texto = 'fabrica:macro' WHERE texto IN ('macro com lente de 100 mm', 'macro with a 100 mm lens', 'macro con lente de 100 mm');
UPDATE OR REPLACE blocos SET texto = 'fabrica:retrato' WHERE texto IN ('lente de 85 mm com fundo desfocado', '85 mm lens with a blurred background', 'lente de 85 mm con fondo desenfocado');
UPDATE OR REPLACE blocos SET texto = 'fabrica:grande-angular' WHERE texto IN ('grande angular de 24 mm', '24 mm wide angle', 'gran angular de 24 mm');
UPDATE OR REPLACE blocos SET texto = 'fabrica:de-cima' WHERE texto IN ('vista de cima em 90 graus', 'vista de cima a 90 graus', 'top view at 90 degrees', 'vista desde arriba a 90 grados');
UPDATE OR REPLACE blocos SET texto = 'fabrica:olhos' WHERE texto IN ('câmera na altura dos olhos', 'câmara à altura dos olhos', 'eye-level camera', 'cámara a la altura de los ojos');
UPDATE OR REPLACE blocos SET texto = 'fabrica:tres-quartos' WHERE texto IN ('vista em três quartos', 'vista a três quartos', 'three-quarter view', 'vista en tres cuartos');
UPDATE OR REPLACE blocos SET texto = 'fabrica:tudo-em-foco' WHERE texto IN ('tudo em foco, da frente ao fundo', 'tudo focado, da frente ao fundo', 'everything in focus, front to back', 'todo enfocado, de adelante hacia atrás');
-- Antes desta versão, "video" só dizia que a pessoa saiu do modo Imagem: as opções guardadas eram de imagem. Fica como o áudio, que o app não repõe.
UPDATE ultima SET modo = 'audio' WHERE modo = 'video';

ALTER TABLE contas ADD COLUMN creditos INTEGER;
ALTER TABLE contas ADD COLUMN creditos_em INTEGER;
ALTER TABLE contas ADD COLUMN renova TEXT;
CREATE TABLE blocos (
  id INTEGER PRIMARY KEY,
  grupo TEXT NOT NULL CHECK (grupo IN ('estilo', 'luz', 'camera', 'outros')),
  nome TEXT NOT NULL,
  texto TEXT NOT NULL,
  UNIQUE (grupo, nome, texto)
) STRICT;
CREATE TABLE etiquetas (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  cor INTEGER NOT NULL CHECK (cor BETWEEN 0 AND 7)
) STRICT;
INSERT INTO etiquetas (nome, cor) VALUES ('Aprovada', 0), ('Refazer', 1);
CREATE TABLE fotos (
  id INTEGER PRIMARY KEY,
  conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
  chave TEXT NOT NULL,
  url TEXT NOT NULL,
  previa TEXT,
  nome TEXT NOT NULL,
  criado_em INTEGER NOT NULL,
  UNIQUE (conta_id, chave)
) STRICT;
CREATE TABLE marcas (
  foto_id INTEGER NOT NULL REFERENCES fotos(id) ON DELETE CASCADE,
  etiqueta_id INTEGER NOT NULL REFERENCES etiquetas(id) ON DELETE CASCADE,
  PRIMARY KEY (foto_id, etiqueta_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX marcas_da_etiqueta ON marcas (etiqueta_id);
CREATE TRIGGER foto_sem_etiqueta AFTER DELETE ON marcas BEGIN
  DELETE FROM fotos WHERE id = OLD.foto_id AND NOT EXISTS (SELECT 1 FROM marcas WHERE foto_id = OLD.foto_id);
END;

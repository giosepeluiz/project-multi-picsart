CREATE TABLE perfis (
  id INTEGER PRIMARY KEY,
  conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  modo TEXT NOT NULL DEFAULT 'image',
  modelo TEXT NOT NULL,
  modelo_nome TEXT NOT NULL DEFAULT '',
  opcoes TEXT NOT NULL CHECK (json_valid(opcoes)),
  quantidade INTEGER NOT NULL DEFAULT 1 CHECK (quantidade >= 1),
  ordem INTEGER NOT NULL,
  UNIQUE (id, conta_id)
) STRICT;
CREATE TABLE prompts (
  id INTEGER PRIMARY KEY,
  conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  texto TEXT NOT NULL,
  perfil_id INTEGER,
  categoria TEXT,
  favorito INTEGER NOT NULL DEFAULT 0 CHECK (favorito IN (0, 1)),
  ordem INTEGER NOT NULL,
  usado_em INTEGER,
  FOREIGN KEY (perfil_id, conta_id) REFERENCES perfis(id, conta_id)
) STRICT;
CREATE TABLE valores (
  prompt_id INTEGER NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  campo TEXT NOT NULL,
  valor TEXT NOT NULL,
  usado_em INTEGER NOT NULL,
  PRIMARY KEY (prompt_id, campo, valor)
) STRICT;
CREATE TABLE ultima (
  conta_id INTEGER PRIMARY KEY REFERENCES contas(id) ON DELETE CASCADE,
  perfil_id INTEGER,
  modo TEXT NOT NULL,
  modelo TEXT NOT NULL,
  modelo_nome TEXT NOT NULL DEFAULT '',
  opcoes TEXT NOT NULL CHECK (json_valid(opcoes)),
  quantidade INTEGER NOT NULL,
  texto TEXT NOT NULL DEFAULT '',
  gravado_em INTEGER NOT NULL,
  FOREIGN KEY (perfil_id, conta_id) REFERENCES perfis(id, conta_id)
) STRICT;
CREATE TABLE inicio (
  conta_id INTEGER PRIMARY KEY REFERENCES contas(id) ON DELETE CASCADE,
  perfil_id INTEGER NOT NULL,
  FOREIGN KEY (perfil_id, conta_id) REFERENCES perfis(id, conta_id)
) STRICT;
CREATE TRIGGER perfil_excluido BEFORE DELETE ON perfis BEGIN
  UPDATE prompts SET perfil_id = NULL WHERE perfil_id = OLD.id;
  UPDATE ultima SET perfil_id = NULL WHERE perfil_id = OLD.id;
  DELETE FROM inicio WHERE perfil_id = OLD.id;
END;
CREATE TRIGGER so_dez_valores AFTER INSERT ON valores BEGIN
  DELETE FROM valores WHERE prompt_id = NEW.prompt_id AND campo = NEW.campo AND valor NOT IN (
    SELECT valor FROM valores WHERE prompt_id = NEW.prompt_id AND campo = NEW.campo ORDER BY usado_em DESC LIMIT 10);
END;
CREATE TABLE historico (
  id INTEGER PRIMARY KEY,
  conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  modo TEXT NOT NULL,
  modelo TEXT NOT NULL,
  modelo_nome TEXT NOT NULL DEFAULT '',
  opcoes TEXT NOT NULL CHECK (json_valid(opcoes)),
  quantidade INTEGER NOT NULL,
  criado_em INTEGER NOT NULL
) STRICT;
CREATE INDEX historico_recente ON historico (conta_id, criado_em DESC);

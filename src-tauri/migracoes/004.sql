-- Celulares que podem sincronizar. Da chave de cada um fica só o resumo (SHA-256).
CREATE TABLE aparelhos (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  chave BLOB NOT NULL UNIQUE,
  criado_em INTEGER NOT NULL,
  visto_em INTEGER
) STRICT;

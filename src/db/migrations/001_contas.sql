CREATE TABLE usuarios (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome       text NOT NULL,
  email      text NOT NULL UNIQUE, -- sempre em minúsculas, ver normalizarEmail
  senha_hash text NOT NULL,
  papel      text NOT NULL CHECK (papel IN ('participante', 'organizador')),
  criado_em  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessoes (
  token_hash text PRIMARY KEY,
  usuario_id bigint NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  expira_em  timestamptz NOT NULL
);

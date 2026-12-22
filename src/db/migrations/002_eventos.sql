CREATE TABLE eventos (
  id             text PRIMARY KEY, -- evt_ + 10 caracteres, ver gerarId
  organizador_id bigint NOT NULL REFERENCES usuarios (id),
  nome           text NOT NULL,
  inicio         timestamptz NOT NULL,
  local          text NOT NULL,
  lotacao        integer NOT NULL CHECK (lotacao >= 1),
  preco_centavos integer NOT NULL CHECK (preco_centavos > 0),
  status         text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'publicado', 'cancelado')),
  criado_em      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX eventos_organizador ON eventos (organizador_id);

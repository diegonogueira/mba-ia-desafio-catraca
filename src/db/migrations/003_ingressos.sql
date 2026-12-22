CREATE TABLE ingressos (
  id                  text PRIMARY KEY, -- tkt_ + 10 caracteres, ver gerarId
  codigo              text NOT NULL UNIQUE CHECK (codigo ~ '^[A-HJKMNP-Z2-9]{8}$'), -- ver gerarCodigo
  evento_id           text NOT NULL REFERENCES eventos (id),
  participante_id     bigint REFERENCES usuarios (id),
  comprador_email     text NOT NULL,
  canal               text NOT NULL CHECK (canal IN ('vitrine', 'api')),
  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  preco_pago_centavos integer NOT NULL CHECK (preco_pago_centavos > 0),
  checked_in_at       timestamptz,
  criado_em           timestamptz NOT NULL DEFAULT clock_timestamp(),
  -- Compra pela vitrine tem conta de participante; pela API, não.
  CONSTRAINT ingressos_canal_participante CHECK ((canal = 'vitrine') = (participante_id IS NOT NULL)),
  -- Só confirmado passa pelo check-in, e a marca continua se ele for estornado.
  CONSTRAINT ingressos_checkin_status CHECK (checked_in_at IS NULL OR status IN ('confirmed', 'refunded'))
);

CREATE INDEX ingressos_evento_status ON ingressos (evento_id, status);
CREATE INDEX ingressos_participante ON ingressos (participante_id);

CREATE TABLE cobrancas (
  ingresso_id   text PRIMARY KEY REFERENCES ingressos (id),
  cartao_final  text NOT NULL CHECK (cartao_final ~ '^[0-9]{4}$'), -- nunca o número inteiro
  resultado     text NOT NULL CHECK (resultado IN ('aprovado', 'recusado')),
  responder_em  timestamptz NOT NULL,
  processada_em timestamptz
);

CREATE INDEX cobrancas_a_processar ON cobrancas (responder_em) WHERE processada_em IS NULL;

-- Relatório de vendas do Kit ABA. Sem dados pessoais.
-- Rode no Postgres (Neon) de Production e, em outro banco, no de Preview.

CREATE TABLE IF NOT EXISTS pedidos (
  pedido_local_id TEXT PRIMARY KEY,
  syncpay_id TEXT UNIQUE,
  pedido_original_id TEXT,
  origem TEXT,
  status TEXT,
  metodo TEXT,
  moeda TEXT,
  valor_bruto_centavos INTEGER,
  valor_liquido_centavos INTEGER,
  valor_reembolsado_centavos INTEGER,
  criado_em TIMESTAMPTZ,
  pago_em TIMESTAMPTZ,
  reembolsado_em TIMESTAMPTZ,
  pagina_compra TEXT,
  pagina_entrada TEXT,
  pagina_primeiro_toque TEXT,
  posicao TEXT,
  cta_id TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_content TEXT,
  utm_term TEXT,
  utm_primeiro JSONB,
  fbclid TEXT,
  visitante_id TEXT,
  divergencia_valor BOOLEAN DEFAULT FALSE,
  divergencia_moeda BOOLEAN DEFAULT FALSE,
  ja_foi_pago BOOLEAN DEFAULT FALSE,
  chargeback BOOLEAN DEFAULT FALSE,
  med BOOLEAN DEFAULT FALSE,
  preco_estimado BOOLEAN DEFAULT FALSE,
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pedido_itens (
  pedido_local_id TEXT NOT NULL,
  sku TEXT NOT NULL,
  nome TEXT,
  tipo TEXT,
  quantidade INTEGER,
  valor_centavos INTEGER,
  PRIMARY KEY (pedido_local_id, sku)
);

CREATE TABLE IF NOT EXISTS eventos_syncpay (
  event_id TEXT PRIMARY KEY,
  tipo TEXT,
  syncpay_id TEXT,
  status TEXT,
  occurred_at TIMESTAMPTZ,
  recebido_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reembolsos (
  code TEXT PRIMARY KEY,
  syncpay_id TEXT,
  tipo TEXT,
  status TEXT,
  valor_centavos INTEGER,
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saida_eventos (
  chave TEXT PRIMARY KEY,
  tipo TEXT,
  estado TEXT,
  tentativas INTEGER,
  proxima_tentativa TIMESTAMPTZ,
  ultimo_erro TEXT,
  events_received INTEGER,
  fbtrace_id TEXT,
  atualizado_em TIMESTAMPTZ DEFAULT NOW()
);

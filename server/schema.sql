CREATE TABLE IF NOT EXISTS markets (
  dataset text PRIMARY KEY CHECK (dataset IN ('standard','large')),
  revision bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS listings (
  dataset text NOT NULL REFERENCES markets(dataset),
  id text NOT NULL,
  title text NOT NULL,
  category text NOT NULL,
  seller text NOT NULL,
  price integer NOT NULL CHECK (price > 0),
  bids integer NOT NULL CHECK (bids >= 0),
  change integer NOT NULL,
  closes_at bigint NOT NULL,
  PRIMARY KEY(dataset,id)
);
CREATE TABLE IF NOT EXISTS bid_events (
  dataset text NOT NULL,
  request_id text NOT NULL,
  listing_id text NOT NULL,
  revision bigint NOT NULL,
  patch jsonb NOT NULL,
  PRIMARY KEY(dataset,request_id),
  UNIQUE(dataset,revision),
  FOREIGN KEY(dataset,listing_id) REFERENCES listings(dataset,id)
);

ALTER TABLE bid_events ADD COLUMN IF NOT EXISTS actor text NOT NULL DEFAULT 'demo';

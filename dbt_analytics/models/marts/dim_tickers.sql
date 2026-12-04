-- One row per asset, from the ticker list
select
    name as ticker,
    asset_class,
    ticker as symbol,
    source,
    currency,
    region
from {{ ref('tickers') }}

-- One row per date and ticker, with display names and asset class from the ticker list.
-- Only tickers in the list are used (stored data of removed tickers is kept but ignored).
with prices as (
    select price_date, ticker, price, source
    from {{ source('raw_stock_data', 'prices') }}
    where price is not null
),

-- Derived series: US 2s10s spread = 10-year minus 2-year Treasury yield (percentage points)
spread as (
    select l.price_date, 'US2S10S' as ticker, l.price - s.price as price, 'derived' as source
    from prices l
    join prices s
        on s.price_date = l.price_date and s.ticker = 'UST2Y'
    where l.ticker = 'UST10Y'
),

all_prices as (
    select * from prices
    union all
    select * from spread
)

select
    p.price_date as observation_date,
    t.name as ticker,
    t.asset_class,
    p.price,
    p.source
from all_prices p
join {{ ref('tickers') }} t
    on t.ticker = p.ticker

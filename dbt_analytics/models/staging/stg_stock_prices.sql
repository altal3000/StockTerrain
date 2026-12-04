-- One row per date and ticker, with display names and asset class from the ticker list
select
    p.price_date as observation_date,
    coalesce(t.name, p.ticker) as ticker,
    coalesce(t.asset_class, 'Other') as asset_class,
    p.price,
    p.source
from {{ source('raw_stock_data', 'prices') }} p
left join {{ ref('tickers') }} t
    on t.ticker = p.ticker
where p.price is not null

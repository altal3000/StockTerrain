-- Serving layer: one row per asset with its latest metrics, for the website export
select
    t.ticker as symbol,
    t.name,
    t.asset_class,
    t.currency,
    t.region,
    trim(both '-' from regexp_replace(replace(lower(t.name), '&', ''), '[^a-z0-9]+', '-')) as slug,
    f.observation_date as last_date,
    f.price,
    f.daily_change,
    f.mom,
    f.ytd,
    f.yoy,
    f.vol_30d,
    f.drawdown,
    f.high_52w,
    f.low_52w,
    f.pct_from_high_52w,
    f.mavg_50,
    f.mavg_200
from {{ ref('fct_market_trends') }} f
join {{ ref('tickers') }} t
    on t.name = f.ticker
where f.is_latest

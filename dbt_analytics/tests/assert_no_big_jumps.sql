-- Suspicious jumps: a daily move over 50% in the last week usually means a bad price from the source.
-- Only a warning: real moves that big happen (crypto). Yields and spreads move in points, so they are left out.
{{ config(severity='warn') }}
select f.observation_date, f.ticker, f.price, f.daily_change
from {{ ref('fct_market_trends') }} f
join {{ ref('tickers') }} t
    on t.name = f.ticker
where t.asset_class not in ('Yield', 'Spread')
  and abs(f.daily_change) > 0.5
  and f.observation_date >= date_add('day', -7, current_date)

-- Sensible values: prices of stocks, indices, commodities, crypto, currencies and funds are above zero
-- (yields and spreads can be negative, so they are left out). Returns the bad rows; none = pass.
select observation_date, ticker, asset_class, price
from {{ ref('stg_stock_prices') }}
where asset_class not in ('Yield', 'Spread')
  and price <= 0

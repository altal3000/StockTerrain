-- Not stale: every asset has a price from the last 5 days, which catches a source that quietly stopped.
-- Only a warning: long market holidays (e.g. Chinese New Year, Japan's New Year) can pass 5 days,
-- and one late source should not hold back the whole site.
{{ config(severity='warn') }}
select symbol, name, last_date
from {{ ref('srv_asset_overview') }}
where last_date < date_add('day', -5, current_date)

-- One row per date and ticker, with display names
select
    price_date as observation_date,
    case ticker
        when 'BTC-USD' then 'BTC'
        when 'ETH-USD' then 'ETH'
        when 'SOL-USD' then 'Solana'
        when 'GC=F'    then 'Gold'
        when 'SI=F'    then 'Silver'
        when 'HG=F'    then 'Copper'
        when '^FTSE'   then 'FTSE 100'
        when '^GSPC'   then 'S&P 500'
        when '^NDX'    then 'Nasdaq 100'
        else ticker
    end as ticker,
    price,
    source
from {{ source('raw_stock_data', 'prices') }}
where price is not null
